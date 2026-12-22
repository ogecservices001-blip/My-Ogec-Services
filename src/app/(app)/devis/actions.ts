"use server";

import { CHOIX_VALIDITE_MOIS, DELAI_RELANCE_MOIS, ajouterMois, aujourdhuiReunion, frDepuisIso, type Relance } from "@/lib/devis/suivi-commercial";
import { validerDestinataires } from "@/lib/repertoire/contacts-courriel";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireAdmin } from "@/lib/auth";
import type { ActionResult } from "@/lib/action-result";
import { ficheEquipement } from "@/lib/gmao/fiche-equipement";
import type { Tables } from "@/lib/types";
import { NATURES_DEVIS_SELECTIONNABLES, delaiAppro } from "@/lib/devis/constants";
import {
  formaterNumeroDevis,
  indiceSuivant,
  initialesDe,
  numeroAffaireDuSite,
  numeroRevise,
  prochainChrono,
} from "@/lib/devis/numerotation";
import {
  calculerPrixRevient,
  colonnesRemise,
  montantRemise,
  remiseVide,
  totalHTLignes,
  type CoutRevient,
  type LigneDevis,
  type RemiseDevis,
} from "@/lib/devis/pricing";
import { aplatirPaves, pavesDuDevis, type PaveDevis } from "@/lib/devis/paves";
import { genererPdfDevis } from "@/lib/devis/pdf";
import { estLigneRegieDefaut } from "@/lib/facturation/tarif-regie";
import { tauxHoraireDepuisArticles, type ArticlePU } from "@/lib/devis/referentiel-pu";
import { genererPdfBiEtPhotos } from "@/lib/bi/archive";
import { envoyerDevis } from "@/lib/devis/email";
import { blocageFacturationDevis } from "@/lib/devis/facturation";
import { coutAvecTauxHoraire } from "@/lib/devis/taux-horaire";

export type NouveauDevisInput = {
  siteId: string;
  /// Un pavé par équipement. La localisation reste un texte libre, utile
  /// notamment pour une Installation neuve (l'équipement n'existe pas encore).
  paves: PaveDevis[];
  coutRevient: CoutRevient;
  remise?: RemiseDevis;
  delaiApprovisionnement?: string;
  note?: string;
  /// Brouillon existant ("Devis en cours") qu'on finalise — le numéro
  /// officiel lui est alors attribué par mise à jour, pas par insertion
  /// d'une nouvelle ligne.
  brouillonId?: string;
  /// Signalement "Devis à établir" à l'origine du devis (équipement en
  /// texte libre), voir @/lib/bi/devis-a-etablir.
  signalementBi?: string;
};

const ERREUR_DOUBLON = "23505";

/// Commande lue d'un montant différent du devis, pas encore confirmée par le bureau.
async function ecartCommandeNonConfirme(supabase: Awaited<ReturnType<typeof createClient>>, id: string): Promise<boolean> {
  const { data } = await supabase.from("devis").select("montant, montant_commande, ecart_commande_confirme").eq("id", id).single();
  if (!data || data.montant_commande === null || data.montant === null || data.ecart_commande_confirme) return false;
  return Math.abs(data.montant_commande - data.montant) >= 0.01;
}

function nettoyerPaves(paves: PaveDevis[]): PaveDevis[] {
  return paves.map((p) => ({
    ...p,
    localisation: p.localisation.trim(),
    libelle: p.libelle.trim(),
    chapitre: p.equipementId ? "" : (p.chapitre ?? "").trim(),
    lignes: p.lignes.filter((l) => l.designation.trim()),
  }));
}
const ESSAIS_NUMERO = 5;

function noteDevis(note: string | undefined): string {
  return (note ?? "").replace(/\s+$/, "");
}

/// Montant enregistré du devis : total des lignes moins la remise
/// commerciale exceptionnelle, toujours recalculé côté serveur.
function montantNetDevis(lignes: LigneDevis[], coutRevient: CoutRevient, remise: RemiseDevis) {
  const prixRevient = calculerPrixRevient(lignes, coutRevient);
  const totalHT = totalHTLignes(lignes, prixRevient.coefficientVente, prixRevient.tauxHoraire);
  return { prixRevient, montant: Math.round((totalHT - montantRemise(totalHT, remise)) * 100) / 100 };
}

