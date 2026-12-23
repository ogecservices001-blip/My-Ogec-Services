"use server";

import { conserverChampsBloques } from "@/lib/gmao/champs-bloques";
import { MESSAGE_RESERVE_TECHNICIEN, peutIntervenir } from "@/lib/gmao/realisation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireProfile } from "@/lib/auth";
import { freqCouranteCalculee } from "@/lib/gmao/releve-service";
import { chargerDevisEnCoursParEquipement, type DevisEnCours } from "@/lib/devis/en-cours";
import { visitesDejaValidees } from "@/lib/gmao/visites";
import { aucuneSerieCommune, serieEquipement, type Serie } from "@/lib/planning/series-visite";
import type {
  ChampsEnTeteEquipement,
  ChecklistValues,
  Equipement,
  GroupesMesuresReleve,
  Releve,
  TypeEquipement,
} from "@/lib/gmao/types";
import type { ActionResult } from "@/lib/action-result";

/// Enregistre un relevé (visite) : met à jour les champs d'en-tête
/// permanents de l'équipement (marque, référence, type equipement...)
/// ET crée un nouveau document d'historique `releves` — comme
/// dynamic_releve_form_screen.dart, qui traite ces deux écritures comme
/// une seule action "Enregistrer le relevé". Avec `releve_id` : corrige un
/// relevé pas encore rattaché à une visite validée.
export async function creerReleve(
  equipementId: string,
  siteId: string,
  _prevState: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  const profile = await requireProfile();

  let champsEnTete: ChampsEnTeteEquipement = {};
  let checklistValues: ChecklistValues = {};
  let groupesMesures: GroupesMesuresReleve = {};
  try {
    champsEnTete = JSON.parse(String(formData.get("champs_en_tete_json") ?? "{}"));
    checklistValues = JSON.parse(String(formData.get("checklist_json") ?? "{}"));
    groupesMesures = JSON.parse(String(formData.get("groupes_mesures_json") ?? "{}"));
  } catch {
    return { ok: false, erreur: "Données du formulaire invalides." };
  }

  const supabase = await createClient();

  // Renvoi après coupure réseau (travail sans réseau) : le relevé est déjà
  // enregistré, rien à refaire.
  const cleEnvoi = String(formData.get("cle_envoi") ?? "").trim();
  if (cleEnvoi && !String(formData.get("releve_id") ?? "")) {
    const { data: deja } = await supabase.from("releves").select("id").eq("cle_envoi", cleEnvoi).maybeSingle();
    if (deja) return { ok: true };
  }

  const { data: equipement, error: errEq } = await supabase
    .from("equipements")
    .select("id, site_id, type_equipement_id, champs_en_tete")
    .eq("id", equipementId)
    .single();
  if (errEq || !equipement) return { ok: false, erreur: "Équipement introuvable." };
  if (!peutIntervenir(profile, equipement.type_equipement_id)) return { ok: false, erreur: MESSAGE_RESERVE_TECHNICIEN };
  if (profile.role !== "admin") {
    champsEnTete = conserverChampsBloques(champsEnTete, equipement.champs_en_tete as ChampsEnTeteEquipement);
  }

  const { data: type } = await supabase
    .from("types_equipement")
    .select("type_equipement1_fixe")
    .eq("id", equipement.type_equipement_id)
    .single();
  if (type?.type_equipement1_fixe) {
    champsEnTete.typeEquipement1 = type.type_equipement1_fixe;
  }


  const { error: errUpdate } = await supabase
    .from("equipements")
    .update({ champs_en_tete: champsEnTete })
    .eq("id", equipementId);
  if (errUpdate) return { ok: false, erreur: errUpdate.message };

  const nomTech = typeof champsEnTete.nomTech === "string" ? champsEnTete.nomTech : profile.name;
  const validation = String(formData.get("validation_fonctionnement") ?? "").trim() || null;
  const contenu = {
    nom_tech: nomTech,
    checklist_values: checklistValues,
    groupes_mesures: groupesMesures,
    validation_fonctionnement: validation,
    remarque1: String(formData.get("remarque1") ?? ""),
    remarque2: String(formData.get("remarque2") ?? ""),
    informations_internes: String(formData.get("informations_internes") ?? ""),
  };

  const releveId = String(formData.get("releve_id") ?? "");
  if (releveId) {
    const { data: modifies, error } = await supabase
      .from("releves")
      .update(contenu)
      .eq("id", releveId)
      .eq("equipement_id", equipementId)
      .is("bon_intervention_id", null)
      .select("id");
    if (error) return { ok: false, erreur: error.message };
    if (!modifies || modifies.length === 0) {
      return { ok: false, erreur: "Ce relevé est déjà rattaché à une visite validée : il ne se modifie plus." };
    }
  } else {
    const { error: errInsert } = await supabase.from("releves").insert({
      equipement_id: equipementId,
      site_id: siteId,
      date: dateReleve(formData.get("date_releve")),
      ...contenu,
      cle_envoi: cleEnvoi || null,
    });
    if (errInsert) return { ok: false, erreur: errInsert.message };
  }

  revalidatePath(`/gmao/clients/${siteId}/equipements`);
  revalidatePath(`/gmao/clients/${siteId}/equipements/${equipementId}`);
  return { ok: true };
}

