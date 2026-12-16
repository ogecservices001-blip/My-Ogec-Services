"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import type { ActionResult } from "@/lib/action-result";
import { joursOuvres } from "@/lib/rh/absences-techniciens";
import { horaireAttendu, type ParametresRh } from "@/lib/rh/pointage";

export type DeclarationAbsence = {
  technicienIds: string[];
  motifId: string;
  debut: string;
  fin: string;
  demiJournee: boolean;
  observation: string;
};

export type ConflitDeclaration = { creneauId: string; date: string; libelle: string; techniciens: string[]; type: "creneau" | "depannage" | "absence" };

export type ApercuDeclaration = { ok: true; jours: string[]; conflits: ConflitDeclaration[] } | { ok: false; erreur: string };

function verifier(d: DeclarationAbsence): string | null {
  if (d.technicienIds.length === 0) return "Choisis au moins un technicien.";
  if (!d.motifId) return "Choisis le motif de l'absence.";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d.debut)) return "Indique la date de début.";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d.fin)) return "Indique la date de fin.";
  if (d.fin < d.debut) return "La date de fin est avant la date de début.";
  return null;
}

async function contexte(d: DeclarationAbsence) {
  const supabase = await createClient();
  const [{ data: feries }, { data: motif }, { data: motifs }, { data: profils }] = await Promise.all([
    supabase.from("jours_feries").select("date").gte("date", d.debut).lte("date", d.fin),
    supabase.from("rh_motifs_absence").select("motif, poste_hors_client_id").eq("id", d.motifId).single(),
    supabase.from("rh_motifs_absence").select("poste_hors_client_id"),
    supabase.from("profiles").select("id, name").in("id", d.technicienIds),
  ]);
  const jours = joursOuvres(d.debut, d.fin, new Set((feries ?? []).map((f) => f.date)));
  const postesAbsence = (motifs ?? []).map((m) => m.poste_hors_client_id).filter((x): x is string => Boolean(x));
  const nomProfil = new Map((profils ?? []).map((p) => [p.id, p.name]));
  return { supabase, jours, motif, postesAbsence, nomProfil };
}

async function chercherConflits(d: DeclarationAbsence): Promise<{ jours: string[]; conflits: ConflitDeclaration[] }> {
  const { supabase, jours, postesAbsence, nomProfil } = await contexte(d);
  if (jours.length === 0) return { jours, conflits: [] };
  const [{ data: creneaux }, { data: depannages }] = await Promise.all([
    supabase
      .from("creneaux_planning")
      .select("id, date, client_nom, site, poste_hors_client_id, creneau_techniciens!inner(technicien_id)")
      .in("date", jours)
      .eq("annule", false)
      .in("creneau_techniciens.technicien_id", d.technicienIds)
      .order("date"),
    supabase
      .from("demandes_depannage")
      .select("id, numero, date_intervention_prevue, intervenant_id, client_nom, client_site")
      .in("intervenant_id", d.technicienIds)
      .is("sans_suite_le", null)
      .is("bon_intervention_id", null)
      .gte("date_intervention_prevue", d.debut)
      .lte("date_intervention_prevue", d.fin),
  ]);
  const conflits: ConflitDeclaration[] = [];
  for (const c of creneaux ?? []) {
    const estAbsence = c.poste_hors_client_id ? postesAbsence.includes(c.poste_hors_client_id) : false;
    conflits.push({
      creneauId: c.id,
      date: c.date,
      libelle: [c.client_nom, c.site].filter(Boolean).join(" — "),
      techniciens: (c.creneau_techniciens ?? []).map((t) => nomProfil.get(t.technicien_id) ?? "").filter(Boolean),
      type: estAbsence ? "absence" : "creneau",
    });
  }
  for (const dp of depannages ?? []) {
    const date = (dp.date_intervention_prevue ?? "").slice(0, 10);
    if (!jours.includes(date)) continue;
    conflits.push({
      creneauId: dp.id,
      date,
      libelle: `Dépannage ${dp.numero} — ${[dp.client_nom, dp.client_site].filter(Boolean).join(" — ")}`,
      techniciens: [nomProfil.get(dp.intervenant_id ?? "") ?? ""].filter(Boolean),
      type: "depannage",
    });
  }
  conflits.sort((a, b) => a.date.localeCompare(b.date));
  return { jours, conflits };
}

export async function apercuDeclaration(d: DeclarationAbsence): Promise<ApercuDeclaration> {
  await requireAdmin();
  const erreur = verifier(d);
  if (erreur) return { ok: false, erreur };
  const r = await chercherConflits(d);
  if (r.jours.length === 0) return { ok: false, erreur: "Aucun jour ouvré sur cette période (week-ends et jours fériés exclus)." };
  return { ok: true, ...r };
}

