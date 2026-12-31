"use server";

import { messageErreur, signalerIncident } from "@/lib/incidents";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import { requireAdmin } from "@/lib/auth";
import type { ActionResult } from "@/lib/action-result";
import { libelleSeries, seriesDe } from "@/lib/planning/series-visite";
import { cleIntervention, creneauxDesInterventions, type CreneauIntervention } from "@/lib/planning/intervention";
import { chargerEtatsValidation, joursOuvresAPartirDe, lienValidation, type StatutValidation } from "@/lib/planning/validation";
import { ajouterHistorique } from "@/lib/planning/validation-historique";
import { messageDemandeClient, objetDemandeCourt } from "@/lib/planning/demande-client-email";
import { demandeClientDesCreneaux } from "@/lib/planning/intervenants-demande";
import {
  envoyerConfirmationNouvelleDate,
  envoyerCopieInformation,
  envoyerDemande,
  envoyerRelance,
  messageParDefaut,
  type InfosDemande,
  type JourDemande,
} from "@/lib/planning/validation-email";

export type ContactClient = { role: string; nom: string; email: string };

export type GroupeDemande = { nom: string; ids: string[]; jours: JourDemande[] };

export type PreparationDemande = {
  creneauIds: string[];
  groupes: (GroupeDemande & { etat: StatutValidation | null })[];
  infos: InfosDemande;
  contacts: ContactClient[];
  destinataire: ContactClient | null;
  message: string;
  demandeEnCours: { statut: string; envoyeLe: string; destinataire: string } | null;
};

type CreneauComplet = CreneauIntervention & { heure_debut: string | null; client_nom: string; site: string; demande_contact: string };

async function groupeDuCreneau(creneauId: string) {
  const supabase = await createClient();
  const { data: creneau } = await supabase
    .from("creneaux_planning")
    .select("id, site_id, devis_id, visite_numero, visite_annee, visite_total, autres_series, date, heure_debut, client_nom, site, demande_nature, demande_contact")
    .eq("id", creneauId)
    .single();
  if (!creneau || !creneau.site_id) return null;
  const cle = cleIntervention(creneau);
  const groupe = (await creneauxDesInterventions(supabase, [creneau])).filter((c) => cleIntervention(c) === cle);
  const { data: details } = await supabase
    .from("creneaux_planning")
    .select("id, date, heure_debut, groupes")
    .in("id", groupe.map((c) => c.id))
    .order("date");
  let objet = "Intervention";
  const ids = (details ?? []).map((d) => d.id);
  const demandeClient = creneau.demande_nature ? await demandeClientDesCreneaux(supabase, ids) : null;
  if (demandeClient) {
    objet = objetDemandeCourt(demandeClient.nature, demandeClient.objet);
  } else if (creneau.devis_id) {
    const { data: devis } = await supabase.from("devis").select("numero, libelle").eq("id", creneau.devis_id).single();
    objet = `Travaux — devis ${[devis?.numero, devis?.libelle].filter(Boolean).join(" — ")}`;
  } else if (creneau.visite_numero) {
    objet = `Visite d'entretien ${libelleSeries(seriesDe(creneau))} — ${creneau.visite_annee ?? ""} de votre contrat de maintenance`;
  } else {
    objet = "Visite d'entretien de votre contrat de maintenance";
  }
  const jours: JourDemande[] = [];
  for (const d of details ?? []) if (!jours.some((j) => j.date === d.date)) jours.push({ date: d.date, heure: d.heure_debut });
  const parGroupe: GroupeDemande[] = [];
  if (!creneau.devis_id && !creneau.demande_nature && creneau.visite_numero && (details ?? []).some((d) => ((d.groupes as string[] | null) ?? []).length > 0)) {
    for (const d of details ?? []) {
      const nom = [...((d.groupes as string[] | null) ?? [])].sort((a, b) => a.localeCompare(b, "fr")).join(", ") || "Sans groupe";
      let gr = parGroupe.find((x) => x.nom === nom);
      if (!gr) {
        gr = { nom, ids: [], jours: [] };
        parGroupe.push(gr);
      }
      gr.ids.push(d.id);
      if (!gr.jours.some((j) => j.date === d.date)) gr.jours.push({ date: d.date, heure: d.heure_debut });
    }
    parGroupe.sort((a, b) => a.nom.localeCompare(b.nom, "fr"));
  }
  return { supabase, creneau: creneau as CreneauComplet, cle, ids, parGroupe, infos: { client_nom: creneau.client_nom, site: creneau.site, objet, jours, demandeClient } };
}