/// Relevé saisi sans réseau : il garde l'heure de la saisie (pas celle de
/// l'envoi), si elle est plausible.
function dateReleve(saisie: FormDataEntryValue | null): string {
  const maintenant = Date.now();
  const t = typeof saisie === "string" && saisie ? Date.parse(saisie) : NaN;
  if (Number.isFinite(t) && t <= maintenant + 5 * 60_000 && t >= maintenant - 60 * 86_400_000) {
    return new Date(t).toISOString();
  }
  return new Date(maintenant).toISOString();
}

export type FicheReleve = {
  equipement: Equipement;
  type: TypeEquipement;
  freqCourante: number | null;
  devisEnCours: DevisEnCours[];
  depannagesOuverts: { id: string; numero: string; message: string }[];
  /// Relevé pas encore rattaché à une visite : rouvert pour correction.
  releveExistant: Releve | null;
};

/// Tout ce qu'il faut pour ouvrir la fiche d'entretien d'un équipement depuis
/// le BI Entretien, sans quitter l'assistant.
export async function chargerFicheReleve(equipementId: string): Promise<FicheReleve | null> {
  const profile = await requireProfile();
  const supabase = await createClient();
  const { data: equipement } = await supabase.from("equipements").select("*").eq("id", equipementId).single();
  if (!equipement || !peutIntervenir(profile, equipement.type_equipement_id)) return null;
  const [{ data: type }, freqCourante, devisParEquipement, { data: depannages }, { data: releves }] = await Promise.all([
    supabase.from("types_equipement").select("*").eq("id", equipement.type_equipement_id).single(),
    freqCouranteCalculee(supabase, equipementId),
    chargerDevisEnCoursParEquipement(),
    supabase
      .from("demandes_depannage")
      .select("id, numero, message")
      .or(`equipement_id.eq.${equipementId},equipements_supplementaires.cs.{${equipementId}}`)
      .neq("statut", "traitee")
      .order("date_creation", { ascending: false }),
    supabase
      .from("releves")
      .select("*")
      .eq("equipement_id", equipementId)
      .is("bon_intervention_id", null)
      .order("date", { ascending: false })
      .limit(1),
  ]);
  if (!type) return null;
  return {
    equipement: equipement as Equipement,
    type: type as TypeEquipement,
    freqCourante,
    devisEnCours: devisParEquipement[equipementId] ?? [],
    depannagesOuverts: (depannages ?? []) as { id: string; numero: string; message: string }[],
    releveExistant: ((releves ?? [])[0] as Releve | undefined) ?? null,
  };
}

