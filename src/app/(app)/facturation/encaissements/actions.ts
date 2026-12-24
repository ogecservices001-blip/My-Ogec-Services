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
import { genererMiseEnDemeure } from "@/lib/facturation/pdf-mise-en-demeure";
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
  const { data: f } = await supabase.from("factures").select("id, numero, annee, chrono, objets").eq("id", id).maybeSingle();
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

export async function creerFactureManuelle(s: SaisieFactureManuelle): Promise<ActionResult & { numero?: string }> {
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
  rafraichir();
  return { ok: true, numero: r.facture.numero };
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
};

export async function enregistrerRelance(s: SaisieRelance): Promise<ActionResult> {
  const profile = await requireAdmin();
  if (s.facture_ids.length === 0) return { ok: false, erreur: "Coche au moins une facture." };
  if (![1, 2, 3].includes(s.niveau)) return { ok: false, erreur: "Choisis le niveau de relance." };
  if (!CANAUX_RELANCE[s.canal]) return { ok: false, erreur: "Choisis le moyen de relance." };
  const supabase = await createClient();
  const { data: factures } = await supabase.from("factures").select("id, numero, type").in("id", s.facture_ids);
  if (!factures || factures.length !== s.facture_ids.length || factures.some((f) => f.type !== "facture")) {
    return { ok: false, erreur: "Une des factures est introuvable : actualise la page." };
  }

  let destinataires = "";
  if (s.canal === "mail") {
    const v = validerDestinataires(s.destinataires);
    if (!v.ok) return v;
    if (!s.sujet.trim()) return { ok: false, erreur: "Écris l'objet du mail." };
    if (!s.corps.trim()) return { ok: false, erreur: "Écris le texte du mail." };
    try {
      if (s.niveau === 3) {
        const lettre = await genererMiseEnDemeure(supabase, s.facture_ids, s.corps.trim());
        if ("erreur" in lettre) return { ok: false, erreur: lettre.erreur };
        await envoyerMailRelance({
          destinataires: v.emails,
          sujet: s.sujet.trim(),
          corps: messageMiseEnDemeure(lettre.client, lettre.total, profile.name),
          piecesJointes: [{ filename: lettre.nomFichier, content: lettre.pdf, contentType: "application/pdf" }],
        });
      } else {
        await envoyerMailRelance({ destinataires: v.emails, sujet: s.sujet.trim(), corps: s.corps.trim() });
      }
    } catch (e) {
      const detail = messageErreur(e);
      await signalerIncident({
        source: "mail",
        titre: `Relance facture non envoyée (${factures.map((f) => f.numero).join(", ")})`,
        detail,
        objetType: "facture",
        objetId: factures[0].id,
        lien: "/facturation/encaissements",
      });
      return { ok: false, erreur: `Le mail n'est pas parti : ${detail}` };
    }
    destinataires = v.emails.join(", ");
  }

  const jour = aujourdhuiReunion();
  const { error } = await supabase.from("relances_factures").insert(
    factures.map((f) => ({
      facture_id: f.id,
      niveau: s.niveau,
      relance_le: jour,
      canal: s.canal,
      destinataires,
      note: s.note.trim(),
      par: profile.name,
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
  return { ok: true };
}

export async function supprimerRelance(id: string): Promise<ActionResult> {
  await requireAdmin();
  const supabase = await createClient();
  const { error } = await supabase.from("relances_factures").delete().eq("id", id);
  if (error) return { ok: false, erreur: error.message };
  rafraichir();
  return { ok: true };
}
