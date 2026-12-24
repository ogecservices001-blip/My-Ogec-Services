"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import type { ActionResult } from "@/lib/action-result";
import {
  CLE_CHRONO_FACTURE,
  MODES_ENCAISSEMENT,
  arrondi,
  calculerMontants,
  dansLeRegistre,
  formaterDateRegistre,
} from "@/lib/facturation/registre";
import { insererFacture } from "@/lib/facturation/registre-serveur";
import { CANAUX_RELANCE, messageMiseEnDemeure } from "@/lib/facturation/relances";
import { genererLettreRelance, type LettreGeneree } from "@/lib/facturation/pdf-mise-en-demeure";
import { BUCKET_FACTURES, enregistrerPdfFacture, telechargerPdfFacture } from "@/lib/facturation/pdf-facture";
import { PDFDocument } from "pdf-lib";
import { envoyerMailRelance } from "@/lib/facturation/email-relance";
import { validerDestinataires } from "@/lib/repertoire/contacts-courriel";
import { messageErreur, signalerIncident } from "@/lib/incidents";
import { aujourdhuiReunion } from "@/lib/devis/suivi-commercial";

const DATE = /^\d{4}-\d{2}-\d{2}$/;

function rafraichir() {
  revalidatePath("/facturation");
  revalidatePath("/facturation/factures");
  revalidatePath("/facturation/encaissements");
  revalidatePath("/devis");
}

export async function supprimerFactureRegistre(id: string): Promise<ActionResult> {
  await requireAdmin();
  const supabase = await createClient();
  const { data: f } = await supabase.from("factures").select("id, numero, annee, chrono, objets, pdf_path").eq("id", id).maybeSingle();
  if (!f) return { ok: false, erreur: "Facture introuvable." };
  const [{ count: nbEnc }, { count: nbAvoirs }, { data: derniere }] = await Promise.all([
    supabase.from("encaissements").select("id", { count: "exact", head: true }).eq("facture_id", id),
    supabase.from("factures").select("id", { count: "exact", head: true }).eq("facture_origine_id", id),
    supabase.from("factures").select("chrono").eq("annee", f.annee).order("chrono", { ascending: false }).limit(1).maybeSingle(),
  ]);
  if (nbEnc) return { ok: false, erreur: `${f.numero} a déjà des encaissements : supprime-les d'abord, ou fais un avoir.` };
  if (nbAvoirs) return { ok: false, erreur: `${f.numero} a un avoir rattaché : on ne peut plus la supprimer.` };
  if (derniere && derniere.chrono !== f.chrono) {
    return {
      ok: false,
      erreur: `${f.numero} n'est pas la dernière facture de l'année : la supprimer laisserait un trou dans la numérotation. Fais un avoir.`,
    };
  }
  const { error } = await supabase.from("factures").delete().eq("id", id);
  if (error) return { ok: false, erreur: error.message };
  if (f.pdf_path) await supabase.storage.from(BUCKET_FACTURES).remove([f.pdf_path]);
  await supabase.rpc("rendre_chrono", { p_cle: CLE_CHRONO_FACTURE, p_annee: f.annee, p_valeur: f.chrono });
  for (const table of ["devis", "bons_intervention"] as const) {
    await supabase.from(table).update({ facture_numero: "", facture_le: null }).eq("facture_numero", f.numero);
  }
  rafraichir();
  return { ok: true };
}

export type SaisieFactureManuelle = {
  type: "facture" | "avoir";
  date_facture: string;
  echeance: string;
  site_id: string;
  pole: string;
  libelle: string;
  montant_ht: number;
  taux_tva: number;
  avec_retenue: boolean;
  facture_origine_id: string;
  facture_origine_numero: string;
  observations: string;
};

