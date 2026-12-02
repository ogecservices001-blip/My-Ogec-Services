"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import type { ActionResult } from "@/lib/action-result";

export async function enregistrerPeriodeVisite(
  siteId: string,
  annee: number,
  numero: number,
  total: number,
  moisDebut: number,
  moisFin: number,
): Promise<ActionResult> {
  await requireAdmin();
  if (!Number.isInteger(total) || total < 1 || total > 12 || numero < 1 || numero > total) return { ok: false, erreur: "Visite invalide." };
  if (![moisDebut, moisFin].every((m) => Number.isInteger(m) && m >= 1 && m <= 12)) return { ok: false, erreur: "Mois invalide." };
  if (moisFin < moisDebut) return { ok: false, erreur: "Le mois de fin est avant le mois de début." };
  const supabase = await createClient();
  const { error } = await supabase.from("periodes_visites").upsert(
    { site_id: siteId, annee, visite_numero: numero, visite_total: total, mois_debut: moisDebut, mois_fin: moisFin, origine: "manuel", updated_at: new Date().toISOString() },
    { onConflict: "site_id,annee,visite_total,visite_numero" },
  );
  if (error) return { ok: false, erreur: error.message };
  revalidatePath("/planning/visites-a-planifier");
  return { ok: true };
}
