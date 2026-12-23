"use server";

import { ficheEquipement } from "@/lib/gmao/fiche-equipement";
import { avecHeure } from "@/lib/depannage/heure";
import { messageErreur, signalerIncident } from "@/lib/incidents";
import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { notifierProfil } from "@/lib/notifications/push";
import { prevenirTechnicien } from "@/lib/depannage/prevenir-technicien";
import { createClient } from "@/lib/supabase/server";
import { requireAdmin, requireProfile } from "@/lib/auth";
import { prochainChrono } from "@/lib/gmao/chrono";
import { adressesDemande, assemblerAdresses } from "@/lib/depannage/adresses";
import { envoyerConfirmationDepannage } from "@/lib/gmao/depannage-confirmation-email";
import { telInternational } from "@/lib/format";
import { lieuComplet, motifComplet } from "@/lib/depannage/motifs";
import type { ActionResult } from "@/lib/action-result";

function deuxChiffres(n: number): string {
  return String(n).padStart(2, "0");
}

function formaterDateJour(date: Date): string {
  return `${deuxChiffres(date.getDate())}/${deuxChiffres(date.getMonth() + 1)}/${date.getFullYear()}`;
}

export type EquipementDuSite = {
  id: string;
  nom: string;
  numero_equipement: string;
  localisation: string;
  groupe: string;
  fiche: string;
};

export async function chargerEquipementsDuSite(siteId: string): Promise<EquipementDuSite[]> {
  await requireProfile();
  const supabase = await createClient();
  const { data } = await supabase
    .from("equipements")
    .select("id, nom, numero_equipement, localisation, groupe, champs_en_tete")
    .eq("site_id", siteId)
    .order("nom");
  return (data ?? []).map(({ champs_en_tete, ...e }) => ({ ...e, fiche: ficheEquipement(champs_en_tete) }));
}

/// Contact principal, plus les copies choisies par le bureau (admin seulement).
async function adressesDuFormulaire(formData: FormData) {
  const profile = await requireProfile();
  const principal = String(formData.get("email") ?? "").trim();
  const copies = profile.role === "admin" ? String(formData.get("copies") ?? "").split(",") : [];
  return assemblerAdresses(principal, copies);
}

/// Équipement principal + suivants, tous du site choisi ; le nom affiché
/// les cite tous, dans l'ordre.
async function equipementsDuFormulaire(supabase: Awaited<ReturnType<typeof createClient>>, formData: FormData, siteId: string) {
  const ids = [
    String(formData.get("equipement_id") ?? "").trim(),
    ...String(formData.get("equipements_supplementaires") ?? "").split(","),
  ]
    .map((x) => x.trim())
    .filter((x, i, tous) => x && tous.indexOf(x) === i);
  if (ids.length === 0) return { equipementId: null, supplementaires: [] as string[], motifs: [] as string[], nom: "", localisations: new Map<string, string>() };
  const supplementairesSaisis = String(formData.get("equipements_supplementaires") ?? "").split(",").map((x) => x.trim());
  let motifsSaisis: unknown = [];
  try {
    motifsSaisis = JSON.parse(String(formData.get("motifs_supplementaires") ?? "[]"));
  } catch {
    motifsSaisis = [];
  }
  const motifParId = new Map(
    supplementairesSaisis.map((id, i) => [id, Array.isArray(motifsSaisis) ? String(motifsSaisis[i] ?? "").trim() : ""]),
  );
  const { data } = await supabase.from("equipements").select("id, nom, localisation").eq("site_id", siteId).in("id", ids);
  const nomParId = new Map((data ?? []).map((e) => [e.id, e.nom]));
  const valides = ids.filter((id) => nomParId.has(id));
  return {
    equipementId: valides[0] ?? null,
    supplementaires: valides.slice(1),
    motifs: valides.slice(1).map((id) => motifParId.get(id) ?? ""),
    nom: valides.map((id) => nomParId.get(id)).join(", "),
    localisations: new Map((data ?? []).map((e) => [e.id, e.localisation ?? ""])),
  };
}