export async function preparerDemandeValidation(creneauId: string): Promise<PreparationDemande | null> {
  await requireAdmin();
  const g = await groupeDuCreneau(creneauId);
  if (!g) return null;
  const { data: site } = await g.supabase
    .from("sites")
    .select("interlocuteur_site, courriel_interlocuteur_site, interlocuteur_site_2, courriel_interlocuteur_site_2, interlocuteur_site_3, courriel_interlocuteur_site_3, interlocuteur_site_4, courriel_interlocuteur_site_4, responsable_contrat, courriel_responsable, interlocuteur_facturation, courriel_interlocuteur_facturation, interlocuteur_tiers, qualite_tiers, courriel_tiers, interlocuteur_tiers_2, qualite_tiers_2, courriel_tiers_2, interlocuteur_tiers_3, qualite_tiers_3, courriel_tiers_3, interlocuteur_tiers_4, qualite_tiers_4, courriel_tiers_4, interlocuteur_tiers_5, qualite_tiers_5, courriel_tiers_5")
    .eq("id", g.creneau.site_id as string)
    .single();
  const contacts: ContactClient[] = site
    ? [
        { role: "Interlocuteur sur site", nom: site.interlocuteur_site, email: site.courriel_interlocuteur_site },
        { role: "Interlocuteur sur site 2", nom: site.interlocuteur_site_2, email: site.courriel_interlocuteur_site_2 },
        { role: "Interlocuteur sur site 3", nom: site.interlocuteur_site_3, email: site.courriel_interlocuteur_site_3 },
        { role: "Interlocuteur sur site 4", nom: site.interlocuteur_site_4, email: site.courriel_interlocuteur_site_4 },
        { role: "Responsable du contrat", nom: site.responsable_contrat, email: site.courriel_responsable },
        { role: "Interlocuteur facturation", nom: site.interlocuteur_facturation, email: site.courriel_interlocuteur_facturation },
        ...([
          [1, site.interlocuteur_tiers, site.qualite_tiers, site.courriel_tiers],
          [2, site.interlocuteur_tiers_2, site.qualite_tiers_2, site.courriel_tiers_2],
          [3, site.interlocuteur_tiers_3, site.qualite_tiers_3, site.courriel_tiers_3],
          [4, site.interlocuteur_tiers_4, site.qualite_tiers_4, site.courriel_tiers_4],
          [5, site.interlocuteur_tiers_5, site.qualite_tiers_5, site.courriel_tiers_5],
        ] as const).map(([n, nom, role, email]) => ({ role: role?.trim() ? `Tiers ${n} (${role.trim()})` : `Tiers ${n}`, nom, email })),
      ].filter((c) => c.email?.trim())
    : [];
  const nomContact = (g.creneau.demande_contact ?? "").split(" — ")[0].trim().toLowerCase();
  const destinataire = (nomContact && contacts.find((c) => c.nom.trim().toLowerCase() === nomContact)) || contacts[0] || null;
  const { data: enCours } = await g.supabase
    .from("demandes_validation_client")
    .select("statut, envoye_le, destinataire_email")
    .eq("cle_intervention", g.cle)
    .neq("statut", "remplacee")
    .order("envoye_le", { ascending: false })
    .limit(1);
  const { count: anciennes } = await g.supabase
    .from("demandes_validation_client")
    .select("id", { count: "exact", head: true })
    .eq("cle_intervention", g.cle)
    .in("statut", ["valide", "remplacee"]);
  const etats = g.parGroupe.length ? await chargerEtatsValidation(g.supabase, g.ids) : new Map();
  return {
    creneauIds: g.ids,
    groupes: g.parGroupe.map((x) => ({ ...x, etat: (etats.get(x.ids[0])?.statut as StatutValidation | undefined) ?? null })),
    infos: g.infos,
    contacts,
    destinataire,
    message: g.infos.demandeClient
      ? messageDemandeClient({ nom: destinataire?.nom ?? "", site: g.infos.site, jours: g.infos.jours, demande: g.infos.demandeClient, changement: (anciennes ?? 0) > 0 })
      : messageParDefaut(destinataire?.nom ?? "", g.infos, (anciennes ?? 0) > 0),
    demandeEnCours: enCours?.[0]
      ? { statut: enCours[0].statut, envoyeLe: enCours[0].envoye_le, destinataire: enCours[0].destinataire_email }
      : null,
  };
}

