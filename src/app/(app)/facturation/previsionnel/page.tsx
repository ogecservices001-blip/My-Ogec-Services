import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { chargerPrevFacturation, lireMode } from "@/lib/facturation/previsionnel-contrats";
import { aujourdhuiReunion } from "@/lib/planning/visites-excel";
import { VuePrevFacturation } from "./vue";

export const dynamic = "force-dynamic";

export default async function PrevFacturationPage({ searchParams }: { searchParams: Promise<{ annee?: string; mode?: string }> }) {
  await requireAdmin();
  const { annee: brut, mode: brutMode } = await searchParams;
  const { annee: courante, mois } = aujourdhuiReunion();
  const n = Number(brut);
  const annee = Number.isInteger(n) && n >= 2020 && n <= 2100 ? n : mois === 12 ? courante + 1 : courante;
  const p = await chargerPrevFacturation(await createClient(), annee, lireMode(brutMode));
  return <VuePrevFacturation p={p} />;
}