function verifierPaves(paves: PaveDevis[]): string | null {
  if (paves.length === 0) return "Ajoute au moins un équipement.";
  for (const pave of paves) {
    if (!pave.libelle) return "Le libellé est obligatoire sur chaque pavé.";
    if (!NATURES_DEVIS_SELECTIONNABLES[pave.nature]) return "Choisis une nature sur chaque pavé.";
    if (pave.lignes.length === 0) return "Ajoute au moins une ligne d'article sur chaque pavé.";
  }
  return null;
}

export async function chargerReferentielPU(): Promise<{ articles: ArticlePU[]; taux: { taux: number; trouve: boolean } }> {
  await requireAdmin();
  const supabase = await createClient();
  const { data } = await supabase.from("referentiel_pu").select("*").order("ordre").order("created_at");
  const articles = ((data as ArticlePU[] | null) ?? []).filter((a) => !estLigneRegieDefaut(a));
  return { articles, taux: tauxHoraireDepuisArticles(articles) };
}

export async function listerEquipementsDuSite(
  siteId: string,
): Promise<{ id: string; libelle: string; localisation: string; groupe: string; fiche: string }[]> {
  await requireAdmin();
  const supabase = await createClient();
  const { data } = await supabase
    .from("equipements")
    .select("id, nom, numero_equipement, localisation, groupe, champs_en_tete")
    .eq("site_id", siteId)
    .order("nom");
  return (data ?? []).map((e) => {
    return {
      id: e.id,
      libelle: e.nom,
      localisation: e.localisation,
      groupe: e.groupe,
      fiche: ficheEquipement(e.champs_en_tete),
    };
  });
}

/// Crée un devis avec son numéro attribué au moment de l'enregistrement :
/// si un autre devis a pris le même chrono entre-temps, la contrainte
/// d'unicité refuse l'insertion et on réessaie avec le numéro suivant.
export async function creerDevis(input: NouveauDevisInput): Promise<ActionResult & { numero?: string; id?: string }> {
  const profil = await requireAdmin();
  if (!input.siteId) return { ok: false, erreur: "Choisis un site." };
  const paves = nettoyerPaves(input.paves);
  const erreurPaves = verifierPaves(paves);
  if (erreurPaves) return { ok: false, erreur: erreurPaves };
  const champsPaves = aplatirPaves(paves);
  const remise = input.remise ?? remiseVide();

  const supabase = await createClient();
  const { data: brouillon } = input.brouillonId
    ? await supabase.from("devis").select("cout_revient").eq("id", input.brouillonId).single()
    : { data: null };
  const coutRevient = await coutAvecTauxHoraire(supabase, input.coutRevient, brouillon?.cout_revient ?? null);
  const { prixRevient, montant } = montantNetDevis(champsPaves.lignes, coutRevient, remise);

  const { data: site } = await supabase.from("sites").select("n_affaire").eq("id", input.siteId).single();
  if (!site) return { ok: false, erreur: "Site introuvable." };
  const affaire = numeroAffaireDuSite(site.n_affaire);
  if (!affaire) {
    return { ok: false, erreur: "Ce site n'a pas de N° Affaire : impossible de numéroter le devis." };
  }

  const maintenant = new Date();
  const annee = String(maintenant.getFullYear()).slice(-2);
  const dateDevis = maintenant.toLocaleDateString("fr-FR");
  const initiales = initialesDe(profil.name);

  for (let essai = 0; essai < ESSAIS_NUMERO; essai++) {
    const { data: existants } = await supabase.from("devis").select("numero").like("numero", `D-${annee}-%`);
    const chrono = prochainChrono((existants ?? []).map((d) => d.numero), annee);
    const numero = formaterNumeroDevis({
      annee,
      chrono,
      initiales,
      client: affaire.client,
      site: affaire.site,
      nature: champsPaves.nature,
    });

    const donnees = {
      numero,
      item: String(chrono),
      site_id: input.siteId,
      ...champsPaves,
      montant,
      ...colonnesRemise(remise),
      heures_prevues: prixRevient.heuresMO,
      debours_materiel_prevu: prixRevient.materiel,
      cout_revient: coutRevient,
      delai_approvisionnement: delaiAppro(input.delaiApprovisionnement),
      note: noteDevis(input.note),
      date_devis: dateDevis,
      redacteur: profil.name,
      annule: false,
      ...(input.signalementBi ? { signalement_bi: input.signalementBi } : {}),
    };
    // Finalisation d'un brouillon ("Devis en cours") : on met à jour la
    // ligne existante plutôt que d'en créer une nouvelle, pour que le
    // numéro officiel lui soit attribué sans dupliquer le devis.
    const { data: ligne, error } = input.brouillonId
      ? await supabase.from("devis").update(donnees).eq("id", input.brouillonId).select("id").single()
      : await supabase.from("devis").insert(donnees).select("id").single();
    if (!error) {
      revalidatePath("/devis");
      revalidatePath("/devis/en-cours");
      return { ok: true, numero, id: ligne?.id };
    }
    if (error.code !== ERREUR_DOUBLON) return { ok: false, erreur: error.message };
  }
  return { ok: false, erreur: "Impossible d'attribuer un numéro, réessaie." };
}