export type EtatReleveVisite =
  | { etat: "deja_fait"; fonctionnement: string; bi: string }
  | { etat: "en_attente"; fonctionnement: string }
  /// Hors contrat : le BI à facturer a déjà été transmis pour ce relevé.
  | { etat: "facture"; fonctionnement: string; bi: string };

/// État des relevés d'un site pour une visite donnée : déjà faite par un BI
/// validé (rattrapage : rien à refaire), relevé en attente, ou rien.
export async function etatRelevesVisite(
  siteId: string,
  visite: { numero: number; total: number; autres: Serie[] } | null,
  annee: number | null,
): Promise<Record<string, EtatReleveVisite>> {
  await requireProfile();
  const supabase = await createClient();
  const { data: enAttente } = await supabase
    .from("releves")
    .select("equipement_id, validation_fonctionnement, date")
    .eq("site_id", siteId)
    .is("bon_intervention_id", null)
    .order("date");
  const etat: Record<string, EtatReleveVisite> = {};
  for (const r of enAttente ?? []) {
    etat[r.equipement_id] = { etat: "en_attente", fonctionnement: r.validation_fonctionnement ?? "Fait" };
  }
  // BI à facturer (entretien hors contrat, sans devis) déjà transmis après le
  // relevé : l'équipement hors contrat est traité.
  const { data: factures } = await supabase
    .from("bons_intervention")
    .select("numero, created_at")
    .eq("site_id", siteId)
    .eq("pole", "25")
    .is("devis_id", null)
    .neq("statut", "brouillon")
    .order("created_at", { ascending: false })
    .limit(1);
  const derniereFacture = (factures ?? [])[0];
  if (derniereFacture) {
    const { data: horsContrat } = await supabase.from("equipements").select("id").eq("site_id", siteId).eq("hors_contrat", true);
    const ids = new Set((horsContrat ?? []).map((e) => e.id));
    for (const r of enAttente ?? []) {
      if (ids.has(r.equipement_id) && r.date <= derniereFacture.created_at) {
        etat[r.equipement_id] = { etat: "facture", fonctionnement: r.validation_fonctionnement ?? "Fait", bi: derniereFacture.numero };
      }
    }
  }
  if (visite && annee) {
    const { data: equipements } = await supabase.from("equipements").select("id, champs_en_tete").eq("site_id", siteId).eq("hors_contrat", false);
    const principale = { numero: visite.numero, total: visite.total };
    const series = [principale, ...visite.autres];
    const parc = ((equipements ?? []) as { id: string; champs_en_tete: Record<string, unknown> | null }[]).map((e) => ({
      id: e.id,
      freq: String(e.champs_en_tete?.freqEntretienAnnuelle ?? ""),
    }));
    const aucune = aucuneSerieCommune(parc.map((e) => e.freq), series);
    const avecVisite = parc.map((e) => ({ id: e.id, visite: serieEquipement(e.freq, series, principale, aucune) }));
    const numeroParId = new Map(avecVisite.map((e) => [e.id, e.visite?.numero]));
    const deja = await visitesDejaValidees(supabase, avecVisite, annee);
    if (deja.size > 0) {
      const { data: rattaches } = await supabase
        .from("releves")
        .select("equipement_id, validation_fonctionnement, visite_numero")
        .eq("site_id", siteId)
        .eq("visite_annee", annee);
      const fonctionnement = new Map((rattaches ?? []).filter((r) => numeroParId.get(r.equipement_id) === r.visite_numero).map((r) => [r.equipement_id, r.validation_fonctionnement ?? "Fait"]));
      for (const [id, bi] of deja) {
        etat[id] = { etat: "deja_fait", fonctionnement: fonctionnement.get(id) ?? "Entretenu", bi };
      }
    }
  }
  return etat;
}