async function urlBase(): Promise<string | undefined> {
  const h = await headers();
  const hote = h.get("x-forwarded-host") ?? h.get("host");
  return hote ? `${h.get("x-forwarded-proto") ?? "https"}://${hote}` : undefined;
}

export async function envoyerDemandeValidation(p: {
  creneauId: string;
  destinataireEmail: string;
  destinataireNom: string;
  copies: string[];
  message: string;
  groupes?: string[];
}): Promise<ActionResult> {
  const profile = await requireAdmin();
  const email = p.destinataireEmail.trim();
  const valide = (e: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);
  if (!valide(email)) return { ok: false, erreur: "Email du destinataire invalide." };
  const copies = [...new Set(p.copies.map((c) => c.trim()).filter(Boolean))].filter((c) => c.toLowerCase() !== email.toLowerCase());
  const mauvaise = copies.find((c) => !valide(c));
  if (mauvaise) return { ok: false, erreur: `Email en copie invalide : ${mauvaise}` };
  if (!p.message.trim()) return { ok: false, erreur: "Le texte du mail est vide." };

  const g = await groupeDuCreneau(p.creneauId);
  if (!g) return { ok: false, erreur: "Créneau introuvable ou sans site." };

  if (g.parGroupe.length > 0) {
    const choisis = g.parGroupe.filter((x) => (p.groupes ?? []).includes(x.nom));
    if (choisis.length === 0) return { ok: false, erreur: "Coche au moins un groupe à proposer au client." };
    const idsChoisis = choisis.flatMap((x) => x.ids);
    const { data: remplaceesGroupe } = await g.supabase
      .from("demandes_validation_client")
      .update({ statut: "remplacee", motif_remplacement: "nouvelle_demande", traite_le: new Date().toISOString() })
      .overlaps("creneau_ids", idsChoisis)
      .neq("statut", "remplacee")
      .select("id");
    for (const r of remplaceesGroupe ?? []) await ajouterHistorique(g.supabase, r.id, { evenement: "remplacee", par: profile.name });
    await g.supabase
      .from("demandes_validation_client")
      .update({ motif_remplacement: "nouvelle_demande" })
      .overlaps("creneau_ids", idsChoisis)
      .in("motif_remplacement", ["modification", "replanification"]);
    const envoiId = crypto.randomUUID();
    const maintenant = new Date().toISOString();
    const { data: crees, error: errGroupes } = await g.supabase
      .from("demandes_validation_client")
      .insert(
        choisis.map((x) => ({
          cle_intervention: g.cle,
          envoi_id: envoiId,
          groupe: x.nom,
          site_id: g.creneau.site_id,
          creneau_ids: x.ids,
          client_nom: g.infos.client_nom,
          site: g.infos.site,
          objet: g.infos.objet,
          jours: x.jours,
          destinataire_email: email,
          destinataire_nom: p.destinataireNom.trim(),
          copies,
          message: p.message.trim(),
          created_by: profile.id,
          historique: [
            { le: maintenant, evenement: "envoi", par: profile.name, detail: email },
            ...(copies.length ? [{ le: maintenant, evenement: "copie", par: profile.name, detail: copies.join(", ") }] : []),
          ],
        })),
      )
      .select("id, token");
    if (errGroupes || !crees?.length) return { ok: false, erreur: errGroupes?.message ?? "Impossible d'enregistrer la demande." };
    const joursEnvoi = [...new Map(choisis.flatMap((x) => x.jours).map((j) => [j.date, j])).values()].sort((a, b) => a.date.localeCompare(b.date));
    const infosEnvoi: InfosDemande = { ...g.infos, jours: joursEnvoi, groupes: choisis.map((x) => ({ nom: x.nom, jours: x.jours })) };
    try {
      await envoyerDemande({ destinataire: email, message: p.message.trim(), lien: lienValidation(crees[0].token, await urlBase()), infos: infosEnvoi });
      await envoyerCopieInformation({ copies, destinataireNom: p.destinataireNom.trim(), infos: infosEnvoi });
    } catch (e) {
      await g.supabase.from("demandes_validation_client").delete().in("id", crees.map((c) => c.id));
      return { ok: false, erreur: e instanceof Error ? e.message : "Échec de l'envoi du mail." };
    }
    revalidatePath("/planning");
    return { ok: true };
  }

  const { data: remplacees } = await g.supabase
    .from("demandes_validation_client")
    .update({ statut: "remplacee", motif_remplacement: "nouvelle_demande", traite_le: new Date().toISOString() })
    .eq("cle_intervention", g.cle)
    .neq("statut", "remplacee")
    .select("id");
  for (const r of remplacees ?? []) await ajouterHistorique(g.supabase, r.id, { evenement: "remplacee", par: profile.name });
  await g.supabase
    .from("demandes_validation_client")
    .update({ motif_remplacement: "nouvelle_demande" })
    .eq("cle_intervention", g.cle)
    .in("motif_remplacement", ["modification", "replanification"]);

  const { data: demande, error } = await g.supabase
    .from("demandes_validation_client")
    .insert({
      cle_intervention: g.cle,
      site_id: g.creneau.site_id,
      creneau_ids: g.ids,
      client_nom: g.infos.client_nom,
      site: g.infos.site,
      objet: g.infos.objet,
      jours: g.infos.jours,
      destinataire_email: email,
      destinataire_nom: p.destinataireNom.trim(),
      copies,
      message: p.message.trim(),
      created_by: profile.id,
      historique: [
        { le: new Date().toISOString(), evenement: "envoi", par: profile.name, detail: email },
        ...(copies.length ? [{ le: new Date().toISOString(), evenement: "copie", par: profile.name, detail: copies.join(", ") }] : []),
      ],
    })
    .select("id, token")
    .single();
  if (error || !demande) return { ok: false, erreur: error?.message ?? "Impossible d'enregistrer la demande." };

  try {
    await envoyerDemande({ destinataire: email, message: p.message.trim(), lien: lienValidation(demande.token, await urlBase()), infos: g.infos });
    await envoyerCopieInformation({ copies, destinataireNom: p.destinataireNom.trim(), infos: g.infos });
  } catch (e) {
    await g.supabase.from("demandes_validation_client").delete().eq("id", demande.id);
    return { ok: false, erreur: e instanceof Error ? e.message : "Échec de l'envoi du mail." };
  }
  revalidatePath("/planning");
  return { ok: true };
}