export type BrouillonDevisInput = {
  id?: string;
  siteId: string;
  paves: PaveDevis[];
  coutRevient: CoutRevient;
  remise?: RemiseDevis;
  delaiApprovisionnement?: string;
  note?: string;
  signalementBi?: string;
};

/// Enregistre un devis incomplet ("Devis en cours") pour le reprendre
/// plus tard — contrairement à `creerDevis`, aucun numéro officiel
/// n'est attribué ici (voir `devis_numero_key`, qui autorise plusieurs
/// lignes à numéro vide) : seul site_id est exigé, tout le reste peut
/// manquer.
export async function enregistrerBrouillonDevis(input: BrouillonDevisInput): Promise<ActionResult & { id?: string }> {
  const profil = await requireAdmin();
  if (!input.siteId) return { ok: false, erreur: "Choisis un site avant d'enregistrer." };

  const champsPaves = aplatirPaves(nettoyerPaves(input.paves));
  const lignesValides = champsPaves.lignes;
  const remise = input.remise ?? remiseVide();

  const supabase = await createClient();
  const { data: existant } = input.id
    ? await supabase.from("devis").select("cout_revient").eq("id", input.id).single()
    : { data: null };
  const coutRevient = await coutAvecTauxHoraire(supabase, input.coutRevient, existant?.cout_revient ?? null);
  const net = montantNetDevis(lignesValides, coutRevient, remise);
  const prixRevient = net.prixRevient;
  const montant = lignesValides.length > 0 ? net.montant : null;

  const donnees = {
    site_id: input.siteId,
    ...champsPaves,
    montant,
    ...colonnesRemise(remise),
    heures_prevues: prixRevient.heuresMO,
    debours_materiel_prevu: prixRevient.materiel,
    cout_revient: coutRevient,
    delai_approvisionnement: delaiAppro(input.delaiApprovisionnement),
    note: noteDevis(input.note),
    date_devis: new Date().toLocaleDateString("fr-FR"),
    redacteur: profil.name,
    annule: false,
    ...(input.signalementBi ? { signalement_bi: input.signalementBi } : {}),
  };

  if (input.id) {
    const { error } = await supabase.from("devis").update(donnees).eq("id", input.id);
    if (error) return { ok: false, erreur: error.message };
    revalidatePath("/devis");
    revalidatePath("/devis/en-cours");
    return { ok: true, id: input.id };
  }

  const { data, error } = await supabase.from("devis").insert(donnees).select("id").single();
  if (error) return { ok: false, erreur: error.message };
  revalidatePath("/devis");
  revalidatePath("/devis/en-cours");
  return { ok: true, id: data.id };
}

export type RevisionDevisInput = {
  paves: PaveDevis[];
  coutRevient: CoutRevient;
  remise: RemiseDevis;
  delaiApprovisionnement?: string;
  note?: string;
};

