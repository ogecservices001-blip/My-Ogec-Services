import {
  TEINTE_COMMANDE_FOURNISSEUR,
  TEINTE_PLANIFICATION,
  libelleCommandeFournisseur,
  libellePlanification,
  type EtatCommandeFournisseur,
  type EtatPlanification,
} from "@/lib/devis/suivi-execution";

export function PastillePlanification({ etat, dateCreneau, grande = false }: { etat: EtatPlanification | null; dateCreneau?: string | null; grande?: boolean }) {
  if (!etat) return <span className="text-slate-300">—</span>;
  return <span className={`whitespace-nowrap rounded-full ${grande ? "px-2.5 py-0.5 text-sm" : "px-2 py-0.5 text-[11px]"} font-bold ${TEINTE_PLANIFICATION[etat]}`}>{libellePlanification(etat, dateCreneau)}</span>;
}

export function PastilleCommandeFournisseur({ etat, miseADisposition, grande = false }: { etat: EtatCommandeFournisseur | null; miseADisposition?: string | null; grande?: boolean }) {
  if (!etat) return <span className="text-slate-300">—</span>;
  return (
    <span className={`whitespace-nowrap rounded-full ${grande ? "px-2.5 py-0.5 text-sm" : "px-2 py-0.5 text-[11px]"} font-bold ${TEINTE_COMMANDE_FOURNISSEUR[etat]}`}>
      {libelleCommandeFournisseur(etat, miseADisposition)}
    </span>
  );
}
