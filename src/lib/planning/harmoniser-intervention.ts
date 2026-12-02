import type { SupabaseClient } from "@supabase/supabase-js";
import { colonnesSeries, libelleSeries, memesSeries, partagentUneSerie, serieEnDouble, seriesDe, unionSeries, type Serie } from "./series-visite";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Client = SupabaseClient<any>;

export type SeriesHarmonisees = { ok: true; series: Serie[]; aAligner: string[] } | { ok: false; erreur: string };

/// Les créneaux qui partagent une visite forment une seule intervention (un
/// seul BI) : ils portent tous les mêmes séries. À la création, les séries
/// s'ajoutent à celles déjà posées ; en modification, le choix du bureau
/// s'applique à toute l'intervention. Ne modifie rien : renvoie les séries à
/// enregistrer et les créneaux à aligner.
export async function harmoniserSeries(
  supabase: Client,
  siteId: string,
  annee: number,
  series: Serie[],
  modification?: { creneauId: string; avant: Serie[] },
): Promise<SeriesHarmonisees> {
  if (serieEnDouble(series)) return { ok: false, erreur: "Deux visites de la même série ne vont pas dans le même créneau." };
  if (modification && memesSeries(modification.avant, series)) return { ok: true, series, aAligner: [] };
  const { data, error } = await supabase
    .from("creneaux_planning")
    .select("id, visite_numero, visite_total, autres_series")
    .eq("site_id", siteId)
    .eq("visite_annee", annee)
    .eq("annule", false)
    .is("devis_id", null)
    .not("visite_numero", "is", null);
  if (error) return { ok: false, erreur: error.message };
  const groupe = (data ?? []).filter((c) => c.id !== modification?.creneauId && partagentUneSerie(seriesDe(c), series));
  if (groupe.length === 0) return { ok: true, series, aAligner: [] };

  const union = groupe.reduce<Serie[]>((s, c) => unionSeries(s, seriesDe(c)), series);
  if (serieEnDouble(union)) {
    return {
      ok: false,
      erreur: `Cette visite est déjà posée avec d'autres séries (${groupe.map((c) => `visite ${libelleSeries(seriesDe(c))}`)[0]}) : choisis les mêmes, ou retire la série en trop.`,
    };
  }
  const finales = modification ? series : union;
  const aAligner = groupe.filter((c) => !memesSeries(seriesDe(c), finales)).map((c) => c.id as string);
  const aVerifier = memesSeries(series, finales) && aAligner.length === 0 ? [] : groupe.map((c) => c.id as string);
  if (aVerifier.length > 0) {
    const { data: bis } = await supabase.from("bons_intervention").select("numero").in("creneau_id", aVerifier).neq("statut", "brouillon").limit(1);
    if ((bis ?? []).length > 0) {
      return { ok: false, erreur: `Cette intervention a déjà son BI (${bis![0].numero}) : ses séries de visites ne changent plus. Planifie l'autre série seule.` };
    }
  }
  return { ok: true, series: finales, aAligner };
}

export async function alignerSeries(supabase: Client, creneauIds: string[], series: Serie[]): Promise<string | null> {
  if (creneauIds.length === 0) return null;
  const { error } = await supabase.from("creneaux_planning").update(colonnesSeries(series)).in("id", creneauIds);
  return error?.message ?? null;
}