/// Révision d'un devis pas encore commandé : la version actuelle est archivée
/// telle quelle dans devis_revisions, puis le devis prend l'indice suivant.
export async function reviserDevis(id: string, input: RevisionDevisInput): Promise<ActionResult & { numero?: string }> {
  const profil = await requireAdmin();
  const supabase = await createClient();
  const { data: devis } = await supabase.from("devis").select("*").eq("id", id).single();
  if (!devis) return { ok: false, erreur: "Devis introuvable." };
  if (!devis.numero) return { ok: false, erreur: "Ce devis n'est pas encore créé : finalise-le d'abord." };
  if (devis.annule) return { ok: false, erreur: "Un devis annulé ne se révise pas." };
  if (devis.date_commande_client) {
    return { ok: false, erreur: "Ce devis est commandé par le client : il ne peut plus être révisé." };
  }

  const paves = nettoyerPaves(input.paves);
  const erreurPaves = verifierPaves(paves);
  if (erreurPaves) return { ok: false, erreur: erreurPaves };
  const champsPaves = aplatirPaves(paves);
  const coutRevient = await coutAvecTauxHoraire(supabase, input.coutRevient, devis.cout_revient);
  const { prixRevient, montant } = montantNetDevis(champsPaves.lignes, coutRevient, input.remise);

  const indice = indiceSuivant(devis.indice_revision);
  const numero = numeroRevise(devis.numero, champsPaves.nature, indice);

  const { error: errArchive } = await supabase.from("devis_revisions").insert({
    devis_id: id,
    indice: devis.indice_revision,
    numero: devis.numero,
    donnees: devis,
    revise_par: profil.name,
  });
  if (errArchive) return { ok: false, erreur: errArchive.message };

  const { error } = await supabase
    .from("devis")
    .update({
      numero,
      indice_revision: indice,
      ...champsPaves,
      montant,
      ...colonnesRemise(input.remise),
      heures_prevues: prixRevient.heuresMO,
      debours_materiel_prevu: prixRevient.materiel,
      cout_revient: coutRevient,
      delai_approvisionnement: delaiAppro(input.delaiApprovisionnement),
      note: noteDevis(input.note),
      date_devis: new Date().toLocaleDateString("fr-FR"),
      envoyee_le: "",
      updated_at: new Date().toISOString(),
    })
    .eq("id", id);
  if (error) {
    return { ok: false, erreur: error.code === ERREUR_DOUBLON ? "Ce numéro de révision existe déjà." : error.message };
  }

  revalidatePath("/devis");
  revalidatePath(`/devis/${id}/statut`);
  revalidatePath("/prestations");
  return { ok: true, numero };
}

export async function apercuDevis(input: NouveauDevisInput & { revision?: boolean }): Promise<ActionResult & { pdf?: string }> {
  const profil = await requireAdmin();
  if (!input.siteId) return { ok: false, erreur: "Choisis un site." };
  const supabase = await createClient();
  const { data: existant } = input.brouillonId
    ? await supabase.from("devis").select("*").eq("id", input.brouillonId).single()
    : { data: null };
  const { data: site } = await supabase.from("sites").select("nom, site").eq("id", input.siteId).single();
  if (!site) return { ok: false, erreur: "Site introuvable." };

  const champsPaves = aplatirPaves(nettoyerPaves(input.paves));
  const remise = input.remise ?? remiseVide();
  const coutRevient = await coutAvecTauxHoraire(supabase, input.coutRevient, existant?.cout_revient ?? null);
  const numero =
    input.revision && existant?.numero
      ? `${numeroRevise(existant.numero, champsPaves.nature, indiceSuivant(existant.indice_revision))} (aperçu)`
      : "(aperçu)";

  const devis = {
    ...(existant ?? {}),
    ...champsPaves,
    ...colonnesRemise(remise),
    numero,
    site_id: input.siteId,
    cout_revient: coutRevient,
    delai_approvisionnement: delaiAppro(input.delaiApprovisionnement),
    note: noteDevis(input.note),
    date_devis: new Date().toLocaleDateString("fr-FR"),
    redacteur: existant?.redacteur || profil.name,
    validite_mois: existant?.validite_mois ?? 1,
  } as unknown as Tables<"devis">;

  const pdfBytes = await genererPdfDevis({ devis, site });
  return { ok: true, pdf: Buffer.from(pdfBytes).toString("base64") };
}

