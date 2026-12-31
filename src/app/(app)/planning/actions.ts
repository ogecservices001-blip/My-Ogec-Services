"use server";

import { frequenceFiche } from "@/lib/planning/visites-a-planifier";
import { alignerSeries, harmoniserSeries } from "@/lib/planning/harmoniser-intervention";
import { moisDeDate, periodeVisite } from "@/lib/planning/periodes-visites";
import { cleSerie, colonnesSeries, compterFrequences, lireAutresSeries, partagerHeures, repartirSurGroupes, seriesDe, type Serie } from "@/lib/planning/series-visite";
import { calculerRepartitionVisite, majDatesInterventionSite, type RepartitionVisite } from "@/lib/planning/repartition";
import { recupererToutesLesLignes } from "@/lib/supabase/pagination";
import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { notifierProfil } from "@/lib/notifications/push";
import { prevenirTechnicien } from "@/lib/depannage/prevenir-technicien";
import { motifComplet } from "@/lib/depannage/motifs";
import { createClient } from "@/lib/supabase/server";
import { requireAdmin, requireProfile } from "@/lib/auth";
import type { ActionResult } from "@/lib/action-result";
import { creneauSchema, type CreneauInput } from "@/lib/validation/creneau";
import { quotaJournalier } from "@/lib/planning/quota";
import { envoyerAnnoncePassage } from "@/lib/planning/email";
import { ajouterHistorique } from "@/lib/planning/validation-historique";
import { chargerDepannagesPlanning, heuresDepannageDuJour } from "@/lib/planning/depannages";
import { analyserReference } from "@/lib/gmao/suggestion-reference-horaire";
import { EMPLACEMENTS_CONTACT, contactDeLEmplacement, libelleEmplacement, telephoneContact } from "@/lib/repertoire/emplacements-contact";
import { calculerHeuresVisite } from "@/lib/gmao/calcul-heures-visite";
import { type ColonnesTache, type InfosTache } from "@/lib/planning/tache";
import { chargerInfosTaches } from "@/lib/planning/tache-infos";
import { createAdminClient } from "@/lib/supabase/admin";
import { familleTechnicien } from "@/lib/gmao/realisation";
import { SANS_GROUPE, groupeEntretien } from "@/lib/bi/constants";
import type { ChampsEnTeteEquipement, ReferenceHoraire } from "@/lib/gmao/types";

/// Bureau et techniciens (lecture du planning général), jamais un compte client.
async function requireStaff() {
  const profile = await requireProfile();
  if (profile.role !== "admin" && profile.role !== "technicien") throw new Error("Accès réservé à l'équipe OGEC.");
  return profile;
}

export type CreneauAvecTechniciens = {
  id: string;
  site_id: string | null;
  devis_id: string | null;
  poste_hors_client_id: string | null;
  client_nom: string;
  site: string;
  date: string;
  heure_debut: string | null;
  heures_prevues: number;
  observations: string;
  visite_numero: number | null;
  visite_total: number | null;
  visite_annee: number | null;
  autres_series: Serie[];
  demande_nature: string;
  demande_objet: string;
  demande_contact: string;
  groupes: string[];
  techniciens: { id: string; name: string }[];
} & ColonnesTache & { tache: InfosTache | null };

/// Créneaux de la semaine, toutes familles confondues — vue bureau
/// uniquement (un technicien a sa propre requête filtrée, voir la page
/// "Mon planning").
export async function chargerCreneauxSemaine(debutISO: string, finISO: string): Promise<CreneauAvecTechniciens[]> {
  await requireStaff();
  const supabase = await createClient();
  const { data } = await supabase
    .from("creneaux_planning")
    .select(
      "id, site_id, devis_id, poste_hors_client_id, client_nom, site, date, heure_debut, heures_prevues, observations, visite_numero, visite_total, visite_annee, autres_series, demande_nature, demande_objet, demande_contact, groupes, tache_type, tache_description, tache_site_id, tache_equipement_id, tache_fournisseur_id, tache_commande_id, tache_faite_le, tache_faite_par, tache_commentaire, tache_contact, creneau_techniciens(technicien_id, profiles(id, name))",
    )
    .eq("annule", false)
    .gte("date", debutISO)
    .lte("date", finISO)
    .order("date");

  const infosTaches = await chargerInfosTaches(data ?? []);
  return (data ?? []).map((c) => ({
    id: c.id,
    site_id: c.site_id,
    devis_id: c.devis_id,
    poste_hors_client_id: c.poste_hors_client_id,
    client_nom: c.client_nom,
    site: c.site,
    date: c.date,
    heure_debut: c.heure_debut,
    heures_prevues: Number(c.heures_prevues),
    observations: c.observations,
    visite_numero: c.visite_numero,
    visite_total: c.visite_total,
    visite_annee: c.visite_annee,
    autres_series: lireAutresSeries(c.autres_series),
    demande_nature: c.demande_nature,
    demande_objet: c.demande_objet,
    demande_contact: c.demande_contact,
    groupes: c.groupes ?? [],
    tache_type: c.tache_type,
    tache_description: c.tache_description,
    tache_site_id: c.tache_site_id,
    tache_equipement_id: c.tache_equipement_id,
    tache_fournisseur_id: c.tache_fournisseur_id,
    tache_commande_id: c.tache_commande_id,
    tache_faite_le: c.tache_faite_le,
    tache_faite_par: c.tache_faite_par,
    tache_commentaire: c.tache_commentaire,
    tache_contact: c.tache_contact,
    tache: infosTaches.get(c.id) ?? null,
    techniciens: (c.creneau_techniciens ?? []).flatMap((ct) =>
      (Array.isArray(ct.profiles) ? ct.profiles : ct.profiles ? [ct.profiles] : []) as { id: string; name: string }[],
    ),
  }));
}

export type TechnicienOption = { id: string; name: string; qualite?: string };