export type ConflitDate = { date: string; technicien: string; motif: string };

/// Le bureau accepte la date proposée par le client : contrôle que les
/// techniciens sont libres (aucun autre client, aucune absence), puis déplace
/// les créneaux de l'intervention et confirme au client.
export async function accepterDateClient(demandeId: string, heures: string[] = []): Promise<{ ok: true } | { ok: false; erreur: string; conflits?: ConflitDate[] }> {
  const profile = await requireAdmin();
  const supabase = await createClient();
  const { data: d } = await supabase.from("demandes_validation_client").select("*").eq("id", demandeId).single();
  if (!d || d.statut !== "autre_date" || !d.date_proposee) return { ok: false, erreur: "Cette demande n'a pas de date proposée à traiter." };

  const { data: creneaux } = await supabase
    .from("creneaux_planning")
    .select("id, date, heure_debut, creneau_techniciens(technicien_id, profiles(name))")
    .in("id", d.creneau_ids)
    .eq("annule", false)
    .order("date");
  if (!creneaux || creneaux.length === 0) return { ok: false, erreur: "Les créneaux de cette intervention n'existent plus." };

  const { data: feries } = await supabase.from("jours_feries").select("date");
  const anciennes = [...new Set(creneaux.map((c) => c.date))].sort();
  const proposees = ((d.dates_proposees as { date: string }[] | null) ?? []).map((x) => x.date);
  const nouvelles =
    proposees.length === anciennes.length ? proposees : joursOuvresAPartirDe(d.date_proposee, anciennes.length, (feries ?? []).map((f) => f.date));
  if (nouvelles.length < anciennes.length) return { ok: false, erreur: "Impossible de trouver des jours ouvrés à partir de cette date." };
  const correspondance = new Map(anciennes.map((a, i) => [a, nouvelles[i]]));

  const conflits: ConflitDate[] = [];
  for (const c of creneaux) {
    const cible = correspondance.get(c.date)!;
    const techs = (c.creneau_techniciens ?? []) as { technicien_id: string; profiles: { name: string } | { name: string }[] | null }[];
    if (techs.length === 0) continue;
    const { data: occupes } = await supabase
      .from("creneau_techniciens")
      .select("technicien_id, creneaux_planning!inner(id, date, annule, client_nom, site, site_id, poste_hors_client_id)")
      .in("technicien_id", techs.map((t) => t.technicien_id))
      .eq("creneaux_planning.date", cible)
      .eq("creneaux_planning.annule", false);
    for (const o of (occupes ?? []) as unknown as {
      technicien_id: string;
      creneaux_planning: { id: string; client_nom: string; site: string; site_id: string | null; poste_hors_client_id: string | null };
    }[]) {
      if (d.creneau_ids.includes(o.creneaux_planning.id)) continue;
      const t = techs.find((x) => x.technicien_id === o.technicien_id);
      const nom = (Array.isArray(t?.profiles) ? t?.profiles[0]?.name : t?.profiles?.name) ?? "Un technicien";
      const motif = o.creneaux_planning.site_id
        ? `déjà chez ${o.creneaux_planning.client_nom} — ${o.creneaux_planning.site}`
        : `${o.creneaux_planning.client_nom} (${o.creneaux_planning.site})`;
      if (!conflits.some((x) => x.date === cible && x.technicien === nom)) conflits.push({ date: cible, technicien: nom, motif });
    }
  }
  if (conflits.length > 0) return { ok: false, erreur: "Les techniciens ne sont pas libres à cette date.", conflits };

  const heureDuJour = (i: number) => {
    const h = (heures[i] ?? "").trim();
    return /^\d{2}:\d{2}$/.test(h) ? h : null;
  };
  for (const c of creneaux) {
    const i = anciennes.indexOf(c.date);
    const heure = heureDuJour(i);
    const { error } = await supabase
      .from("creneaux_planning")
      .update({ date: correspondance.get(c.date)!, ...(heure ? { heure_debut: heure } : {}) })
      .eq("id", c.id);
    if (error) return { ok: false, erreur: error.message };
  }
  const jours: JourDemande[] = nouvelles.map((date, i) => ({
    date,
    heure: heureDuJour(i) ?? creneaux.find((c) => c.date === anciennes[i])?.heure_debut ?? null,
  }));
  await supabase
    .from("demandes_validation_client")
    .update({ statut: "valide", traite_le: new Date().toISOString(), jours })
    .eq("id", demandeId);
  await ajouterHistorique(supabase, demandeId, {
    evenement: "accepte_bureau",
    par: profile.name,
    detail: nouvelles.map((x) => x.split("-").reverse().join("/")).join(", "),
  });
  try {
    await envoyerConfirmationNouvelleDate({
      destinataire: d.destinataire_email,
      nom: d.destinataire_nom,
      infos: {
        client_nom: d.client_nom,
        site: d.site,
        objet: d.objet,
        jours,
        demandeClient: await demandeClientDesCreneaux(supabase, (d.creneau_ids as string[]) ?? []),
        ...(d.groupe ? { groupes: [{ nom: d.groupe, jours }] } : {}),
      },
    });
  } catch (e) {
    // Les créneaux sont déplacés ; seul le mail de confirmation a échoué.
    await signalerIncident({
      source: "mail",
      titre: `Confirmation de la nouvelle date non envoyée — ${[d.client_nom, d.site].filter(Boolean).join(" — ")}`,
      detail: `${d.destinataire_email}
${messageErreur(e)}`,
      lien: "/planning/point-rdv-client",
    });
  }
  revalidatePath("/planning");
  revalidatePath("/planning/mon-planning");
  return { ok: true };
}