/// Une ligne de devis telle que lue par l'import Excel.
export type DevisInput = {
  numero: string;
  item: string;
  redacteur: string;
  nature: string;
  date_devis: string;
  libelle: string;
  montant: number | null;
  date_commande_client: string;
  reference_client: string;
  statut_commande_fournisseur: string;
  date_mise_a_disposition_fourniture: string;
  bi_reference_historique: string;
  mois_facturation: string;
  remarques: string;
  debours_materiel_prevu: number | null;
  heures_prevues: number | null;
  email_responsable_contrat: string;
  annule: boolean;
  equipement_id?: string | null;
  equipements_supplementaires?: string[];
  localisation?: string;
};

const FORMAT_MOIS_ANNEE = /^\d{2}-\d{4}$/;

/// Mois de mise en facturation, format "MM-AAAA" imposé — séparé de
/// Réviser pour rester accessible depuis la fiche devis (pas de
/// gros formulaire modal à ouvrir juste pour ce champ).
export async function modifierMoisFacturation(id: string, moisFacturation: string): Promise<ActionResult> {
  await requireAdmin();
  if (moisFacturation && !FORMAT_MOIS_ANNEE.test(moisFacturation)) {
    return { ok: false, erreur: "Format attendu : MM-AAAA (ex : 10-2026)." };
  }

  const supabase = await createClient();
  if (moisFacturation && (await ecartCommandeNonConfirme(supabase, id))) {
    return { ok: false, erreur: "Le montant de la commande diffère du devis : confirme l'écart avant de passer en facturable." };
  }
  if (moisFacturation) {
    const blocage = await blocageFacturationDevis(supabase, id);
    if (blocage) return { ok: false, erreur: blocage };
  }
  const { error } = await supabase
    .from("devis")
    .update({ mois_facturation: moisFacturation, facturable_par_bi: "", updated_at: new Date().toISOString() })
    .eq("id", id);
  if (error) return { ok: false, erreur: error.message };

  revalidatePath(`/devis/${id}/statut`);
  revalidatePath("/devis");
  return { ok: true };
}

export type StatutDevisInput = {
  date_commande_client: string;
  reference_client: string;
  annule: boolean;
};

/// Changement de statut ciblé (commandé / annulé / remis en attente),
/// sans passer par le formulaire complet — le badge de
/// statut sur Chrono Devis ouvre directement cette action.
export async function changerStatutDevis(id: string, input: StatutDevisInput): Promise<ActionResult> {
  await requireAdmin();
  const supabase = await createClient();
  // Commandé, annulé ou remis en attente : plus « perdu » ; une fois commandé
  // ou annulé, plus rien à relancer.
  const finRelance = input.date_commande_client || input.annule ? { rappel_relance: false, prochaine_relance: null } : {};
  const { error } = await supabase
    .from("devis")
    .update({ ...input, perdu_le: null, motif_perte: "", ...finRelance, updated_at: new Date().toISOString() })
    .eq("id", id);
  if (error) return { ok: false, erreur: error.message };

  revalidatePath("/devis");
  revalidatePath("/prestations");
  return { ok: true };
}