/// Techniciens à qui on peut assigner du travail — "technicien" (compte
/// actif) ET "en_attente" (fiché mais sans compte de connexion encore,
/// même convention que l'assistant BI) : le bureau doit pouvoir
/// planifier tout le monde, pas seulement ceux qui ont déjà un accès à
/// l'appli. Jamais les admins (bureau), ni les comptes "client".
export async function chargerTechniciens(): Promise<TechnicienOption[]> {
  await requireStaff();
  const supabase = await createClient();
  const { data } = await supabase
    .from("profiles")
    .select("id, name, qualite")
    .in("role", ["technicien", "en_attente"])
    .order("name");
  return data ?? [];
}

export type PosteHorsClientOption = { id: string; client: string; site: string };

/// Référentiel des postes hors client (formation, bureau, absences...)
/// — fourni par le bureau, voir migration 0040.
export async function chargerPostesHorsClient(): Promise<PosteHorsClientOption[]> {
  await requireAdmin();
  const supabase = await createClient();
  const { data } = await supabase.from("postes_hors_client").select("id, client, site, item").order("item");
  return data ?? [];
}

/// Somme des heures déjà planifiées pour un technicien, à une date —
/// pour comparer au quota journalier (voir src/lib/planning/quota.ts)
/// avant d'ajouter un nouveau créneau.
async function heuresDejaPlanifiees(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  supabase: any,
  technicienId: string,
  date: string,
  creneauIdExclu?: string,
): Promise<number> {
  const { data } = await supabase
    .from("creneau_techniciens")
    .select("creneaux_planning!inner(id, date, heures_prevues, annule)")
    .eq("technicien_id", technicienId)
    .eq("creneaux_planning.date", date)
    .eq("creneaux_planning.annule", false);

  return ((data ?? []) as { creneaux_planning: { id: string; heures_prevues: number } }[])
    .filter((l) => l.creneaux_planning.id !== creneauIdExclu)
    .reduce((total, l) => total + Number(l.creneaux_planning.heures_prevues), 0);
}

/// Vérifie, pour chaque technicien du créneau, si l'ajout dépasse son
/// quota journalier (7.5h lun-jeu / 5h ven) — alerte non bloquante,
/// contrairement au jour férié/week-end (bloqué en base, voir migration
/// 0040, uniquement pour les interventions client).
export async function verifierQuota(
  technicienIds: string[],
  date: string,
  heuresPrevues: number,
  creneauIdExclu?: string,
): Promise<string[]> {
  const supabase = await createClient();
  const { data: techniciens } = await supabase.from("profiles").select("id, name").in("id", technicienIds);
  const quota = quotaJournalier(new Date(`${date}T00:00:00`));
  const depannages = await chargerDepannagesPlanning(supabase, date, date);

  const alertes: string[] = [];
  for (const t of techniciens ?? []) {
    const dejaPlanifie =
      (await heuresDejaPlanifiees(supabase, t.id, date, creneauIdExclu)) + heuresDepannageDuJour(depannages, t.id, date);
    const total = dejaPlanifie + heuresPrevues;
    if (total > quota) {
      alertes.push(`${t.name} aura ${total}h planifiées ce jour-là (quota ${quota}h).`);
    }
  }
  return alertes;
}

export async function verifierQuotaJours(
  technicienIds: string[],
  jours: { date: string; heures: number }[],
  creneauIdExclu?: string,
): Promise<string[]> {
  await requireAdmin();
  const alertes: string[] = [];
  for (const j of jours) {
    for (const a of await verifierQuota(technicienIds, j.date, j.heures, creneauIdExclu)) {
      alertes.push(`${j.date.split("-").reverse().join("/")} : ${a}`);
    }
  }
  return alertes;
}

async function enregistrerTechniciens(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  supabase: any,
  creneauId: string,
  technicienIds: string[],
): Promise<string | null> {
  const { error } = await supabase
    .from("creneau_techniciens")
    .insert(technicienIds.map((technicien_id) => ({ creneau_id: creneauId, technicien_id })));
  return error?.message ?? null;
}

/// Créneau déjà posé à l'identique (site, visite, jour, heure de début,
/// équipe) : message d'erreur, sinon null.
async function chercherDoublon(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  supabase: any,
  lignes: CreneauInput[],
  numero: number | null,
  total: number | null,
): Promise<string | null> {
  const { data, error } = await supabase
    .from("creneaux_planning")
    .select("date, heure_debut, groupes, creneau_techniciens(technicien_id)")
    .eq("site_id", lignes[0].site_id)
    .eq("visite_annee", lignes[0].visite_annee)
    .eq("visite_numero", numero)
    .eq("visite_total", total)
    .eq("annule", false)
    .is("devis_id", null)
    .in("date", lignes.map((l) => l.date));
  if (error) return error.message;
  const equipe = (ids: string[]) => [...new Set(ids)].sort().join();
  const heure = (h: string | null | undefined) => (h ?? "").slice(0, 5);
  const existants = (data ?? []) as { date: string; heure_debut: string | null; groupes: string[] | null; creneau_techniciens: { technicien_id: string }[] }[];
  const dates = lignes
    .filter((l) =>
      existants.some(
        (c) =>
          c.date === l.date &&
          heure(c.heure_debut) === heure(l.heure_debut) &&
          [...(c.groupes ?? [])].sort().join("|") === [...(l.groupes ?? [])].sort().join("|") &&
          equipe(c.creneau_techniciens.map((t) => t.technicien_id)) === equipe(l.technicien_ids),
      ),
    )
    .map((l) => l.date.split("-").reverse().join("/"));
  if (dates.length === 0) return null;
  return `Ce créneau existe déjà le ${dates.join(", ")} (même visite, même équipe). Rien n'a été enregistré.`;
}