export async function creerFactureManuelle(s: SaisieFactureManuelle): Promise<ActionResult & { numero?: string; avertissement?: string }> {
  const profile = await requireAdmin();
  if (!DATE.test(s.date_facture)) return { ok: false, erreur: "Saisis la date de la facture." };
  if (!dansLeRegistre(s.date_facture)) return { ok: false, erreur: `Le registre commence le ${formaterDateRegistre()} : la date doit être en 2027 ou après.` };
  if (!DATE.test(s.echeance)) return { ok: false, erreur: "Saisis l'échéance." };
  if (!s.site_id) return { ok: false, erreur: "Choisis le site." };
  if (!s.pole) return { ok: false, erreur: "Choisis le pôle." };
  if (!s.libelle.trim()) return { ok: false, erreur: "Écris le libellé." };
  if (!(s.montant_ht > 0)) return { ok: false, erreur: "Saisis le montant HT (positif, même pour un avoir)." };
  if (!(s.taux_tva >= 0)) return { ok: false, erreur: "Saisis le taux de TVA." };
  const supabase = await createClient();
  const { data: site } = await supabase.from("sites").select("id, nom, site, n_affaire").eq("id", s.site_id).maybeSingle();
  if (!site) return { ok: false, erreur: "Site introuvable." };

  let origineId: string | null = null;
  let origineNumero = s.facture_origine_numero.trim();
  if (s.type === "avoir" && s.facture_origine_id) {
    const { data: origine } = await supabase.from("factures").select("id, numero, type").eq("id", s.facture_origine_id).maybeSingle();
    if (!origine || origine.type !== "facture") return { ok: false, erreur: "Facture d'origine introuvable." };
    origineId = origine.id;
    origineNumero = origine.numero;
  }

  const signe = s.type === "avoir" ? -1 : 1;
  const m = calculerMontants(s.montant_ht, s.taux_tva, s.avec_retenue);
  const r = await insererFacture(supabase, {
    type: s.type,
    facture_origine_id: origineId,
    facture_origine_numero: s.type === "avoir" ? origineNumero : "",
    date_facture: s.date_facture,
    echeance: s.echeance,
    site_id: site.id,
    n_affaire: String(site.n_affaire ?? "").trim(),
    client_nom: site.nom ?? "",
    site_nom: site.site ?? "",
    pole: s.pole,
    libelle: s.libelle.trim(),
    objets: [],
    montant_ht: signe * m.montant_ht,
    taux_tva: s.taux_tva,
    montant_ttc: signe * m.montant_ttc,
    retenue_garantie: signe * m.retenue_garantie,
    net_a_payer: signe * m.net_a_payer,
    observations: s.observations.trim(),
    cree_par: profile.name,
  });
  if (!r.ok) return r;
  let avertissement: string | undefined;
  try {
    const pdf = await enregistrerPdfFacture(supabase, r.facture.id, { annexes: false, releves: false });
    if (!pdf.ok) throw new Error(pdf.erreur);
  } catch (e) {
    avertissement = `${r.facture.numero} enregistrée, mais le PDF n'a pas pu être produit : ${messageErreur(e)}.`;
    await signalerIncident({ source: "facture", titre: `PDF de la facture ${r.facture.numero} non produit`, detail: messageErreur(e), objetType: "facture", objetId: r.facture.id, lien: `/facturation/encaissements?facture=${r.facture.id}` });
  }
  rafraichir();
  return { ok: true, numero: r.facture.numero, avertissement };
}

export async function genererPdfFactureAction(id: string, annexes: boolean, releves: boolean): Promise<ActionResult & { avertissement?: string }> {
  await requireAdmin();
  const supabase = await createClient();
  try {
    const pdf = await enregistrerPdfFacture(supabase, id, { annexes, releves });
    if (!pdf.ok) return { ok: false, erreur: pdf.erreur };
    rafraichir();
    return { ok: true, avertissement: pdf.manquants.length ? `PDF fait, mais : ${pdf.manquants.join(" ; ")}.` : undefined };
  } catch (e) {
    await signalerIncident({ source: "facture", titre: "PDF de facture non produit", detail: messageErreur(e), objetType: "facture", objetId: id, lien: `/facturation/encaissements?facture=${id}` });
    return { ok: false, erreur: `Le PDF n'a pas pu être produit : ${messageErreur(e)}` };
  }
}

export type SaisieEnvoiFacture = { facture_id: string; destinataires: string[]; sujet: string; corps: string };