/// Équipement de chaque pavé, dans l'ordre des pavés ("" = aucun).
export async function lierEquipementsPaves(id: string, equipementIds: string[]): Promise<ActionResult> {
  await requireAdmin();
  const supabase = await createClient();
  const { data: devis } = await supabase.from("devis").select("*").eq("id", id).single();
  if (!devis) return { ok: false, erreur: "Devis introuvable." };

  const idsChoisis = equipementIds.filter(Boolean);
  const { data: equipements } =
    idsChoisis.length > 0
      ? await supabase.from("equipements").select("id, nom, numero_equipement").in("id", idsChoisis)
      : { data: [] };
  const paves = pavesDuDevis(devis).map((pave, i) => {
    const equipement = (equipements ?? []).find((e) => e.id === equipementIds[i]);
    return {
      ...pave,
      equipementId: equipement?.id ?? null,
      equipementNom: equipement?.nom ?? "",
    };
  });

  const { error } = await supabase
    .from("devis")
    .update({ ...aplatirPaves(paves), updated_at: new Date().toISOString() })
    .eq("id", id);
  if (error) return { ok: false, erreur: error.message };

  revalidatePath("/devis");
  revalidatePath("/depannages");
  revalidatePath("/gmao", "layout");
  return { ok: true };
}

export async function supprimerDevis(id: string): Promise<ActionResult> {
  await requireAdmin();
  const supabase = await createClient();
  const { count } = await supabase
    .from("commandes_fournisseur")
    .select("id", { count: "exact", head: true })
    .eq("devis_id", id);
  if (count) {
    return { ok: false, erreur: "Suppression impossible : des commandes fournisseur sont liées à ce devis." };
  }

  const { error } = await supabase.from("devis").delete().eq("id", id);
  if (error) return { ok: false, erreur: error.message };

  revalidatePath("/devis");
  revalidatePath("/prestations");
  return { ok: true };
}

export async function envoyerDevisParEmail(
  id: string,
  destinataires: string[],
  rappel: boolean,
  joindreBi = false,
  pieces?: FormData,
  message?: string,
): Promise<ActionResult> {
  await requireAdmin();
  const choix = validerDestinataires(destinataires);
  if (!choix.ok) return choix;
  const supabase = await createClient();

  const { data: devis, error } = await supabase.from("devis").select("*").eq("id", id).single();
  if (error || !devis) return { ok: false, erreur: "Devis introuvable." };

  const { data: site } = await supabase.from("sites").select("nom, site, courriel_responsable").eq("id", devis.site_id).single();

  const pdfBytes = await genererPdfDevis({ devis, site: site ?? null });

  const piecesJointes: { filename: string; content: Buffer; contentType: string }[] = [];
  let biJoint: { numero: string; date: string | null } | null = null;
  const numeroBi = (devis.signalement_bi ?? "").split("|")[0].trim();
  if (joindreBi && numeroBi) {
    const { data: bon } = await supabase.from("bons_intervention").select("*").eq("numero", numeroBi).maybeSingle();
    if (!bon) return { ok: false, erreur: `BI ${numeroBi} introuvable : décoche-le pour envoyer le devis.` };
    const { bi, avecPhotos } = await genererPdfBiEtPhotos(supabase, bon);
    piecesJointes.push({ filename: `${bon.numero}.pdf`, content: avecPhotos ?? bi, contentType: "application/pdf" });
    biJoint = { numero: bon.numero, date: bon.date_intervention };
  }
  for (const f of pieces?.getAll("fichiers") ?? []) {
    if (!(f instanceof File) || f.size === 0) continue;
    piecesJointes.push({ filename: f.name, content: Buffer.from(await f.arrayBuffer()), contentType: f.type || "application/octet-stream" });
  }

  try {
    await envoyerDevis({ devis, site: site ?? null, destinataire: choix.emails, pdfBytes, piecesJointes, biJoint, message: message?.trim().slice(0, 10000) });
  } catch (e) {
    return { ok: false, erreur: e instanceof Error ? e.message : "Échec de l'envoi." };
  }

  const jour = aujourdhuiReunion();
  await supabase
    .from("devis")
    .update({
      envoyee_le: frDepuisIso(jour),
      rappel_relance: rappel,
      prochaine_relance: rappel ? ajouterMois(jour, DELAI_RELANCE_MOIS) : null,
    })
    .eq("id", id);
  revalidatePath(`/devis/${id}/statut`);
  return { ok: true };
}