/// Un créneau par jour de la période, chacun avec tous les techniciens
/// choisis. Tout ou rien : si un jour échoue, les créneaux déjà créés sont
/// retirés.
export async function creerCreneaux(
  input: Omit<CreneauInput, "date" | "heures_prevues">,
  jours: { date: string; heures: number }[],
): Promise<{ ok: true; ids: string[] } | { ok: false; erreur: string }> {
  const profile = await requireAdmin();
  if (jours.length === 0) return { ok: false, erreur: "Aucun jour à planifier." };
  const lignes = [];
  for (const j of jours) {
    const parsed = creneauSchema.safeParse({ ...input, date: j.date, heures_prevues: j.heures });
    if (!parsed.success) return { ok: false, erreur: parsed.error.issues[0]?.message ?? "Formulaire invalide." };
    lignes.push(parsed.data);
  }

  const supabase = await createClient();
  const series = seriesDe(lignes[0]);
  let aAligner: string[] = [];
  let colonnes = colonnesSeries(series);
  if (lignes[0].site_id && !lignes[0].devis_id && lignes[0].visite_annee && series.length > 0) {
    const h = await harmoniserSeries(supabase, lignes[0].site_id, lignes[0].visite_annee, series);
    if (!h.ok) return h;
    aAligner = h.aAligner;
    colonnes = colonnesSeries(h.series);
    const doublon = await chercherDoublon(supabase, lignes, colonnes.visite_numero, colonnes.visite_total);
    if (doublon) return { ok: false, erreur: doublon };
  }
  const ids: string[] = [];
  for (const v of lignes) {
    const { data: creneau, error } = await supabase
      .from("creneaux_planning")
      .insert({
        site_id: v.site_id,
        devis_id: v.devis_id,
        poste_hors_client_id: v.poste_hors_client_id,
        client_nom: v.client_nom,
        site: v.site,
        date: v.date,
        heure_debut: v.heure_debut,
        heures_prevues: v.heures_prevues,
        observations: v.observations,
        ...colonnes,
        visite_annee: v.visite_annee,
        demande_nature: v.demande_nature,
        demande_objet: v.demande_objet,
        demande_contact: v.demande_contact,
        groupes: v.groupes,
        tache_type: v.tache_type,
        tache_description: v.tache_description,
        tache_site_id: v.tache_site_id,
        tache_equipement_id: v.tache_equipement_id,
        tache_fournisseur_id: v.tache_fournisseur_id,
        tache_commande_id: v.tache_commande_id,
        tache_contact: v.tache_contact,
        created_by: profile.id,
      })
      .select("id")
      .single();
    const erreur = error || !creneau ? (error?.message ?? `Impossible de créer le créneau du ${v.date}.`) : await enregistrerTechniciens(supabase, creneau.id, v.technicien_ids);
    if (creneau) ids.push(creneau.id);
    if (erreur) {
      if (ids.length) await supabase.from("creneaux_planning").delete().in("id", ids);
      return { ok: false, erreur: `${v.date.split("-").reverse().join("/")} : ${erreur}` };
    }
  }

  const erreurAlignement = await alignerSeries(supabase, aAligner, seriesDe(colonnes));
  if (erreurAlignement) {
    await supabase.from("creneaux_planning").delete().in("id", ids);
    return { ok: false, erreur: erreurAlignement };
  }

  if (input.site_id && !input.devis_id) await majDatesInterventionSite(supabase, input.site_id);
  revalidatePath("/planning");
  revalidatePath("/planning/mon-planning");
  return { ok: true, ids };
}

export async function modifierCreneau(id: string, input: CreneauInput): Promise<ActionResult & { demandeAnnulee?: boolean }> {
  const profile = await requireAdmin();
  const parsed = creneauSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, erreur: parsed.error.issues[0]?.message ?? "Formulaire invalide." };
  }
  const v = parsed.data;

  const supabase = await createClient();
  const { data: avant } = await supabase.from("creneaux_planning").select("date, heure_debut, site_id, devis_id, visite_annee, visite_numero, visite_total, autres_series").eq("id", id).single();
  const series = seriesDe(v);
  let aAligner: string[] = [];
  if (v.site_id && !v.devis_id && v.visite_annee && series.length > 0) {
    const inchange = avant && avant.site_id === v.site_id && avant.visite_annee === v.visite_annee && !avant.devis_id;
    const h = await harmoniserSeries(supabase, v.site_id, v.visite_annee, series, { creneauId: id, avant: inchange ? seriesDe(avant) : [] });
    if (!h.ok) return h;
    aAligner = h.aAligner;
  }
  const { error } = await supabase
    .from("creneaux_planning")
    .update({
      site_id: v.site_id,
      devis_id: v.devis_id,
      poste_hors_client_id: v.poste_hors_client_id,
      client_nom: v.client_nom,
      site: v.site,
      date: v.date,
      heure_debut: v.heure_debut,
      heures_prevues: v.heures_prevues,
      observations: v.observations,
      ...colonnesSeries(series),
      visite_annee: v.visite_annee,
      demande_nature: v.demande_nature,
      demande_objet: v.demande_objet,
      demande_contact: v.demande_contact,
      groupes: v.groupes,
      tache_type: v.tache_type,
      tache_description: v.tache_description,
      tache_site_id: v.tache_site_id,
      tache_equipement_id: v.tache_equipement_id,
      tache_fournisseur_id: v.tache_fournisseur_id,
      tache_commande_id: v.tache_commande_id,
      tache_contact: v.tache_contact,
    })
    .eq("id", id);
  if (error) return { ok: false, erreur: error.message };
  const erreurAlignement = await alignerSeries(supabase, aAligner, series);
  if (erreurAlignement) return { ok: false, erreur: erreurAlignement };

  await supabase.from("creneau_techniciens").delete().eq("creneau_id", id);
  const erreurTech = await enregistrerTechniciens(supabase, id, v.technicien_ids);
  if (erreurTech) return { ok: false, erreur: erreurTech };

  let demandeAnnulee = false;
  if (avant && (avant.date !== v.date || (avant.heure_debut ?? "").slice(0, 5) !== (v.heure_debut ?? "").slice(0, 5))) {
    const { data: annulees } = await supabase
      .from("demandes_validation_client")
      .update({ statut: "remplacee", motif_remplacement: "modification", traite_le: new Date().toISOString() })
      .contains("creneau_ids", [id])
      .neq("statut", "remplacee")
      .select("id");
    demandeAnnulee = (annulees ?? []).length > 0;
    for (const a of annulees ?? []) {
      await ajouterHistorique(supabase, a.id, {
        evenement: "date_modifiee",
        par: profile.name,
        detail: `${avant.date.split("-").reverse().join("/")} → ${v.date.split("-").reverse().join("/")}`,
      });
    }
  }

  if (!v.devis_id) {
    await majDatesInterventionSite(supabase, v.site_id);
    if (avant?.site_id && avant.site_id !== v.site_id) await majDatesInterventionSite(supabase, avant.site_id);
  }
  revalidatePath("/planning");
  revalidatePath("/planning/mon-planning");
  return { ok: true, demandeAnnulee };
}

