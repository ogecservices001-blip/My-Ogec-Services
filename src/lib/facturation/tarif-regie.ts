import type { SupabaseClient } from "@supabase/supabase-js";
import { estHorsContrat } from "@/lib/repertoire/numero-affaire";

export const FAMILLE_REGIE_HORS_CONTRAT = "Régie hors contrat";
export const TYPE_TAUX_HORAIRE = "Taux horaire";
export const TYPE_DEPLACEMENT = "Déplacement";

export type TarifRegie = { taux: string; forfait: string };

export type TauxEffectif = {
  taux_horaire_regie: string;
  forfait_deplacement: string;
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function chargerTarifRegieDefaut(supabase: SupabaseClient<any>): Promise<TarifRegie> {
  const { data } = await supabase
    .from("referentiel_pu")
    .select("type, tarif_net_ht")
    .eq("famille", FAMILLE_REGIE_HORS_CONTRAT);
  const valeur = (type: string) => {
    const t = (data ?? []).find((l) => l.type === type)?.tarif_net_ht;
    return t === null || t === undefined ? "" : String(t);
  };
  return { taux: valeur(TYPE_TAUX_HORAIRE), forfait: valeur(TYPE_DEPLACEMENT) };
}

export function estLigneRegieDefaut(l: { famille: string }): boolean {
  return l.famille === FAMILLE_REGIE_HORS_CONTRAT;
}

const rempli = (v: string | null | undefined) => (v ?? "").trim();

export function tarifProposeSite(
  site: { n_affaire: string; taux_horaire_regie: string; forfait_deplacement: string } | null | undefined,
  defaut: TarifRegie,
): TauxEffectif {
  const horsContrat = site ? estHorsContrat(site.n_affaire ?? "") : false;
  return {
    taux_horaire_regie: rempli(site?.taux_horaire_regie) || (horsContrat ? defaut.taux : ""),
    forfait_deplacement: rempli(site?.forfait_deplacement) || (horsContrat ? defaut.forfait : ""),
  };
}

export function tauxDuBi(
  bi: { taux_horaire_facture?: string | null; forfait_deplacement_facture?: string | null },
  site: { n_affaire: string; taux_horaire_regie: string; forfait_deplacement: string } | null | undefined,
  defaut: TarifRegie,
): TauxEffectif {
  const propose = tarifProposeSite(site, defaut);
  return {
    taux_horaire_regie: rempli(bi.taux_horaire_facture) || propose.taux_horaire_regie,
    forfait_deplacement: rempli(bi.forfait_deplacement_facture) || propose.forfait_deplacement,
  };
}