export async function marquerDevisEnvoye(id: string, dateIso: string): Promise<ActionResult> {
  await requireAdmin();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateIso)) {
    return { ok: false, erreur: "Indique la date d'envoi.", champs: { "devis-date-envoi": "Indique la date d'envoi" } };
  }
  const supabase = await createClient();
  const { error } = await supabase.from("devis").update({ envoyee_le: frDepuisIso(dateIso) }).eq("id", id);
  if (error) return { ok: false, erreur: error.message };
  revalidatePath("/devis");
  revalidatePath(`/devis/${id}/statut`);
  return { ok: true };
}

export type SuiviCommercialInput ={ validite_mois: number; rappel_relance: boolean; prochaine_relance: string | null };

/// Validité de l'offre et rappel de relance, choisis par le bureau.
export async function majSuiviCommercial(id: string, input: SuiviCommercialInput): Promise<ActionResult> {
  await requireAdmin();
  if (!CHOIX_VALIDITE_MOIS.includes(input.validite_mois)) return { ok: false, erreur: "Validité invalide." };
  if (input.rappel_relance && !/^\d{4}-\d{2}-\d{2}$/.test(input.prochaine_relance ?? "")) {
    return { ok: false, erreur: "Indique la date du rappel de relance.", champs: { "devis-prochaine-relance": "Indique la date du rappel" } };
  }
  const supabase = await createClient();
  const { error } = await supabase
    .from("devis")
    .update({
      validite_mois: input.validite_mois,
      rappel_relance: input.rappel_relance,
      prochaine_relance: input.rappel_relance ? input.prochaine_relance : null,
      updated_at: new Date().toISOString(),
    })
    .eq("id", id);
  if (error) return { ok: false, erreur: error.message };
  revalidatePath(`/devis/${id}/statut`);
  revalidatePath("/");
  return { ok: true };
}

/// « J'ai relancé » : noté dans l'historique ; si le rappel est actif, le
/// suivant est repoussé d'un mois.
export async function noterRelance(id: string, note: string): Promise<ActionResult> {
  const profil = await requireAdmin();
  const supabase = await createClient();
  const { data: devis } = await supabase.from("devis").select("relances, rappel_relance").eq("id", id).single();
  if (!devis) return { ok: false, erreur: "Devis introuvable." };
  const jour = aujourdhuiReunion();
  const relances = [...((devis.relances as Relance[] | null) ?? []), { date: frDepuisIso(jour), par: profil.name, note: note.trim() }];
  const { error } = await supabase
    .from("devis")
    .update({
      relances,
      ...(devis.rappel_relance ? { prochaine_relance: ajouterMois(jour, DELAI_RELANCE_MOIS) } : {}),
      updated_at: new Date().toISOString(),
    })
    .eq("id", id);
  if (error) return { ok: false, erreur: error.message };
  revalidatePath(`/devis/${id}/statut`);
  revalidatePath("/");
  return { ok: true };
}

/// Refusé par le client ou perdu : sort des devis en attente et des relances.
export async function marquerDevisPerdu(id: string, motif: string): Promise<ActionResult> {
  await requireAdmin();
  if (!motif.trim()) return { ok: false, erreur: "Choisis le motif." };
  const supabase = await createClient();
  const { error } = await supabase
    .from("devis")
    .update({
      perdu_le: aujourdhuiReunion(),
      motif_perte: motif.trim(),
      rappel_relance: false,
      prochaine_relance: null,
      updated_at: new Date().toISOString(),
    })
    .eq("id", id)
    .eq("annule", false)
    .eq("date_commande_client", "");
  if (error) return { ok: false, erreur: error.message };
  revalidatePath("/devis");
  revalidatePath(`/devis/${id}/statut`);
  revalidatePath("/");
  return { ok: true };
}

export async function majSuiviFournitures(
  id: string,
  valeurs: { fourniture_stock_comptoir?: boolean; commande_fournisseur_terminee?: boolean; date_mise_a_disposition_fourniture?: string },
): Promise<ActionResult> {
  await requireAdmin();
  const supabase = await createClient();
  const { error } = await supabase.from("devis").update(valeurs).eq("id", id);
  if (error) return { ok: false, erreur: error.message };
  revalidatePath("/devis");
  revalidatePath(`/devis/${id}/statut`);
  return { ok: true };
}
