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
  facture_numero?: string | null;
};

function estCommande(d: { date_commande_client: string; annule: boolean; facture_numero?: string | null }): boolean {
  return Boolean(d.date_commande_client) && !d.annule && !d.facture_numero;
}

export function etatPlanification(d: { date_commande_client: string; annule: boolean; facture_numero?: string | null }, planifie: boolean): EtatPlanification | null {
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

export function dateCreneauAffichee(dates: string[]): string {
  const aujourdhui = new Date().toLocaleDateString("sv-SE", { timeZone: "Indian/Reunion" });
  const triees = dates.filter(Boolean).sort();
  return triees.find((d) => d >= aujourdhui) ?? triees[triees.length - 1] ?? "";
}

export function libellePlanification(etat: EtatPlanification, dateCreneau?: string | null): string {
  const date = etat === "oui" ? dateCourte(dateCreneau) : "";
  return date ? `${LABEL_PLANIFICATION.oui} – ${date}` : LABEL_PLANIFICATION[etat];
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function devisPlanifies(supabase: SupabaseClient<any>): Promise<Map<string, string>> {
  const lignes = await recupererToutesLesLignes<{ devis_id: string | null; date: string }>((debut, fin) =>
    supabase.from("creneaux_planning").select("devis_id, date").not("devis_id", "is", null).eq("annule", false).range(debut, fin),
  );
  const parDevis = new Map<string, string[]>();
  for (const l of lignes) {
    if (!l.devis_id) continue;
    parDevis.set(l.devis_id, [...(parDevis.get(l.devis_id) ?? []), l.date]);
  }
  return new Map([...parDevis].map(([id, dates]) => [id, dateCreneauAffichee(dates)]));
}
