"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import type { ActionResult } from "@/lib/action-result";

type TypeLigne = "devis" | "bi";

function table(type: TypeLigne) {
  return type === "devis" ? "devis" : "bons_intervention";
}

function rafraichir() {
  revalidatePath("/facturation");
  revalidatePath("/facturation/factures");
  revalidatePath("/facturation/ca-facturable");
  revalidatePath("/devis");
}

export async function marquerFacture(
  objets: { type: TypeLigne; id: string }[],
  numero: string,
  date: string,
): Promise<ActionResult> {
  await requireAdmin();
  const n = numero.trim();
  if (!n) return { ok: false, erreur: "Saisis le n° de facture." };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return { ok: false, erreur: "Saisis la date de la facture." };
  if (objets.length === 0) return { ok: false, erreur: "Rien à facturer." };
  const supabase = await createClient();
  for (const type of ["devis", "bi"] as const) {
    const ids = objets.filter((o) => o.type === type).map((o) => o.id);
    if (ids.length === 0) continue;
    const { error } = await supabase.from(table(type)).update({ facture_numero: n, facture_le: date }).in("id", ids);
    if (error) return { ok: false, erreur: error.message };
  }
  rafraichir();
  return { ok: true };
}

export async function annulerFacture(type: TypeLigne, id: string): Promise<ActionResult> {
  await requireAdmin();
  const supabase = await createClient();
  const { error } = await supabase.from(table(type)).update({ facture_numero: "", facture_le: null }).eq("id", id);
  if (error) return { ok: false, erreur: error.message };
  rafraichir();
  return { ok: true };
}