export type ResultatDeplacement =
  | { ok: true; dateChangee: boolean; demandeAnnulee: boolean; clientConcerne: boolean }
  | { ok: false; erreur: string }
  | { ok: false; avertissements: string[] };

export async function deplacerCreneau(
  id: string,
  technicienSourceId: string,
  date: string,
  technicienCibleId: string,
  confirme: boolean,
): Promise<ResultatDeplacement> {
  await requireAdmin();
  const supabase = await createClient();
  const { data: c } = await supabase
    .from("creneaux_planning")
    .select("*, creneau_techniciens(technicien_id)")
    .eq("id", id)
    .single();
  if (!c) return { ok: false, erreur: "Créneau introuvable." };
  const { data: bi } = await supabase.from("bons_intervention").select("statut").eq("creneau_id", id).neq("statut", "brouillon").limit(1);
  if ((bi ?? []).length > 0) return { ok: false, erreur: "Ce créneau a déjà son BI : il ne peut plus être déplacé." };

  const actuels: string[] = ((c.creneau_techniciens ?? []) as { technicien_id: string }[]).map((t) => t.technicien_id);
  const techniciens: string[] = [...new Set(actuels.map((t) => (t === technicienSourceId ? technicienCibleId : t)))];
  const dateChangee = c.date !== date;
  if (!dateChangee && techniciens.length === actuels.length && techniciens.every((t) => actuels.includes(t))) {
    return { ok: true, dateChangee: false, demandeAnnulee: false, clientConcerne: false };
  }

  if (!confirme) {
    const avertissements: string[] = [];
    const { data: absences } = await supabase
      .from("creneaux_planning")
      .select("id, creneau_techniciens!inner(technicien_id, profiles(name))")
      .eq("date", date)
      .eq("annule", false)
      .ilike("client_nom", "absence")
      .in("creneau_techniciens.technicien_id", techniciens);
    for (const a of absences ?? []) {
      for (const ct of a.creneau_techniciens ?? []) {
        const p = (Array.isArray(ct.profiles) ? ct.profiles[0] : ct.profiles) as { name: string } | null;
        avertissements.push(`${p?.name ?? "Un technicien"} est absent ce jour-là.`);
      }
    }
    avertissements.push(...(await verifierQuota(techniciens, date, Number(c.heures_prevues), id)));
    if (dateChangee && c.site_id) {
      const { data: demandes } = await supabase
        .from("demandes_validation_client")
        .select("statut")
        .contains("creneau_ids", [id])
        .in("statut", ["attente", "valide", "autre_date"]);
      const statuts = new Set((demandes ?? []).map((d) => d.statut));
      if (statuts.has("valide")) avertissements.push("Le client avait accepté cette date : son accord sera annulé.");
      else if (statuts.size > 0) avertissements.push("Une demande d'accord est en cours chez le client : elle sera annulée.");
    }
    if (avertissements.length > 0) return { ok: false, avertissements };
  }

  const res = await modifierCreneau(id, {
    site_id: c.site_id,
    devis_id: c.devis_id,
    poste_hors_client_id: c.poste_hors_client_id,
    client_nom: c.client_nom,
    site: c.site,
    date,
    heure_debut: c.heure_debut ? String(c.heure_debut).slice(0, 5) : null,
    heures_prevues: Number(c.heures_prevues),
    observations: c.observations ?? "",
    technicien_ids: techniciens,
    visite_numero: c.visite_numero,
    visite_total: c.visite_total,
    visite_annee: c.visite_annee,
    autres_series: lireAutresSeries(c.autres_series),
    demande_nature: c.demande_nature,
    demande_objet: c.demande_objet,
    demande_contact: c.demande_contact,
    groupes: c.groupes ?? [],
    tache_type: c.tache_type,
    tache_description: c.tache_description,
    tache_site_id: c.tache_site_id,
    tache_equipement_id: c.tache_equipement_id,
    tache_fournisseur_id: c.tache_fournisseur_id,
    tache_commande_id: c.tache_commande_id,
    tache_contact: c.tache_contact,
  });
  if (!res.ok) {
    return { ok: false, erreur: /f[ée]ri|week/i.test(res.erreur) ? "Impossible de placer une intervention client un week-end ou un jour férié." : res.erreur };
  }
  return { ok: true, dateChangee, demandeAnnulee: Boolean(res.demandeAnnulee), clientConcerne: dateChangee && Boolean(c.site_id) };
}

