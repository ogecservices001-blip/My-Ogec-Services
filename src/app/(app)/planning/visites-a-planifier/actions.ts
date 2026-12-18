"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import type { ActionResult } from "@/lib/action-result";
import { analyserClasseurVisites, aujourdhuiReunion, type ApercuPeriodes, type PeriodeImport } from "@/lib/planning/visites-excel";
import { chargerVisitesAPlanifier } from "@/lib/planning/visites-a-planifier";
import { chargerCapacite } from "@/lib/planning/capacite";
import { proposerLissage, type PropositionLissage } from "@/lib/planning/lissage";
import { semaineIso } from "@/lib/planning/previsionnel";

export async function enregistrerPeriodeVisite(
  siteId: string,
  annee: number,
  numero: number,
  total: number,
  moisDebut: number,
  moisFin: number,
  semaine: number | null = null,
): Promise<ActionResult> {
  await requireAdmin();
  if (semaine !== null && (!Number.isInteger(semaine) || semaine < 1 || semaine > 53)) return { ok: false, erreur: "Semaine invalide (1 à 53)." };
  if (!Number.isInteger(total) || total < 1 || total > 12 || numero < 1 || numero > total) return { ok: false, erreur: "Visite invalide." };
  if (![moisDebut, moisFin].every((m) => Number.isInteger(m) && m >= 1 && m <= 12)) return { ok: false, erreur: "Mois invalide." };
  if (moisFin < moisDebut) return { ok: false, erreur: "Le mois de fin est avant le mois de début." };
  const supabase = await createClient();
  const { error } = await supabase.from("periodes_visites").upsert(
    { site_id: siteId, annee, visite_numero: numero, visite_total: total, mois_debut: moisDebut, mois_fin: moisFin, semaine, origine: "manuel", updated_at: new Date().toISOString() },
    { onConflict: "site_id,annee,visite_total,visite_numero" },
  );
  if (error) return { ok: false, erreur: error.message };
  revalidatePath("/planning/visites-a-planifier");
  return { ok: true };
}

export async function previsualiserImportPeriodes(annee: number, formData: FormData): Promise<{ ok: true; apercu: ApercuPeriodes } | { ok: false; erreur: string }> {
  await requireAdmin();
  const fichier = formData.get("fichier");
  if (!(fichier instanceof File) || fichier.size === 0) return { ok: false, erreur: "Aucun fichier sélectionné." };
  const r = await analyserClasseurVisites(await createClient(), await fichier.arrayBuffer(), annee);
  return "erreur" in r ? { ok: false, erreur: r.erreur } : { ok: true, apercu: r };
}

export async function appliquerImportPeriodes(annee: number, periodes: PeriodeImport[]): Promise<ActionResult> {
  await requireAdmin();
  const mois = (m: number) => Number.isInteger(m) && m >= 1 && m <= 12;
  if (!Number.isInteger(annee) || periodes.length === 0) return { ok: false, erreur: "Rien à enregistrer." };
  if (periodes.some((p) => p.semaine !== undefined && p.semaine !== null && (!Number.isInteger(p.semaine) || p.semaine < 1 || p.semaine > 53)))
    return { ok: false, erreur: "Semaine invalide : rien n'a été enregistré." };
  if (periodes.some((p) => !mois(p.moisDebut) || !mois(p.moisFin) || p.moisFin < p.moisDebut || !mois(p.total) || !mois(p.numero) || p.numero > p.total))
    return { ok: false, erreur: "Période invalide : rien n'a été enregistré." };
  const supabase = await createClient();
  const { error } = await supabase.from("periodes_visites").upsert(
    periodes.map((p) => ({
      site_id: p.siteId, annee, visite_numero: p.numero, visite_total: p.total, mois_debut: p.moisDebut, mois_fin: p.moisFin,
      ...(p.semaine !== undefined ? { semaine: p.semaine } : {}),
      origine: "manuel", updated_at: new Date().toISOString(),
    })),
    { onConflict: "site_id,annee,visite_total,visite_numero" },
  );
  if (error) return { ok: false, erreur: error.message };
  revalidatePath("/planning/visites-a-planifier");
  return { ok: true };
}

export async function calculerLissage(annee: number): Promise<{ ok: true; proposition: PropositionLissage } | { ok: false; erreur: string }> {
  await requireAdmin();
  if (!Number.isInteger(annee)) return { ok: false, erreur: "Année invalide." };
  const { jour, annee: anneeCourante, mois: moisCourant } = aujourdhuiReunion();
  const supabase = await createClient();
  const [lignes, capacite] = await Promise.all([chargerVisitesAPlanifier(supabase, annee, moisCourant, anneeCourante, true), chargerCapacite(supabase, annee)]);
  if (capacite.personnes === 0) return { ok: false, erreur: "Aucun assistant technicien : capacité inconnue, lissage impossible." };
  return { ok: true, proposition: proposerLissage(lignes, capacite.nette, annee, moisCourant, anneeCourante, semaineIso(jour)) };
}

export async function appliquerLissage(
  annee: number,
  changements: { siteId: string; numero: number; total: number; mois: number; semaine: number }[],
): Promise<ActionResult> {
  await requireAdmin();
  if (!Number.isInteger(annee) || changements.length === 0) return { ok: false, erreur: "Rien à enregistrer." };
  const valide = (c: (typeof changements)[number]) =>
    Number.isInteger(c.mois) && c.mois >= 1 && c.mois <= 12 && Number.isInteger(c.semaine) && c.semaine >= 1 && c.semaine <= 53 &&
    Number.isInteger(c.total) && c.total >= 1 && c.total <= 12 && Number.isInteger(c.numero) && c.numero >= 1 && c.numero <= c.total;
  if (!changements.every(valide)) return { ok: false, erreur: "Proposition invalide : rien n'a été enregistré." };
  const supabase = await createClient();
  const maintenant = new Date().toISOString();
  const { error } = await supabase.from("periodes_visites").upsert(
    changements.map((c) => ({
      site_id: c.siteId, annee, visite_numero: c.numero, visite_total: c.total, mois_debut: c.mois, mois_fin: c.mois, semaine: c.semaine, origine: "lissage", updated_at: maintenant,
    })),
    { onConflict: "site_id,annee,visite_total,visite_numero" },
  );
  if (error) return { ok: false, erreur: error.message };
  revalidatePath("/planning/visites-a-planifier");
  return { ok: true };
}
