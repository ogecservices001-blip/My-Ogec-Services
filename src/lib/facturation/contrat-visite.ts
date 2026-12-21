export type SiteContrat = {
  site: string;
  montant_contrat_av: string;
  montant_contrat_av_revise: string;
  freq_entretien_an: string;
  freq_factu_annuelle: string;
};

export const COLONNES_SITE_CONTRAT = "montant_contrat_av, montant_contrat_av_revise, freq_entretien_an, freq_factu_annuelle";

const PERIODICITES: Record<number, string> = {
  1: "Annuel",
  2: "Semestriel",
  3: "Quadrimestriel",
  4: "Trimestriel",
  6: "Bimestriel",
  12: "Mensuel",
};

const nombre = (v: unknown) => {
  const n = parseFloat(String(v ?? "").replace(/\s|€/g, "").replace(",", "."));
  return Number.isFinite(n) ? n : NaN;
};

export function visitesParAn(site: SiteContrat, visiteTotal: number | null | undefined): number {
  if (visiteTotal && visiteTotal >= 1) return visiteTotal;
  const entretien = Math.round(nombre(site.freq_entretien_an));
  if (entretien >= 1) return entretien;
  const factu = Math.round(nombre(site.freq_factu_annuelle));
  return factu >= 1 ? factu : 0;
}

export function montantContrat(site: SiteContrat): number {
  const revise = nombre(site.montant_contrat_av_revise);
  return revise > 0 ? revise : nombre(site.montant_contrat_av);
}

export function forfaitVisite(site: SiteContrat, visiteTotal: number | null | undefined): number | null {
  const montant = montantContrat(site);
  const visites = visitesParAn(site, visiteTotal);
  if (!(montant > 0) || visites < 1) return null;
  return Math.round((montant / visites) * 100) / 100;
}

export function periodicite(visites: number): string {
  return PERIODICITES[visites] ?? `${visites} fois par an`;
}
