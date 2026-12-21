"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireAdmin } from "@/lib/auth";
import type { ActionResult } from "@/lib/action-result";
import { detailFacturable, montantPartiel } from "@/lib/devis/facturation-partielle";

export async function enregistrerFacturationPartielle(
  devisId: string,
  valeurs: { active: boolean; nonFacturees: string[]; motif: string },
): Promise<ActionResult> {
  await requireAdmin();
  const supabase = await createClient();
  if (!valeurs.active) {
    const { error } = await supabase
      .from("devis")
      .update({ facturation_partielle: false, lignes_non_facturees: [], motif_facturation_partielle: "", montant_facture: null })
      .eq("id", devisId);
    if (error) return { ok: false, erreur: error.message };
  } else {
    const motif = valeurs.motif.trim();
    if (!motif) return { ok: false, erreur: "Indique le motif de la facturation partielle." };
    const { data: devis, error: erreurLecture } = await supabase.from("devis").select("*").eq("id", devisId).single();
    if (erreurLecture || !devis) return { ok: false, erreur: erreurLecture?.message ?? "Devis introuvable." };
    const detail = detailFacturable(devis);
    const cles = new Set(detail.paves.flatMap((p) => p.lignes.map((l) => l.cle)));
    const nonFacturees = [...new Set(valeurs.nonFacturees)].filter((c) => cles.has(c));
    if (nonFacturees.length === 0) return { ok: false, erreur: "Décoche au moins un article non facturé." };
    if (nonFacturees.length === cles.size) return { ok: false, erreur: "Au moins un article doit rester facturé." };
    const { error } = await supabase
      .from("devis")
      .update({
        facturation_partielle: true,
        lignes_non_facturees: nonFacturees,
        motif_facturation_partielle: motif,
        montant_facture: montantPartiel(detail, nonFacturees),
      })
      .eq("id", devisId);
    if (error) return { ok: false, erreur: error.message };
  }
  revalidatePath(`/devis/${devisId}/statut`);
  revalidatePath("/facturation");
  return { ok: true };
}
