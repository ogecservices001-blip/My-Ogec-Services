import {
  LABEL_COMMANDE_FOURNISSEUR,
  LABEL_PLANIFICATION,
  TEINTE_COMMANDE_FOURNISSEUR,
  TEINTE_PLANIFICATION,
  type EtatCommandeFournisseur,
  type EtatPlanification,
} from "@/lib/devis/suivi-execution";

export function PastillePlanification({ etat }: { etat: EtatPlanification | null }) {
  if (!etat) return <span className="text-slate-300">—</span>;
  return <span className={`whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-bold ${TEINTE_PLANIFICATION[etat]}`}>{LABEL_PLANIFICATION[etat]}</span>;
}

export function PastilleCommandeFournisseur({ etat }: { etat: EtatCommandeFournisseur | null }) {
  if (!etat) return <span className="text-slate-300">—</span>;
  return (
    <span className={`whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-bold ${TEINTE_COMMANDE_FOURNISSEUR[etat]}`}>
      {LABEL_COMMANDE_FOURNISSEUR[etat]}
    </span>
  );
}