/// Le bureau ne retient pas la date du client : la demande est close, le
/// bureau déplace lui-même les créneaux puis renvoie une demande.
export async function replanifierDemande(demandeId: string): Promise<ActionResult> {
  const profile = await requireAdmin();
  const supabase = await createClient();
  const { error } = await supabase
    .from("demandes_validation_client")
    .update({ statut: "remplacee", motif_remplacement: "replanification", traite_le: new Date().toISOString() })
    .eq("id", demandeId);
  if (error) return { ok: false, erreur: error.message };
  await ajouterHistorique(supabase, demandeId, { evenement: "replanifie", par: profile.name });
  revalidatePath("/planning");
  return { ok: true };
}

export async function validationRecueHorsLien(demandeId: string): Promise<ActionResult> {
  const profile = await requireAdmin();
  const supabase = await createClient();
  const { data: d } = await supabase.from("demandes_validation_client").select("statut").eq("id", demandeId).single();
  if (!d || d.statut !== "attente") return { ok: false, erreur: "Cette demande n'attend plus de réponse du client." };
  const maintenant = new Date().toISOString();
  const { error } = await supabase
    .from("demandes_validation_client")
    .update({ statut: "valide", reponse_le: maintenant, traite_le: maintenant })
    .eq("id", demandeId)
    .eq("statut", "attente");
  if (error) return { ok: false, erreur: error.message };
  await ajouterHistorique(supabase, demandeId, { evenement: "valide_hors_lien", par: profile.name, le: maintenant });
  revalidatePath("/planning");
  revalidatePath("/planning/point-rdv-client");
  return { ok: true };
}