export async function envoyerFactureClient(s: SaisieEnvoiFacture): Promise<ActionResult> {
  await requireAdmin();
  const v = validerDestinataires(s.destinataires);
  if (!v.ok) return v;
  if (!s.sujet.trim()) return { ok: false, erreur: "Écris l'objet du mail." };
  if (!s.corps.trim()) return { ok: false, erreur: "Écris le texte du mail." };
  const supabase = await createClient();
  const { data: f } = await supabase.from("factures").select("id, numero, pdf_path").eq("id", s.facture_id).maybeSingle();
  if (!f) return { ok: false, erreur: "Facture introuvable." };
  if (!f.pdf_path) return { ok: false, erreur: "Cette facture n'a pas encore de PDF : génère-le d'abord." };
  const pdf = await telechargerPdfFacture(supabase, f.pdf_path);
  if (!pdf) return { ok: false, erreur: "Le PDF de la facture est introuvable." };
  try {
    await envoyerMailRelance({
      destinataires: v.emails,
      sujet: s.sujet.trim(),
      corps: s.corps.trim(),
      piecesJointes: [{ filename: `${f.numero}.pdf`, content: pdf, contentType: "application/pdf" }],
    });
  } catch (e) {
    const detail = messageErreur(e);
    await signalerIncident({ source: "mail", titre: `Facture ${f.numero} non envoyée`, detail, objetType: "facture", objetId: f.id, lien: `/facturation/encaissements?facture=${f.id}` });
    return { ok: false, erreur: `Le mail n'est pas parti : ${detail}` };
  }
  const { error } = await supabase.from("factures").update({ envoyee_le: aujourdhuiReunion(), envoyee_a: v.emails.join(", ") }).eq("id", f.id);
  if (error) return { ok: false, erreur: `Facture envoyée, mais l'envoi n'a pas été noté : ${error.message}` };
  rafraichir();
  return { ok: true };
}

export type SaisieEncaissement = {
  facture_id: string;
  date_encaissement: string;
  montant: number;
  mode: string;
  banque: string;
  reference: string;
};

export async function ajouterEncaissement(s: SaisieEncaissement): Promise<ActionResult> {
  const profile = await requireAdmin();
  if (!DATE.test(s.date_encaissement)) return { ok: false, erreur: "Saisis la date de l'encaissement." };
  if (!(s.montant > 0)) return { ok: false, erreur: "Saisis le montant reçu." };
  if (!MODES_ENCAISSEMENT[s.mode]) return { ok: false, erreur: "Choisis le mode de paiement." };
  const supabase = await createClient();
  const { data: f } = await supabase.from("factures").select("id, type, facture_origine_id").eq("id", s.facture_id).maybeSingle();
  if (!f) return { ok: false, erreur: "Facture introuvable." };
  if (f.type === "avoir" && f.facture_origine_id) return { ok: false, erreur: "Cet avoir est déjà déduit de sa facture d'origine." };
  const { error } = await supabase.from("encaissements").insert({
    facture_id: f.id,
    date_encaissement: s.date_encaissement,
    montant: arrondi(f.type === "avoir" ? -s.montant : s.montant),
    mode: s.mode,
    banque: s.banque.trim(),
    reference: s.reference.trim(),
    saisi_par: profile.name,
  });
  if (error) return { ok: false, erreur: error.message };
  rafraichir();
  return { ok: true };
}

export async function supprimerEncaissement(id: string): Promise<ActionResult> {
  await requireAdmin();
  const supabase = await createClient();
  const { error } = await supabase.from("encaissements").delete().eq("id", id);
  if (error) return { ok: false, erreur: error.message };
  rafraichir();
  return { ok: true };
}

export async function modifierFacture(id: string, echeance: string, observations: string): Promise<ActionResult> {
  await requireAdmin();
  if (!DATE.test(echeance)) return { ok: false, erreur: "Saisis l'échéance." };
  const supabase = await createClient();
  const { error } = await supabase.from("factures").update({ echeance, observations: observations.trim() }).eq("id", id);
  if (error) return { ok: false, erreur: error.message };
  rafraichir();
  return { ok: true };
}

export type SaisieRelance = {
  facture_ids: string[];
  niveau: number;
  canal: string;
  destinataires: string[];
  sujet: string;
  corps: string;
  note: string;
  joindreFactures?: boolean;
};

type Client = Awaited<ReturnType<typeof createClient>>;

async function reserverNumeroCourrier(supabase: Client): Promise<string> {
  const { data, error } = await supabase.rpc("numero_courrier", { p_sens: "envoi", p_date: new Date().toISOString() });
  if (error || typeof data !== "string" || !data) throw new Error(error?.message ?? "Numéro de courrier non attribué.");
  return data;
}

