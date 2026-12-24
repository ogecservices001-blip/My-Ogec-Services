import type { SupabaseClient } from "@supabase/supabase-js";
import {
  COLONNES_ENCAISSEMENT,
  COLONNES_FACTURE,
  ancienneteDe,
  calculerSoldes,
  type Anciennete,
  type Encaissement,
  type FactureRegistre,
  type SoldeFacture,
} from "@/lib/facturation/registre";
import { COLONNES_RELANCE, etatRelance, type EtatRelance, type RelanceFacture } from "@/lib/facturation/relances";

export type FactureSite = FactureRegistre & SoldeFacture & { retard: number; tranche: Anciennete; relance: EtatRelance };

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function chargerFacturesSites(supabase: SupabaseClient<any>, siteIds: string[], aujourdhui: string): Promise<FactureSite[]> {
  if (siteIds.length === 0) return [];
  const { data: f } = await supabase
    .from("factures")
    .select(COLONNES_FACTURE)
    .in("site_id", siteIds)
    .order("annee", { ascending: false })
    .order("chrono", { ascending: false });
  const factures = (f ?? []) as unknown as FactureRegistre[];
  if (factures.length === 0) return [];
  const ids = factures.map((x) => x.id);
  const [{ data: e }, { data: r }] = await Promise.all([
    supabase.from("encaissements").select(COLONNES_ENCAISSEMENT).in("facture_id", ids),
    supabase.from("relances_factures").select(COLONNES_RELANCE).in("facture_id", ids),
  ]);
  const relances = (r ?? []) as unknown as RelanceFacture[];
  const soldes = calculerSoldes(factures, (e ?? []) as unknown as Encaissement[]);
  return factures.map((x) => {
    const s = soldes.get(x.id)!;
    const a = ancienneteDe(x.echeance, aujourdhui);
    return {
      ...x,
      ...s,
      retard: s.solde ? 0 : a.retard,
      tranche: s.solde ? "non_echu" : a.tranche,
      relance: etatRelance(x, s.reste, relances.filter((y) => y.facture_id === x.id), aujourdhui),
    };
  });
}

export function resumeFactures(lignes: FactureSite[]) {
  const ouvertes = lignes.filter((l) => !l.solde);
  return {
    reste: ouvertes.reduce((t, l) => t + l.reste, 0),
    enRetard: ouvertes.filter((l) => l.retard > 0 && l.reste > 0).reduce((t, l) => t + l.reste, 0),
    nbOuvertes: ouvertes.length,
  };
}