export async function confirmerHorsLien(demandeId: string): Promise<ActionResult> {
  const profile = await requireAdmin();
  const supabase = await createClient();
  const { data: d } = await supabase
    .from("demandes_validation_client")
    .select("id, statut, motif_remplacement, traite_le, creneau_ids, destinataire_email, destinataire_nom, copies, historique")
    .eq("id", demandeId)
    .single();
  if (!d) return { ok: false, erreur: "Demande introuvable." };
  const maintenant = new Date().toISOString();

  if (d.statut === "attente" || (d.statut === "autre_date" && !d.traite_le)) {
    const { error } = await supabase
      .from("demandes_validation_client")
      .update({ statut: "valide", reponse_le: maintenant, traite_le: maintenant })
      .eq("id", demandeId)
      .eq("statut", d.statut);
    if (error) return { ok: false, erreur: error.message };
    await ajouterHistorique(supabase, demandeId, { evenement: "valide_hors_lien", par: profile.name, le: maintenant });
  } else if (d.statut === "remplacee" && ["modification", "replanification"].includes(d.motif_remplacement)) {
    const ids = (d.creneau_ids as string[]) ?? [];
    const { data: existants } = ids.length ? await supabase.from("creneaux_planning").select("id").in("id", ids).eq("annule", false).order("date") : { data: [] };
    const premier = existants?.[0]?.id;
    if (!premier) return { ok: false, erreur: "Les créneaux de cette intervention n'existent plus au planning." };
    const g = await groupeDuCreneau(premier);
    if (!g) return { ok: false, erreur: "Créneau introuvable ou sans site." };
    await supabase.from("demandes_validation_client").update({ motif_remplacement: "nouvelle_demande" }).eq("cle_intervention", g.cle).in("motif_remplacement", ["modification", "replanification"]);
    await supabase.from("demandes_validation_client").update({ motif_remplacement: "nouvelle_demande" }).eq("id", demandeId);
    const { error } = await supabase.from("demandes_validation_client").insert({
      cle_intervention: g.cle,
      site_id: g.creneau.site_id,
      creneau_ids: g.ids,
      client_nom: g.infos.client_nom,
      site: g.infos.site,
      objet: g.infos.objet,
      jours: g.infos.jours,
      destinataire_email: d.destinataire_email,
      destinataire_nom: d.destinataire_nom,
      copies: d.copies,
      statut: "valide",
      reponse_le: maintenant,
      traite_le: maintenant,
      created_by: profile.id,
      historique: [...((d.historique as unknown[]) ?? []), { le: maintenant, evenement: "valide_hors_lien", par: profile.name }],
    });
    if (error) return { ok: false, erreur: error.message };
  } else {
    return { ok: false, erreur: "Cette demande est déjà traitée." };
  }
  revalidatePath("/planning");
  revalidatePath("/planning/point-rdv-client");
  return { ok: true };
}