export async function supprimerCreneau(id: string): Promise<ActionResult> {
  await requireAdmin();
  const supabase = await createClient();
  // .select() est indispensable ici : sans lui, une suppression bloquée
  // par une policy RLS renvoie error=null et 0 ligne affectée — un échec
  // totalement silencieux, impossible à distinguer d'un succès sans
  // vérifier le contenu réellement supprimé.
  const { data, error } = await supabase.from("creneaux_planning").delete().eq("id", id).select("id, site_id, devis_id");
  if (error) return { ok: false, erreur: error.message };
  if (!data || data.length === 0) {
    return { ok: false, erreur: "Rien n'a été supprimé — droits insuffisants ou créneau déjà supprimé." };
  }
  if (data[0].site_id && !data[0].devis_id) await majDatesInterventionSite(supabase, data[0].site_id);
  revalidatePath("/planning");
  revalidatePath("/planning/mon-planning");
  return { ok: true };
}

export type CreneauMonPlanning = Omit<CreneauAvecTechniciens, "techniciens">;

/// "Mon planning" — filtré explicitement par technicien connecté (pas
/// seulement confiance en la RLS, pour que le résultat reste correct
/// même pour un admin qui visiterait cette page par curiosité).
export async function chargerMesCreneaux(debutISO: string, finISO: string): Promise<CreneauMonPlanning[]> {
  const profile = await requireProfile();
  const supabase = await createClient();
  const { data } = await supabase
    .from("creneau_techniciens")
    .select(
      "creneaux_planning!inner(id, site_id, devis_id, poste_hors_client_id, client_nom, site, date, heure_debut, heures_prevues, observations, visite_numero, visite_total, visite_annee, autres_series, demande_nature, demande_objet, demande_contact, groupes, tache_type, tache_description, tache_site_id, tache_equipement_id, tache_fournisseur_id, tache_commande_id, tache_faite_le, tache_faite_par, tache_commentaire, tache_contact, annule)",
    )
    .eq("technicien_id", profile.id)
    .eq("creneaux_planning.annule", false)
    .gte("creneaux_planning.date", debutISO)
    .lte("creneaux_planning.date", finISO);

  const liste = (data ?? []).flatMap((l) => (Array.isArray(l.creneaux_planning) ? l.creneaux_planning : l.creneaux_planning ? [l.creneaux_planning] : []));
  const infosTaches = await chargerInfosTaches(liste);
  return liste
    .map((c) => ({ ...c, heures_prevues: Number(c.heures_prevues), autres_series: lireAutresSeries(c.autres_series), tache: infosTaches.get(c.id) ?? null }))
    .sort((a, b) => a.date.localeCompare(b.date));
}

export type HeuresVisitePlanning = { tech: number; assistant: number; total: number };

export type VisiteSerie = {
  numero: number;
  faite: boolean;
  programmees: number;
  heures: HeuresVisitePlanning;
  /// Mois de la période prévue ; null si la visite ne tombe pas dans l'année.
  periode: { debut: number; fin: number } | null;
};

export type SerieSite = { frequence: number; equipements: number; visites: VisiteSerie[]; prochaine: number | null };

export type GroupeVisiteSite = {
  nom: string;
  equipements: number;
  reserves: number;
  resume: { libelle: string; nb: number }[];
  heures: Record<string, HeuresVisitePlanning>;
  planifiees: Record<string, number>;
  creneaux: Record<string, CreneauGroupeVisite[]>;
};

export type CreneauGroupeVisite = { id: string; date: string; heures: number; techniciens: string[]; part: number };

export type InfoVisiteSite = {
  /// Fréquence la plus courante du site.
  frequence: number;
  annee: number;
  heuresContrat: number;
  /// Une série par fréquence du parc sous contrat, la plus courante d'abord.
  series: SerieSite[];
  equipementsCalcules: number;
  equipementsSansHeures: number;
  email: string;
  groupes: GroupeVisiteSite[];
};

