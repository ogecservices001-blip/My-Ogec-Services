import type { Tables } from "@/lib/types";

type Bon = Tables<"bons_intervention">;
type Changement = { champ: string };
type EntreeHistorique = { event?: string; changes?: Changement[] };

const sansPu = (prestas: unknown) =>
  ((prestas as { designation: string; quantite: string }[] | null) ?? []).map((p) => ({ designation: p.designation, quantite: p.quantite }));

/// BI tel qu'un technicien peut le recevoir : ni prix, ni classement, ni
/// facturation, y compris dans l'historique.
export function bonSansPrix(bon: Bon): Bon {
  const history = (Array.isArray(bon.history) ? (bon.history as unknown as EntreeHistorique[]) : [])
    .map((h) => ({ ...h, changes: h.changes?.filter((c) => c.champ !== "Mois de facturation" && !c.champ.startsWith("Devis ")) }))
    .filter((h) => h.event || (h.changes?.length ?? 0) > 0);
  return {
    ...bon,
    prestas: sansPu(bon.prestas),
    interventions_supplementaires: ((bon.interventions_supplementaires as unknown as { prestas?: unknown }[] | null) ?? []).map((i) => ({
      ...i,
      prestas: sansPu(i.prestas),
    })),
    classement: "",
    mois_facturation: "",
    taux_horaire_facture: "",
    forfait_deplacement_facture: "",
    facture_numero: "",
    facture_le: null,
    history,
  } as unknown as Bon;
}
