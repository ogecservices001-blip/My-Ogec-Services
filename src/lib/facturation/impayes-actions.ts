"use server";

import { getCurrentProfile } from "@/lib/profile";
import { createClient } from "@/lib/supabase/server";
import { chargerFacturesSites } from "@/lib/facturation/factures-sites";
import { LIBELLES_NIVEAU } from "@/lib/facturation/relances";
import { aujourdhuiReunion } from "@/lib/devis/suivi-commercial";

export type ImpayesClient = { client: string; nb: number; total: number; retardMax: number; relance: string };

export async function impayesDuClient(siteId: string): Promise<ImpayesClient | null> {
  if (!siteId) return null;
  const profile = await getCurrentProfile();
  if (profile?.role !== "admin") return null;
  const supabase = await createClient();
  const { data: site } = await supabase.from("sites").select("nom").eq("id", siteId).maybeSingle();
  const client = String(site?.nom ?? "").trim();
  const { data: sites } = client ? await supabase.from("sites").select("id").eq("nom", client) : { data: [{ id: siteId }] };
  const ids = [...new Set([siteId, ...(sites ?? []).map((s) => s.id as string)])];
  const enRetard = (await chargerFacturesSites(supabase, ids, aujourdhuiReunion())).filter((f) => f.type === "facture" && f.reste > 0.005 && f.retard > 0);
  if (enRetard.length === 0) return null;
  const derniere = enRetard
    .filter((f) => f.relance.derniere)
    .sort((a, b) => b.relance.derniere.localeCompare(a.relance.derniere) || b.relance.niveau - a.relance.niveau)[0];
  return {
    client,
    nb: enRetard.length,
    total: enRetard.reduce((t, f) => t + f.reste, 0),
    retardMax: Math.max(...enRetard.map((f) => f.retard)),
    relance: derniere ? `${LIBELLES_NIVEAU[derniere.relance.niveau] ?? "Relance"} le ${derniere.relance.derniere.split("-").reverse().join("/")}` : "aucune relance",
  };
}