export async function declarerAbsence(d: DeclarationAbsence, retirerDesCreneaux: boolean): Promise<ActionResult & { nb?: number }> {
  const profil = await requireAdmin();
  const erreur = verifier(d);
  if (erreur) return { ok: false, erreur };
  const { supabase, motif } = await contexte(d);
  if (!motif?.poste_hors_client_id) return { ok: false, erreur: "Ce motif n'est relié à aucun poste du planning (voir Motifs d'absence)." };
  const { data: poste } = await supabase.from("postes_hors_client").select("client, site").eq("id", motif.poste_hors_client_id).single();
  const { data: param } = await supabase.from("rh_parametres").select("*").eq("id", 1).single();
  if (!param) return { ok: false, erreur: "Paramètres de paie introuvables." };
  const { jours, conflits } = await chercherConflits(d);
  if (jours.length === 0) return { ok: false, erreur: "Aucun jour ouvré sur cette période." };

  const dejaAbsent = new Set<string>();
  for (const c of conflits.filter((x) => x.type === "absence")) {
    const { data: liens } = await supabase.from("creneau_techniciens").select("technicien_id").eq("creneau_id", c.creneauId);
    for (const l of liens ?? []) dejaAbsent.add(`${c.date}|${l.technicien_id}`);
  }

  if (retirerDesCreneaux) {
    const ids = conflits.filter((x) => x.type === "creneau").map((x) => x.creneauId);
    if (ids.length > 0) {
      const { error } = await supabase.from("creneau_techniciens").delete().in("creneau_id", ids).in("technicien_id", d.technicienIds);
      if (error) return { ok: false, erreur: `Retrait des créneaux impossible : ${error.message}` };
    }
  }

  const observations = [motif.motif, d.observation.trim()].filter(Boolean).join(" — ");
  let nb = 0;
  for (const jour of jours) {
    const techs = d.technicienIds.filter((t) => !dejaAbsent.has(`${jour}|${t}`));
    if (techs.length === 0) continue;
    const heures = horaireAttendu(param as unknown as ParametresRh, jour) / (d.demiJournee ? 2 : 1);
    for (const t of techs) {
      const { data: cree, error } = await supabase
        .from("creneaux_planning")
        .insert({
          date: jour,
          poste_hors_client_id: motif.poste_hors_client_id,
          client_nom: poste?.client ?? "Absence",
          site: poste?.site ?? "",
          heures_prevues: heures,
          observations,
          created_by: profil.id,
        })
        .select("id")
        .single();
      if (error || !cree) return { ok: false, erreur: `Création impossible le ${jour} : ${error?.message ?? "inconnue"}` };
      const { error: e2 } = await supabase.from("creneau_techniciens").insert({ creneau_id: cree.id, technicien_id: t });
      if (e2) return { ok: false, erreur: `Affectation impossible le ${jour} : ${e2.message}` };
      nb += 1;
    }
  }
  revalidatePath("/rh/absences");
  revalidatePath("/planning");
  revalidatePath("/planning/mon-planning");
  return { ok: true, nb };
}

export async function supprimerPeriodeAbsence(technicienId: string, creneauIds: string[]): Promise<ActionResult> {
  await requireAdmin();
  if (creneauIds.length === 0) return { ok: true };
  const supabase = await createClient();
  const { data: motifs } = await supabase.from("rh_motifs_absence").select("poste_hors_client_id");
  const postes = (motifs ?? []).map((m) => m.poste_hors_client_id).filter((x): x is string => Boolean(x));
  const { data: creneaux } = await supabase.from("creneaux_planning").select("id, poste_hors_client_id").in("id", creneauIds);
  const ids = (creneaux ?? []).filter((c) => c.poste_hors_client_id && postes.includes(c.poste_hors_client_id)).map((c) => c.id);
  if (ids.length === 0) return { ok: false, erreur: "Absence introuvable." };
  const { error } = await supabase.from("creneau_techniciens").delete().in("creneau_id", ids).eq("technicien_id", technicienId);
  if (error) return { ok: false, erreur: error.message };
  const { data: restants } = await supabase.from("creneau_techniciens").select("creneau_id").in("creneau_id", ids);
  const occupes = new Set((restants ?? []).map((r) => r.creneau_id));
  const vides = ids.filter((id) => !occupes.has(id));
  if (vides.length > 0) {
    const { error: e2 } = await supabase.from("creneaux_planning").delete().in("id", vides);
    if (e2) return { ok: false, erreur: e2.message };
  }
  revalidatePath("/rh/absences");
  revalidatePath("/planning");
  revalidatePath("/planning/mon-planning");
  return { ok: true };
}
