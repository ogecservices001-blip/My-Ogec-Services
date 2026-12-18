"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import type { ActionResult } from "@/lib/action-result";
import { analyserClasseurVisites, type ApercuPeriodes, type PeriodeImport } from "@/lib/planning/visites-excel";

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