export async function creerDepannage(
  _prevState: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  await requireAdmin();

  const siteId = String(formData.get("site_id") ?? "").trim();
  const message = String(formData.get("message") ?? "").trim();
  const intervenantId = String(formData.get("intervenant_id") ?? "").trim();
  const dateInterventionPrevue = String(formData.get("date_intervention_prevue") ?? "").trim();
  const heureInterventionPrevue = dateInterventionPrevue ? String(formData.get("heure_intervention_prevue") ?? "").trim() : "";
  const lieuPanne = String(formData.get("lieu_panne") ?? "").trim();
  const numeroDemandeClient = String(formData.get("numero_demande_client") ?? "").trim();
  const adresses = await adressesDuFormulaire(formData);
  if (!adresses.ok) return { ok: false, erreur: adresses.erreur, champs: { email: adresses.erreur } };
  const email = adresses.email;
  const envoyerEmail = formData.get("envoyer_email") === "1";

  if (!siteId) return { ok: false, erreur: "Le client/site est obligatoire." };
  if (!message) return { ok: false, erreur: "Merci de décrire la panne rencontrée." };

  const supabase = await createClient();

  const { data: site, error: errSite } = await supabase
    .from("sites")
    .select(
      "nom, site, n_affaire, code_postal, commune, adresse, interlocuteur_site, tel_fixe_interlocuteur_site, portable_interlocuteur_site",
    )
    .eq("id", siteId)
    .single();
  if (errSite || !site) return { ok: false, erreur: "Site introuvable." };

  const { equipementId, supplementaires, motifs, nom: equipementNom, localisations } = await equipementsDuFormulaire(supabase, formData, siteId);
  const motifTexte = motifComplet({
    message,
    equipement_nom: equipementNom,
    equipement_id: equipementId,
    equipements_supplementaires: supplementaires,
    motifs_supplementaires: motifs,
  });

  let intervenantTexte = "";
  if (intervenantId) {
    const { data: intervenant } = await supabase.from("profiles").select("name, portable").eq("id", intervenantId).single();
    if (intervenant) intervenantTexte = [intervenant.name, telInternational(intervenant.portable)].filter(Boolean).join(" — ");
  }

  const numero = await prochainChrono(supabase, "depannage");

  const { data: creee, error } = await supabase
    .from("demandes_depannage")
    .insert({
      numero,
      site_id: siteId,
      equipement_id: equipementId,
      equipements_supplementaires: supplementaires,
      motifs_supplementaires: motifs,
      client_nom: site.nom,
      client_site: site.site,
      equipement_nom: equipementNom,
      email,
      message,
      statut: "nouvelle",
      intervenant_id: intervenantId || null,
      date_intervention_prevue: dateInterventionPrevue || null,
      heure_intervention_prevue: heureInterventionPrevue || null,
      lieu_panne: lieuPanne,
      numero_demande_client: numeroDemandeClient,
    })
    .select("id")
    .single();
  if (error || !creee) return { ok: false, erreur: error?.message ?? "Échec de la création." };

  revalidatePath("/depannages");
  if (intervenantId) {
    prevenirTechnicien(intervenantId, {
      numero: String(numero),
      client: site.nom,
      site: site.site,
      equipement: equipementNom,
      date: dateInterventionPrevue,
      heure: heureInterventionPrevue,
      message: motifTexte,
    });
  }

  if (envoyerEmail && email) {
    try {
      await envoyerConfirmationDepannage({
        destinataire: adressesDemande(email),
        numero,
        nAffaire: site.n_affaire,
        clientNom: site.nom,
        clientSite: site.site,
        dateDemande: formaterDateJour(new Date()),
        motif: motifTexte,
        lieuPanne: lieuComplet(
          { message, equipement_nom: equipementNom, equipement_id: equipementId, equipements_supplementaires: supplementaires, motifs_supplementaires: motifs, lieu_panne: lieuPanne },
          localisations,
        ),
        equipements: equipementNom,
        numeroDemandeClient,
        intervenant: intervenantTexte,
        dateInterventionPrevue: dateInterventionPrevue ? avecHeure(formaterDateJour(new Date(`${dateInterventionPrevue}T00:00:00`)), heureInterventionPrevue) : "",
        codePostal: site.code_postal,
        commune: site.commune,
        adresse: site.adresse,
        interlocuteurSite: site.interlocuteur_site,
        tel1: telInternational(site.tel_fixe_interlocuteur_site),
        tel2: telInternational(site.portable_interlocuteur_site),
        informationComplementaire: "",
      });
      await supabase
        .from("demandes_depannage")
        .update({ email_prise_en_compte_envoye_le: new Date().toISOString() })
        .eq("id", creee.id);
    } catch (e) {
      // Le ticket est déjà créé — un échec d'envoi ne doit pas bloquer
      // le flux ni risquer une double création si le bureau réessaie.
      await signalerIncident({
        source: "mail",
        titre: `Confirmation du dépannage N°${numero} non envoyée au client`,
        detail: `${site.nom} — ${site.site} · ${email}
${messageErreur(e)}`,
        objetType: "depannage",
        objetId: creee.id,
        lien: `/depannages/${creee.id}`,
      });
    }
  }

  return { ok: true };
}