/// Pour un site sous contrat et une année : une série de visites par
/// fréquence du parc. Chaque équipement ne compte que dans la sienne, avec ses
/// heures du Référentiel (visite 1 = colonne An, puis Sem / Tri / Mens), les
/// visites déjà faites (BI validés) et les heures déjà programmées.
export async function chargerInfoVisiteSite(siteId: string, annee: number, creneauxExclus: string[] = []): Promise<InfoVisiteSite | null> {
  await requireAdmin();
  const supabase = await createClient();
  const [{ data: site }, { data: equipements }, { data: creneaux }, { data: references }, { data: periodes }, { data: types }] = await Promise.all([
    supabase.from("sites").select("nb_heures_vendues, courriel_responsable, freq_entretien_an, date_prise_effet_contrat").eq("id", siteId).single(),
    supabase.from("equipements").select("id, groupe, type_equipement_id, champs_en_tete").eq("site_id", siteId).eq("hors_contrat", false),
    supabase
      .from("creneaux_planning")
      .select("id, visite_numero, visite_total, autres_series, heures_prevues, groupes, created_at, date, creneau_techniciens(technicien_id)")
      .eq("site_id", siteId)
      .eq("visite_annee", annee)
      .eq("annule", false)
      .is("devis_id", null),
    supabase.from("references_horaires").select("*"),
    supabase.from("periodes_visites").select("visite_numero, visite_total, mois_debut, mois_fin, origine").eq("site_id", siteId).eq("annee", annee),
    supabase.from("types_equipement").select("id, nom"),
  ]);
  if (!site) return null;

  const parc = (equipements ?? []).map((e) => {
    const champs = (e.champs_en_tete ?? {}) as ChampsEnTeteEquipement;
    const brut = champs.freqEntretienAnnuelle;
    const freq = typeof brut === "string" ? parseInt(brut, 10) : NaN;
    return {
      id: e.id,
      freq,
      groupe: groupeEntretien(e.groupe ?? ""),
      type: e.type_equipement_id ?? "",
      reference: analyserReference(champs, (references ?? []) as ReferenceHoraire[]).reference,
    };
  });
  const frequences = compterFrequences(parc.map((e) => e.freq));
  if (frequences.length === 0) frequences.push({ freq: frequenceFiche(site.freq_entretien_an) ?? 1, nb: 0 });

  const ids = parc.map((e) => e.id);
  const { data: faitesBrut } =
    ids.length > 0
      ? {
          data: await recupererToutesLesLignes<{ equipement_id: string; visite_numero: number }>((d, f) =>
            supabase.from("visites_entretien").select("equipement_id, visite_numero").eq("annee", annee).eq("site_id", siteId).order("id").range(d, f),
          ),
        }
      : { data: [] as { equipement_id: string; visite_numero: number }[] };
  const freqParId = new Map(parc.map((e) => [e.id, e.freq]));
  const faites = new Set((faitesBrut ?? []).map((f) => `${freqParId.get(f.equipement_id)}|${f.visite_numero}`));

  const heuresDe = (frequence: number, numero: number, groupe?: string): HeuresVisitePlanning => {
    let tech = 0;
    let assistant = 0;
    for (const e of parc) {
      if (!e.reference || e.freq !== frequence || (groupe !== undefined && e.groupe !== groupe)) continue;
      const h = calculerHeuresVisite(e.freq, numero, e.reference);
      if (h) {
        tech += Number(h.heuresTech) || 0;
        assistant += Number(h.heuresAssistant) || 0;
      }
    }
    return { tech, assistant, total: tech + assistant };
  };
  const heures = new Map<string, HeuresVisitePlanning>();
  for (const { freq } of frequences) for (let n = 1; n <= freq; n++) heures.set(cleSerie({ numero: n, total: freq }), heuresDe(freq, n));

  const programmees = new Map<string, number>();
  for (const c of creneaux ?? []) {
    if (!c.visite_numero || creneauxExclus.includes(c.id)) continue;
    const posees = Number(c.heures_prevues) * Math.max(1, (c.creneau_techniciens as unknown[] | null)?.length ?? 1);
    const portees = seriesDe(c);
    const parts = partagerHeures(posees, portees.map((p) => heures.get(cleSerie(p))?.total ?? 0));
    portees.forEach((p, i) => programmees.set(cleSerie(p), (programmees.get(cleSerie(p)) ?? 0) + parts[i]));
  }

  const stockees = new Map((periodes ?? []).map((p) => [cleSerie({ numero: p.visite_numero, total: p.visite_total }), p]));
  const moisContrat = moisDeDate(site.date_prise_effet_contrat, annee);
  const series: SerieSite[] = frequences.map(({ freq, nb }) => {
    const visites = Array.from({ length: freq }, (_, i) => {
      const cle = cleSerie({ numero: i + 1, total: freq });
      const p = periodeVisite(stockees.get(cle), moisContrat, freq, i + 1);
      return {
        numero: i + 1,
        faite: faites.has(cle),
        programmees: programmees.get(cle) ?? 0,
        heures: heures.get(cle)!,
        periode: p && { debut: p.debut, fin: p.fin },
      };
    });
    const prochaine =
      visites.find((v) => !v.faite && (v.heures.total <= 0 ? v.programmees === 0 : v.programmees < v.heures.total - 0.01))?.numero ?? null;
    return { frequence: freq, equipements: nb, visites, prochaine };
  });

  const calculables = parc.filter((e) => e.reference && Number.isFinite(e.freq) && e.freq >= 1);
  const nomType = new Map((types ?? []).map((t) => [t.id, t.nom]));
  const groupes: GroupeVisiteSite[] = [...new Set(parc.map((e) => e.groupe))]
    .sort((a, b) => (a === SANS_GROUPE ? 1 : b === SANS_GROUPE ? -1 : a.localeCompare(b, "fr", { numeric: true })))
    .map((nom) => {
      const du = parc.filter((e) => e.groupe === nom);
      const parType = new Map<string, number>();
      for (const e of du) {
        const libelle = nomType.get(e.type) || e.type || "Type non renseigné";
        parType.set(libelle, (parType.get(libelle) ?? 0) + 1);
      }
      const heuresGroupe: Record<string, HeuresVisitePlanning> = {};
      for (const { freq } of frequences) for (let n = 1; n <= freq; n++) heuresGroupe[cleSerie({ numero: n, total: freq })] = heuresDe(freq, n, nom);
      return {
        nom,
        equipements: du.length,
        reserves: du.filter((e) => familleTechnicien(e.type)).length,
        resume: [...parType.entries()].map(([libelle, nb]) => ({ libelle, nb })).sort((a, b) => b.nb - a.nb),
        heures: heuresGroupe,
        planifiees: {} as Record<string, number>,
        creneaux: {} as Record<string, CreneauGroupeVisite[]>,
      };
    });
  const nbGroupes = (c: { groupes: unknown }) => ((c.groupes as string[] | null) ?? []).length;
  const creneauxParGroupes = [...(creneaux ?? [])].sort(
    (a, b) => (nbGroupes(a) > 1 ? 1 : 0) - (nbGroupes(b) > 1 ? 1 : 0) || String(a.created_at).localeCompare(String(b.created_at)),
  );
  for (const c of creneauxParGroupes) {
    const noms = ((c.groupes as string[] | null) ?? []).filter((n) => groupes.some((g) => g.nom === n));
    if (!c.visite_numero || creneauxExclus.includes(c.id) || noms.length === 0) continue;
    const posees = Number(c.heures_prevues) * Math.max(1, (c.creneau_techniciens as unknown[] | null)?.length ?? 1);
    const portees = seriesDe(c);
    const parts = partagerHeures(posees, portees.map((p) => heures.get(cleSerie(p))?.total ?? 0));
    portees.forEach((p, i) => {
      const cle = cleSerie(p);
      const duCreneau = noms.map((n) => groupes.find((g) => g.nom === n)!);
      const partsGroupes = repartirSurGroupes(
        parts[i],
        duCreneau.map((g) => (g.heures[cle]?.total ?? 0) - (g.planifiees[cle] ?? 0)),
        duCreneau.map((g) => g.heures[cle]?.total ?? 0),
      );
      duCreneau.forEach((g, j) => {
        g.planifiees[cle] = (g.planifiees[cle] ?? 0) + partsGroupes[j];
        (g.creneaux[cle] ??= []).push({
          id: c.id,
          date: c.date,
          heures: Number(c.heures_prevues),
          techniciens: ((c.creneau_techniciens as { technicien_id: string }[] | null) ?? []).map((t) => t.technicien_id),
          part: partsGroupes[j],
        });
      });
    });
  }
  return {
    frequence: frequences[0].freq,
    annee,
    heuresContrat: parseFloat(String(site.nb_heures_vendues ?? "").replace(",", ".")) || 0,
    series,
    equipementsCalcules: calculables.length,
    equipementsSansHeures: parc.length - calculables.length,
    email: site.courriel_responsable ?? "",
    groupes,
  };
}

