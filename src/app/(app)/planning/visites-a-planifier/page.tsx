import { aujourdhuiReunion } from "@/lib/planning/visites-excel";
import { requireAdminOuAccueil } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { chargerVisitesAPlanifier } from "@/lib/planning/visites-a-planifier";
import { TableauVisites } from "./tableau";
import { chargerCapacite } from "@/lib/planning/capacite";

export const dynamic = "force-dynamic";

export default async function VisitesAPlanifierPage({ searchParams }: { searchParams: Promise<{ annee?: string }> }) {
  await requireAdminOuAccueil();
  const { jour, annee: anneeCourante, mois: moisCourant } = aujourdhuiReunion();
  const { annee: brut } = await searchParams;
  const demandee = Number(brut);
  const annee = Number.isInteger(demandee) && demandee >= 2020 && demandee <= 2100 ? demandee : moisCourant === 12 ? anneeCourante + 1 : anneeCourante;
  const supabase = await createClient();
  const [lignes, capacite] = await Promise.all([chargerVisitesAPlanifier(supabase, annee, moisCourant, anneeCourante, true), chargerCapacite(supabase, annee)]);
  return <TableauVisites lignes={lignes} annee={annee} aujourdhui={jour} capacite={capacite} />;
}