/// Met à jour un dépannage existant — même formulaire que la création
/// (NouveauDepannageForm en mode édition), utilisé notamment pour
/// assigner un technicien et une date d'intervention à un dépannage
/// encore "Nouveau".
export async function modifierDepannage(
  id: string,
  _prevState: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  await requireAdmin();

  const siteId = String(formData.get("site_id") ?? "").trim();
  const message = String(formData.get("message") ?? "").trim();
  const intervenantId = String(formData.get("intervenant_id") ?? "").trim();
  const dateInterventionPrevue = String(formData.get("date_intervention_prevue") ?? "").trim();
  const heureInterventionPrevue = dateInterventionPrevue ? String(formData.get("heure_intervention_prevue") ?? "").trim() : "";
  const lieuPanne = String(formData.get("lieu_panne") ?? "").trim();
  const numeroDemandeClient = String(formData.get("numero_demande_client") ?? "").trim();
  const adresses = await adressesDuFormulaire(formData);
  if (!adresses.ok) return { ok: false, erreur: adresses.erreur, champs: { email: adresses.erreur } };
  const email = adresses.email;
  const envoyerEmail = formData.get("envoyer_email") === "1";

  if (!siteId) return { ok: false, erreur: "Le client/site est obligatoire." };
  if (!message) return { ok: false, erreur: "Merci de décrire la panne rencontrée." };

  const supabase = await createClient();

  const { data: existante, error: errExistante } = await supabase
    .from("demandes_depannage")
    .select("numero, intervenant_id, date_intervention_prevue, heure_intervention_prevue")
    .eq("id", id)
    .single();
  if (errExistante || !existante) return { ok: false, erreur: "Dépannage introuvable." };

  const { data: site, error: errSite } = await supabase
    .from("sites")
    .select(
      "nom, site, n_affaire, code_postal, commune, adresse, interlocuteur_site, tel_fixe_interlocuteur_site, portable_interlocuteur_site",
    )
    .eq("id", siteId)
    .single();
  if (errSite || !site) return { ok: false, erreur: "Site introuvable." };

  const { equipementId, supplementaires, motifs, nom: equipementNom, localisations } = await equipementsDuFormulaire(supabase, formData, siteId);
  const motifTexte = motifComplet({
    message,
    equipement_nom: equipementNom,
    equipement_id: equipementId,
    equipements_supplementaires: supplementaires,
    motifs_supplementaires: motifs,
  });

  let intervenantTexte = "";
  if (intervenantId) {
    const { data: intervenant } = await supabase.from("profiles").select("name, portable").eq("id", intervenantId).single();
    if (intervenant) intervenantTexte = [intervenant.name, telInternational(intervenant.portable)].filter(Boolean).join(" — ");
  }

  const { error } = await supabase
    .from("demandes_depannage")
    .update({
      site_id: siteId,
      equipement_id: equipementId,
      equipements_supplementaires: supplementaires,
      motifs_supplementaires: motifs,
      client_nom: site.nom,
      client_site: site.site,
      equipement_nom: equipementNom,
      email,
      message,
      intervenant_id: intervenantId || null,
      date_intervention_prevue: dateInterventionPrevue || null,
      heure_intervention_prevue: heureInterventionPrevue || null,
      lieu_panne: lieuPanne,
      numero_demande_client: numeroDemandeClient,
    })
    .eq("id", id);
  if (error) return { ok: false, erreur: error.message };

  revalidatePath("/depannages");
  revalidatePath(`/depannages/${id}`);
  if (intervenantId && intervenantId !== existante.intervenant_id) {
    prevenirTechnicien(intervenantId, {
      numero: String(existante.numero),
      client: site.nom,
      site: site.site,
      equipement: equipementNom,
      date: dateInterventionPrevue,
      heure: heureInterventionPrevue,
      message: motifTexte,
    });
  }
  // Le technicien qui l'avait est prévenu automatiquement d'un report ou d'un retrait.
  const ancien = existante.intervenant_id;
  const lieu = [site.nom, site.site].filter(Boolean).join(" — ");
  if (ancien && ancien !== intervenantId) {
    after(() =>
      notifierProfil(ancien, {
        titre: `Dépannage N°${existante.numero} retiré de ton planning`,
        texte: `${lieu}
${intervenantTexte ? `Confié à ${intervenantTexte.split(" — ")[0]}` : "Plus assigné pour l'instant"}`,
        url: "/",
        tag: `depannage-${existante.numero}`,
      }),
    );
  } else if (
    ancien &&
    ((existante.date_intervention_prevue ?? "") !== dateInterventionPrevue ||
      (existante.heure_intervention_prevue ?? "") !== heureInterventionPrevue)
  ) {
    after(() =>
      notifierProfil(ancien, {
        titre: dateInterventionPrevue
          ? `Dépannage N°${existante.numero} prévu le ${avecHeure(dateInterventionPrevue.split("-").reverse().join("/"), heureInterventionPrevue)}`
          : `Dépannage N°${existante.numero} : date à redéfinir`,
        texte: lieu,
        url: "/",
        tag: `depannage-${existante.numero}`,
      }),
    );
  }

  if (envoyerEmail && email) {
    try {
      await envoyerConfirmationDepannage({
        destinataire: adressesDemande(email),
        numero: existante.numero,
        nAffaire: site.n_affaire,
        clientNom: site.nom,
        clientSite: site.site,
        dateDemande: formaterDateJour(new Date()),
        motif: motifTexte,
        lieuPanne: lieuComplet(
          { message, equipement_nom: equipementNom, equipement_id: equipementId, equipements_supplementaires: supplementaires, motifs_supplementaires: motifs, lieu_panne: lieuPanne },
          localisations,
        ),
        equipements: equipementNom,
        numeroDemandeClient,
        intervenant: intervenantTexte,
        dateInterventionPrevue: dateInterventionPrevue ? avecHeure(formaterDateJour(new Date(`${dateInterventionPrevue}T00:00:00`)), heureInterventionPrevue) : "",
        codePostal: site.code_postal,
        commune: site.commune,
        adresse: site.adresse,
        interlocuteurSite: site.interlocuteur_site,
        tel1: telInternational(site.tel_fixe_interlocuteur_site),
        tel2: telInternational(site.portable_interlocuteur_site),
        informationComplementaire: "",
      });
      await supabase
        .from("demandes_depannage")
        .update({ email_prise_en_compte_envoye_le: new Date().toISOString() })
        .eq("id", id);
    } catch (e) {
      await signalerIncident({
        source: "mail",
        titre: `Confirmation du dépannage N°${existante.numero} non envoyée au client`,
        detail: `${site.nom} — ${site.site} · ${email}
${messageErreur(e)}`,
        objetType: "depannage",
        objetId: id,
        lien: `/depannages/${id}`,
      });
    }
  }

  return { ok: true };
}