export type ConflitAbsence = { id: string; date: string; client_nom: string; site: string; techniciens: string[] };

/// Interventions client où un des techniciens est déjà programmé, sur les
/// jours où l'on veut poser son absence.
export async function chercherConflitsAbsence(technicienIds: string[], dates: string[]): Promise<ConflitAbsence[]> {
  await requireAdmin();
  if (technicienIds.length === 0 || dates.length === 0) return [];
  const supabase = await createClient();
  const { data } = await supabase
    .from("creneaux_planning")
    .select("id, date, client_nom, site, site_id, creneau_techniciens!inner(technicien_id, profiles(name))")
    .in("date", dates)
    .eq("annule", false)
    .not("site_id", "is", null)
    .in("creneau_techniciens.technicien_id", technicienIds)
    .order("date");
  return (data ?? []).map((c) => ({
    id: c.id,
    date: c.date,
    client_nom: c.client_nom,
    site: c.site,
    techniciens: (c.creneau_techniciens ?? []).flatMap((ct) =>
      ((Array.isArray(ct.profiles) ? ct.profiles : ct.profiles ? [ct.profiles] : []) as { name: string }[]).map((p) => p.name),
    ),
  }));
}

/// Annonce au client des dates de passage (sans les noms des techniciens).
export async function envoyerMailPlanning(creneauIds: string[], destinataire: string): Promise<ActionResult> {
  await requireAdmin();
  const email = destinataire.trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { ok: false, erreur: "Adresse email invalide." };
  const supabase = await createClient();
  const { data } = await supabase
    .from("creneaux_planning")
    .select("date, heure_debut, client_nom, site, devis_id, visite_numero, visite_total, visite_annee, autres_series")
    .in("id", creneauIds)
    .order("date");
  if (!data || data.length === 0) return { ok: false, erreur: "Créneaux introuvables." };
  try {
    await envoyerAnnoncePassage({ destinataire: email, creneaux: data });
  } catch (e) {
    return { ok: false, erreur: e instanceof Error ? e.message : "Échec de l'envoi." };
  }
  return { ok: true };
}

export async function chargerEmailSite(siteId: string): Promise<string> {
  await requireAdmin();
  const supabase = await createClient();
  const { data } = await supabase.from("sites").select("courriel_responsable").eq("id", siteId).single();
  return data?.courriel_responsable ?? "";
}

/// Contenu de la visite d'un créneau d'entretien : passages, groupes prévus
/// à chacun, heures prévues face aux heures planifiées.
export async function chargerRepartitionCreneau(creneauId: string): Promise<RepartitionVisite | null> {
  await requireStaff();
  const supabase = await createClient();
  const { data: c } = await supabase
    .from("creneaux_planning")
    .select("site_id, visite_annee, visite_numero, visite_total, autres_series, devis_id")
    .eq("id", creneauId)
    .single();
  if (!c?.site_id || c.devis_id || !c.visite_annee || !c.visite_numero) return null;
  return calculerRepartitionVisite(supabase, c.site_id, c.visite_annee, seriesDe(c));
}

export async function deplacerDepannage(demandeId: string, date: string, technicienId: string): Promise<ActionResult> {
  await requireAdmin();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return { ok: false, erreur: "Date invalide." };
  const supabase = await createClient();
  const { data: d } = await supabase
    .from("demandes_depannage")
    .select("numero, statut, intervenant_id, date_intervention_prevue, client_nom, client_site, equipement_nom, equipement_id, equipements_supplementaires, motifs_supplementaires, message")
    .eq("id", demandeId)
    .single();
  if (!d) return { ok: false, erreur: "Dépannage introuvable." };
  if (d.statut === "traitee") return { ok: false, erreur: "Ce dépannage est déjà traité." };
  const { data: tech } = await supabase.from("profiles").select("name").eq("id", technicienId).single();
  if (!tech) return { ok: false, erreur: "Technicien introuvable." };

  const { error } = await supabase
    .from("demandes_depannage")
    .update({ intervenant_id: technicienId, date_intervention_prevue: date })
    .eq("id", demandeId);
  if (error) return { ok: false, erreur: error.message };

  const lieu = [d.client_nom, d.client_site].filter(Boolean).join(" — ");
  const ancien = d.intervenant_id;
  if (ancien !== technicienId) {
    prevenirTechnicien(technicienId, {
      numero: String(d.numero),
      client: d.client_nom,
      site: d.client_site,
      equipement: d.equipement_nom,
      date,
      message: motifComplet(d),
    });
    if (ancien) {
      after(() =>
        notifierProfil(ancien, {
          titre: `Dépannage N°${d.numero} retiré de ton planning`,
          texte: [lieu, `Confié à ${tech.name}`].join("\n"),
          url: "/",
          tag: `depannage-${d.numero}`,
        }),
      );
    }
  } else if ((d.date_intervention_prevue ?? "") !== date) {
    after(() =>
      notifierProfil(technicienId, {
        titre: `Dépannage N°${d.numero} reporté au ${date.split("-").reverse().join("/")}`,
        texte: lieu,
        url: "/",
        tag: `depannage-${d.numero}`,
      }),
    );
  }

  revalidatePath("/planning");
  revalidatePath("/depannages");
  revalidatePath(`/depannages/${demandeId}`);
  return { ok: true };
}