export async function confirmerSansDemande(creneauId: string): Promise<ActionResult> {
  const profile = await requireAdmin();
  const g = await groupeDuCreneau(creneauId);
  if (!g) return { ok: false, erreur: "Créneau introuvable ou sans site." };
  const { data: actives } = await g.supabase.from("demandes_validation_client").select("id").eq("cle_intervention", g.cle).neq("statut", "remplacee");
  if (actives?.length) return { ok: false, erreur: "Une demande existe déjà pour cette intervention." };
  const maintenant = new Date().toISOString();
  const { error } = await g.supabase.from("demandes_validation_client").insert({
    cle_intervention: g.cle,
    site_id: g.creneau.site_id,
    creneau_ids: g.ids,
    client_nom: g.infos.client_nom,
    site: g.infos.site,
    objet: g.infos.objet,
    jours: g.infos.jours,
    destinataire_email: "",
    statut: "valide",
    reponse_le: maintenant,
    traite_le: maintenant,
    created_by: profile.id,
    historique: [{ le: maintenant, evenement: "valide_hors_lien", par: profile.name }],
  });
  if (error) return { ok: false, erreur: error.message };
  revalidatePath("/planning");
  revalidatePath("/planning/point-rdv-client");
  return { ok: true };
}

/// Relance envoyée à la main par le bureau. Elle compte comme une relance :
/// le calendrier des relances automatiques repart de sa date.
export async function relancerMaintenant(demandeId: string): Promise<ActionResult> {
  const profile = await requireAdmin();
  const supabase = await createClient();
  const { data: d } = await supabase.from("demandes_validation_client").select("*").eq("id", demandeId).single();
  if (!d || d.statut !== "attente") return { ok: false, erreur: "Cette demande n'attend plus de réponse du client." };
  const maintenant = new Date().toISOString();
  const { data: memeEnvoi } = d.envoi_id
    ? await supabase.from("demandes_validation_client").select("*").eq("envoi_id", d.envoi_id).eq("statut", "attente").order("groupe")
    : { data: [d] };
  const lot = memeEnvoi?.length ? memeEnvoi : [d];
  const joursLot = [...new Map(lot.flatMap((x) => (x.jours as JourDemande[]) ?? []).map((j) => [j.date, j])).values()].sort((a, b) => a.date.localeCompare(b.date));
  try {
    await envoyerRelance({
      destinataire: d.destinataire_email,
      nom: d.destinataire_nom,
      lien: lienValidation(d.token, await urlBase()),
      infos: {
        client_nom: d.client_nom,
        site: d.site,
        objet: d.objet,
        jours: joursLot,
        ...(d.envoi_id ? { groupes: lot.map((x) => ({ nom: x.groupe, jours: (x.jours as JourDemande[]) ?? [] })) } : {}),
      },
      numero: d.relance1_le ? 2 : 1,
    });
  } catch (e) {
    return { ok: false, erreur: e instanceof Error ? e.message : "Échec de l'envoi." };
  }
  const maj = !d.relance1_le ? { relance1_le: maintenant } : !d.relance2_le ? { relance2_le: maintenant } : {};
  for (const x of lot) {
    if (Object.keys(maj).length) await supabase.from("demandes_validation_client").update(maj).eq("id", x.id);
    await ajouterHistorique(supabase, x.id, { evenement: "relance_manuelle", par: profile.name, le: maintenant, detail: d.destinataire_email });
  }
  revalidatePath("/planning/point-rdv-client");
  return { ok: true };
}
