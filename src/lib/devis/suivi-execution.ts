import type { SupabaseClient } from "@supabase/supabase-js";
import { recupererToutesLesLignes } from "@/lib/supabase/pagination";

export type EtatPlanification = "oui" | "non";
export type EtatCommandeFournisseur = "sans_objet" | "stock" | "fait" | "a_faire";

type DevisSuivi = {
  date_commande_client: string;
  annule: boolean;
  debours_materiel_prevu: number | null;
  fourniture_stock_comptoir: boolean;
  commande_fournisseur_terminee: boolean;
};

function estCommande(d: { date_commande_client: string; annule: boolean }): boolean {
  return Boolean(d.date_commande_client) && !d.annule;
}

export function etatPlanification(d: { date_commande_client: string; annule: boolean }, planifie: boolean): EtatPlanification | null {
  if (!estCommande(d)) return null;
  return planifie ? "oui" : "non";
}

export function etatCommandeFournisseur(d: DevisSuivi): EtatCommandeFournisseur | null {
  if (!estCommande(d)) return null;
  if (d.fourniture_stock_comptoir) return "stock";
  if (!(d.debours_materiel_prevu && d.debours_materiel_prevu > 0)) return "sans_objet";
  return d.commande_fournisseur_terminee ? "fait" : "a_faire";
}

export const LABEL_PLANIFICATION: Record<EtatPlanification, string> = { oui: "Planifié", non: "À planifier" };
export const TEINTE_PLANIFICATION: Record<EtatPlanification, string> = {
  oui: "bg-green-100 text-brand-green-dark",
  non: "bg-orange-100 text-orange-700",
};

export const LABEL_COMMANDE_FOURNISSEUR: Record<EtatCommandeFournisseur, string> = {
  sans_objet: "Sans objet",
  stock: "Stock / comptoir",
  fait: "Fait",
  a_faire: "À faire",
};
export function dateCourte(valeur: string | null | undefined): string {
  const fr = /^(\d{2})\/(\d{2})\/\d{2}(\d{2})/.exec(valeur ?? "");
  if (fr) return `${fr[1]}/${fr[2]}/${fr[3]}`;
  const iso = /^\d{2}(\d{2})-(\d{2})-(\d{2})/.exec(valeur ?? "");
  return iso ? `${iso[3]}/${iso[2]}/${iso[1]}` : "";
}

export function libelleCommandeFournisseur(etat: EtatCommandeFournisseur, miseADisposition?: string | null): string {
  const date = etat === "fait" ? dateCourte(miseADisposition) : "";
  return date ? `${LABEL_COMMANDE_FOURNISSEUR.fait} – ${date}` : LABEL_COMMANDE_FOURNISSEUR[etat];
}

export const TEINTE_COMMANDE_FOURNISSEUR: Record<EtatCommandeFournisseur, string> = {
  sans_objet: "bg-green-100 text-brand-green-dark",
  stock: "bg-green-100 text-brand-green-dark",
  fait: "bg-green-100 text-brand-green-dark",
  a_faire: "bg-orange-100 text-orange-700",
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function devisPlanifies(supabase: SupabaseClient<any>): Promise<Set<string>> {
  const lignes = await recupererToutesLesLignes<{ devis_id: string | null }>((debut, fin) =>
    supabase.from("creneaux_planning").select("devis_id").not("devis_id", "is", null).range(debut, fin),
  );
  return new Set(lignes.map((l) => l.devis_id).filter((id): id is string => Boolean(id)));
}