export type InterlocuteurSite = { role: string; texte: string };

export async function chargerInterlocuteursSite(siteId: string): Promise<InterlocuteurSite[]> {
  await requireAdmin();
  const supabase = await createClient();
  const { data: site } = await supabase.from("sites").select("*").eq("id", siteId).single();
  if (!site) return [];
  const fiche = site as unknown as Record<string, unknown>;
  const vus = new Set<string>();
  const resultat: InterlocuteurSite[] = [];
  for (const e of EMPLACEMENTS_CONTACT) {
    const c = contactDeLEmplacement(fiche, e.valeur);
    if (!c.nom) continue;
    const tel = [c.portable, c.fixe].filter(Boolean).map(telephoneContact).join(" / ");
    const texte = [c.nom, tel].filter(Boolean).join(" — ");
    if (vus.has(texte.toLowerCase())) continue;
    vus.add(texte.toLowerCase());
    resultat.push({ role: libelleEmplacement(fiche, e), texte });
  }
  return resultat;
}

export type ChargeJourCollaborateur = { technicienId: string; date: string; deja: number; quota: number; details: string[] };

export async function chargerChargeCollaborateurs(
  technicienIds: string[],
  dates: string[],
  creneauExclu?: string,
): Promise<ChargeJourCollaborateur[]> {
  await requireAdmin();
  if (technicienIds.length === 0 || dates.length === 0) return [];
  const supabase = await createClient();
  const triees = [...dates].sort();
  const [{ data }, depannages] = await Promise.all([
    supabase
      .from("creneau_techniciens")
      .select("technicien_id, creneaux_planning!inner(id, date, heures_prevues, annule, client_nom, site)")
      .in("technicien_id", technicienIds)
      .in("creneaux_planning.date", dates)
      .eq("creneaux_planning.annule", false),
    chargerDepannagesPlanning(supabase, triees[0], triees[triees.length - 1]),
  ]);
  const lignes = (data ?? []) as unknown as {
    technicien_id: string;
    creneaux_planning: { id: string; date: string; heures_prevues: number; client_nom: string; site: string };
  }[];
  const resultat: ChargeJourCollaborateur[] = [];
  for (const technicienId of technicienIds) {
    for (const date of dates) {
      const duJour = lignes.filter((l) => l.technicien_id === technicienId && l.creneaux_planning.date === date && l.creneaux_planning.id !== creneauExclu);
      const heuresDepannage = heuresDepannageDuJour(depannages, technicienId, date);
      const details = duJour.map((l) => `${[l.creneaux_planning.client_nom, l.creneaux_planning.site].filter(Boolean).join(" — ")} ${Number(l.creneaux_planning.heures_prevues)} h`);
      if (heuresDepannage > 0) details.push(`Dépannage ${heuresDepannage} h`);
      resultat.push({
        technicienId,
        date,
        deja: duJour.reduce((t, l) => t + Number(l.creneaux_planning.heures_prevues), 0) + heuresDepannage,
        quota: quotaJournalier(new Date(`${date}T00:00:00`)),
        details,
      });
    }
  }
  return resultat;
}

export type OptionsTache = {
  fournisseurs: { id: string; nom: string; commune: string; interlocuteurs: string[] }[];
  commandes: { id: string; numero: string; fournisseur_id: string; date_commande: string }[];
};

export async function chargerOptionsTache(): Promise<OptionsTache> {
  await requireAdmin();
  const supabase = await createClient();
  const [{ data: fournisseurs }, { data: commandes }] = await Promise.all([
    supabase.from("fournisseurs").select("id, nom, commune, interlocuteurs").order("nom"),
    supabase.from("commandes_fournisseur").select("id, numero, fournisseur_id, date_commande").eq("brouillon", false).order("created_at", { ascending: false }).limit(500),
  ]);
  return {
    fournisseurs: (fournisseurs ?? []).map((f) => ({
      id: f.id,
      nom: f.nom,
      commune: f.commune,
      interlocuteurs: (Array.isArray(f.interlocuteurs) ? (f.interlocuteurs as { nom?: string; tel?: string; portable?: string }[]) : [])
        .map((i) => [i.nom, i.portable || i.tel].map((x) => (x ?? "").trim()).filter(Boolean).join(" — "))
        .filter(Boolean),
    })),
    commandes: commandes ?? [],
  };
}

export async function chargerEquipementsTache(siteId: string): Promise<{ id: string; nom: string; groupe: string; localisation: string }[]> {
  await requireAdmin();
  const supabase = await createClient();
  const { data } = await supabase.from("equipements").select("id, nom, groupe, localisation").eq("site_id", siteId).order("groupe").order("nom");
  return data ?? [];
}

export async function marquerTacheFaite(id: string, commentaire: string, annuler = false): Promise<ActionResult> {
  const profile = await requireStaff();
  const supabase = await createClient();
  if (profile.role !== "admin") {
    const { data: lien } = await supabase.from("creneau_techniciens").select("creneau_id").eq("creneau_id", id).eq("technicien_id", profile.id).maybeSingle();
    if (!lien) return { ok: false, erreur: "Cette tâche ne t'est pas attribuée." };
  }
  const { data, error } = await createAdminClient()
    .from("creneaux_planning")
    .update(
      annuler
        ? { tache_faite_le: null, tache_faite_par: "", tache_commentaire: "" }
        : { tache_faite_le: new Date().toISOString(), tache_faite_par: profile.name, tache_commentaire: commentaire.trim() },
    )
    .eq("id", id)
    .neq("tache_type", "")
    .select("id");
  if (error) return { ok: false, erreur: error.message };
  if (!data || data.length === 0) return { ok: false, erreur: "Tâche introuvable." };
  revalidatePath("/planning");
  revalidatePath("/planning/mon-planning");
  revalidatePath("/");
  return { ok: true };
}