async function rendreNumeroCourrier(supabase: Client, numero: string) {
  const m = /^C-(\d{2})-(\d+)$/.exec(numero);
  if (!m) return;
  await supabase.rpc("rendre_chrono", { p_cle: "courrier_envoi", p_annee: 2000 + Number(m[1]), p_valeur: Number(m[2]) });
}

async function archiverCourrier(
  supabase: Client,
  c: { siteId: string; numero: string; pdf: Buffer; nomFichier: string; objet: string; correspondant: string; par: string; jour: string },
): Promise<string> {
  const chemin = `${c.siteId}/${Date.now()}-${c.numero || "courrier"}.pdf`;
  const { error: errFichier } = await supabase.storage.from("courriers").upload(chemin, c.pdf, { contentType: "application/pdf" });
  if (errFichier) throw new Error(errFichier.message);
  const { data, error } = await supabase
    .from("courriers")
    .insert({
      site_id: c.siteId,
      sens: "envoi",
      numero: c.numero,
      date_courrier: c.jour,
      objet: c.objet,
      correspondant: c.correspondant,
      fichier_path: chemin,
      fichier_nom: c.nomFichier,
      created_by: c.par,
    })
    .select("id")
    .single();
  if (error || !data) {
    await supabase.storage.from("courriers").remove([chemin]);
    throw new Error(error?.message ?? "Courrier non enregistré.");
  }
  revalidatePath("/repertoire/clients", "layout");
  return data.id as string;
}

