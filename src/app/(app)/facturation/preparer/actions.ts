"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import type { ActionResult } from "@/lib/action-result";
import type { Json } from "@/lib/database.types";
import { cleObjets, factureValide, lireObjets, type FacturePreparee } from "@/lib/facturation/facture-preparee";

export async function enregistrerFacturePreparee(objetsTexte: string, facture: FacturePreparee): Promise<ActionResult> {
  const profile = await requireAdmin();
  const objets = lireObjets(objetsTexte);
  if (!objets) return { ok: false, erreur: "Facture introuvable." };
  if (!factureValide(facture)) return { ok: false, erreur: "Facture illisible." };
  const supabase = await createClient();
  const { error } = await supabase.from("factures_preparees").upsert(
    {
      cle: cleObjets(objets),
      objets: objets as unknown as Json,
      contenu: facture as unknown as Json,
      modifie_par: profile.name,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "cle" },
  );
  if (error) return { ok: false, erreur: error.message };
  revalidatePath("/facturation/preparer");
  return { ok: true };
}

export async function repartirDesDonnees(objetsTexte: string): Promise<ActionResult> {
  await requireAdmin();
  const objets = lireObjets(objetsTexte);
  if (!objets) return { ok: false, erreur: "Facture introuvable." };
  const supabase = await createClient();
  const { error } = await supabase.from("factures_preparees").delete().eq("cle", cleObjets(objets));
  if (error) return { ok: false, erreur: error.message };
  revalidatePath("/facturation/preparer");
  return { ok: true };
}
