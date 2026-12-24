"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import type { ActionResult } from "@/lib/action-result";
import { dansLeRegistre } from "@/lib/facturation/registre";
import { factureDepuisObjets, insererFacture } from "@/lib/facturation/registre-serveur";
import { supprimerFactureRegistre } from "./encaissements/actions";

type TypeLigne = "devis" | "bi";

function table(type: TypeLigne) {
  return type === "devis" ? "devis" : "bons_intervention";
}

function rafraichir() {
  revalidatePath("/facturation");
  revalidatePath("/facturation/factures");
  revalidatePath("/facturation/ca-facturable");
  revalidatePath("/facturation/encaissements");
  revalidatePath("/devis");
}

export async function marquerFacture(
  objets: { type: TypeLigne; id: string }[],
  numero: string,
  date: string,
  avecRetenue = false,
): Promise<ActionResult & { numero?: string }> {
  const profile = await requireAdmin();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return { ok: false, erreur: "Saisis la date de la facture." };
  if (objets.length === 0) return { ok: false, erreur: "Rien à facturer." };
  const supabase = await createClient();

  let n = numero.trim();
  if (dansLeRegistre(date)) {
    const preparee = await factureDepuisObjets(supabase, objets, date, avecRetenue, profile.name);
    if (!preparee.ok) return preparee;
    const creee = await insererFacture(supabase, preparee.facture);
    if (!creee.ok) return creee;
    n = creee.facture.numero;
  } else if (!n) {
    return { ok: false, erreur: "Saisis le n° de facture." };
  }

  for (const type of ["devis", "bi"] as const) {
    const ids = objets.filter((o) => o.type === type).map((o) => o.id);
    if (ids.length === 0) continue;
    const { error } = await supabase.from(table(type)).update({ facture_numero: n, facture_le: date }).in("id", ids);
    if (error) return { ok: false, erreur: error.message };
  }
  rafraichir();
  return { ok: true, numero: n };
}

export async function annulerFacture(type: TypeLigne, id: string): Promise<ActionResult> {
  await requireAdmin();
  const supabase = await createClient();
  const { data: ligne } = await supabase.from(table(type)).select("facture_numero").eq("id", id).maybeSingle();
  const numero = String(ligne?.facture_numero ?? "").trim();
  if (numero) {
    const { data: facture } = await supabase.from("factures").select("id").eq("numero", numero).maybeSingle();
    if (facture) {
      const r = await supprimerFactureRegistre(facture.id);
      rafraichir();
      return r;
    }
  }
  const { error } = await supabase.from(table(type)).update({ facture_numero: "", facture_le: null }).eq("id", id);
  if (error) return { ok: false, erreur: error.message };
  rafraichir();
  return { ok: true };
}