export async function enregistrerRelance(s: SaisieRelance): Promise<ActionResult & { courrierId?: string; courrierNumero?: string }> {
  const profile = await requireAdmin();
  if (s.facture_ids.length === 0) return { ok: false, erreur: "Coche au moins une facture." };
  if (![1, 2, 3].includes(s.niveau)) return { ok: false, erreur: "Choisis le niveau de relance." };
  if (!CANAUX_RELANCE[s.canal]) return { ok: false, erreur: "Choisis le moyen de relance." };
  const supabase = await createClient();
  const { data: factures } = await supabase.from("factures").select("id, numero, type, site_id, pdf_path").in("id", s.facture_ids);
  if (!factures || factures.length !== s.facture_ids.length || factures.some((f) => f.type !== "facture")) {
    return { ok: false, erreur: "Une des factures est introuvable : actualise la page." };
  }
  const numerosFactures = factures.map((f) => f.numero).join(", ");
  const siteId = (factures[0].site_id as string | null) ?? null;
  const avecLettre = s.canal === "mail" || (s.niveau === 3 && s.canal === "courrier");
  if (avecLettre && !s.corps.trim()) return { ok: false, erreur: s.niveau === 3 ? "Écris le texte de la lettre." : "Écris le texte du mail." };

  let emails: string[] = [];
  if (s.canal === "mail") {
    const v = validerDestinataires(s.destinataires);
    if (!v.ok) return v;
    if (!s.sujet.trim()) return { ok: false, erreur: "Écris l'objet du mail." };
    emails = v.emails;
  }

  const jour = aujourdhuiReunion();
  let numero = "";
  if (avecLettre && siteId) {
    try {
      numero = await reserverNumeroCourrier(supabase);
    } catch (e) {
      await signalerIncident({
        source: "mail",
        titre: `N° de courrier non attribué (${numerosFactures})`,
        detail: messageErreur(e),
        objetType: "facture",
        objetId: factures[0].id,
        lien: "/facturation/encaissements",
      });
    }
  }

  let lettre: LettreGeneree | null = null;
  if (avecLettre) {
    const mention =
      s.canal === "mail" && s.niveau < 3
        ? `Copie du courriel envoyé le ${jour.split("-").reverse().join("/")} à : ${emails.join(", ")}`
        : "";
    try {
      const r = await genererLettreRelance(supabase, s.facture_ids, { niveau: s.niveau, corps: s.corps.trim(), numero, mention });
      if ("erreur" in r) throw new Error(r.erreur);
      lettre = r;
    } catch (e) {
      if (s.niveau === 3) {
        if (numero) await rendreNumeroCourrier(supabase, numero);
        return { ok: false, erreur: `La lettre n'a pas pu être produite : ${messageErreur(e)}` };
      }
      await signalerIncident({
        source: "mail",
        titre: `Copie PDF de la relance non produite (${numerosFactures})`,
        detail: messageErreur(e),
        objetType: "facture",
        objetId: factures[0].id,
        lien: "/facturation/encaissements",
      });
    }
  }

  const facturesJointes: { numero: string; pdf: Buffer }[] = [];
  if (s.joindreFactures && (s.canal === "mail" || lettre)) {
    for (const f of factures) {
      const pdf = await telechargerPdfFacture(supabase, String(f.pdf_path ?? ""));
      if (pdf) facturesJointes.push({ numero: f.numero, pdf });
    }
  }
  const piecesFactures = facturesJointes.map((x) => ({ filename: `${x.numero}.pdf`, content: x.pdf, contentType: "application/pdf" }));

  if (s.canal === "mail") {
    try {
      if (s.niveau === 3 && lettre) {
        await envoyerMailRelance({
          destinataires: emails,
          sujet: s.sujet.trim(),
          corps: messageMiseEnDemeure(lettre.client, lettre.total, profile.name),
          piecesJointes: [{ filename: lettre.nomFichier, content: lettre.pdf, contentType: "application/pdf" }, ...piecesFactures],
        });
      } else {
        await envoyerMailRelance({ destinataires: emails, sujet: s.sujet.trim(), corps: s.corps.trim(), piecesJointes: piecesFactures.length ? piecesFactures : undefined });
      }
    } catch (e) {
      const detail = messageErreur(e);
      if (numero) await rendreNumeroCourrier(supabase, numero);
      await signalerIncident({
        source: "mail",
        titre: `Relance facture non envoyée (${numerosFactures})`,
        detail,
        objetType: "facture",
        objetId: factures[0].id,
        lien: "/facturation/encaissements",
      });
      return { ok: false, erreur: `Le mail n'est pas parti : ${detail}` };
    }
  }

  if (lettre && facturesJointes.length) {
    try {
      const document = await PDFDocument.load(lettre.pdf);
      for (const x of facturesJointes) {
        const source = await PDFDocument.load(x.pdf);
        for (const page of await document.copyPages(source, source.getPageIndices())) document.addPage(page);
      }
      lettre = { ...lettre, pdf: Buffer.from(await document.save()) };
    } catch (e) {
      await signalerIncident({
        source: "facture",
        titre: `Factures non ajoutées à la lettre (${numerosFactures})`,
        detail: messageErreur(e),
        objetType: "facture",
        objetId: factures[0].id,
        lien: "/facturation/encaissements",
      });
    }
  }

  let courrierId: string | null = null;
  if (lettre && siteId) {
    try {
      courrierId = await archiverCourrier(supabase, {
        siteId,
        numero,
        pdf: lettre.pdf,
        nomFichier: lettre.nomFichier,
        objet: `${lettre.objet} – ${numerosFactures}${s.canal === "courrier" && s.note.trim() ? ` – ${s.note.trim()}` : ""}`,
        correspondant: s.canal === "mail" ? emails.join(", ") : lettre.client,
        par: profile.name,
        jour,
      });
    } catch (e) {
      await signalerIncident({
        source: "mail",
        titre: `Relance non rangée dans Courrier / Échanges (${numerosFactures})`,
        detail: messageErreur(e),
        objetType: "facture",
        objetId: factures[0].id,
        lien: "/facturation/encaissements",
      });
    }
  }

  const { error } = await supabase.from("relances_factures").insert(
    factures.map((f) => ({
      facture_id: f.id,
      niveau: s.niveau,
      relance_le: jour,
      canal: s.canal,
      destinataires: emails.join(", "),
      note: s.note.trim(),
      par: profile.name,
      courrier_id: courrierId,
    })),
  );
  if (error) {
    await signalerIncident({
      source: "mail",
      titre: "Relance envoyée mais non enregistrée",
      detail: error.message,
      objetType: "facture",
      objetId: factures[0].id,
      lien: "/facturation/encaissements",
    });
    return { ok: false, erreur: `Relance faite, mais non enregistrée : ${error.message}` };
  }
  rafraichir();
  return { ok: true, courrierId: courrierId ?? undefined, courrierNumero: courrierId ? numero : undefined };
}

export async function supprimerRelance(id: string): Promise<ActionResult> {
  await requireAdmin();
  const supabase = await createClient();
  const { error } = await supabase.from("relances_factures").delete().eq("id", id);
  if (error) return { ok: false, erreur: error.message };
  rafraichir();
  return { ok: true };
}
