import { pavesDuDevis, type PaveDevis } from "./paves";
import {
  calculerPrixRevient,
  montantLigneDevis,
  montantRemise,
  prixUniteLigne,
  remiseDuDevis,
  type CoutRevient,
  type LigneDevis,
  type RemiseDevis,
} from "./pricing";

type DevisFacturable = Parameters<typeof pavesDuDevis>[0] & {
  cout_revient: unknown;
  remise_type: string;
  remise_valeur: number | null;
  montant: number | null;
  facturation_partielle?: boolean;
  lignes_non_facturees?: unknown;
  montant_facture?: number | null;
};

export type LigneFacturable = {
  cle: string;
  designation: string;
  quantite: string;
  pu: number | null;
  montant: number;
  ligne: LigneDevis;
};

export type PaveFacturable = { titre: string; lignes: LigneFacturable[] };

export type DetailFacturable = { paves: PaveFacturable[]; remise: RemiseDevis; totalLignes: number };

const arrondi = (v: number) => Math.round(v * 100) / 100;

function titrePave(p: PaveDevis): string {
  return [p.equipementNom.split(" — ")[0].trim(), p.localisation.trim(), p.libelle.trim()].filter(Boolean).join(" — ");
}

export function detailFacturable(devis: DevisFacturable): DetailFacturable {
  const paves = pavesDuDevis(devis);
  const toutes = paves.flatMap((p) => p.lignes.filter((l) => l.designation.trim()));
  const prix = calculerPrixRevient(toutes, devis.cout_revient as CoutRevient);
  const resultat: PaveFacturable[] = paves.map((p, pi) => ({
    titre: titrePave(p),
    lignes: p.lignes
      .map((l, li) => ({ l, li }))
      .filter(({ l }) => l.designation.trim())
      .map(({ l, li }) => ({
        cle: `${pi}-${li}`,
        designation: l.designation,
        quantite: l.quantite.trim(),
        pu: l.quantite.trim() ? prixUniteLigne(l, prix.coefficientVente, prix.tauxHoraire) : null,
        montant: montantLigneDevis(l, prix.coefficientVente, prix.tauxHoraire) ?? 0,
        ligne: l,
      })),
  }));
  const totalLignes = resultat.reduce((t, p) => t + p.lignes.reduce((s, l) => s + l.montant, 0), 0);
  return { paves: resultat.filter((p) => p.lignes.length > 0), remise: remiseDuDevis(devis), totalLignes };
}

export function clesNonFacturees(valeur: unknown): string[] {
  return Array.isArray(valeur) ? valeur.filter((v): v is string => typeof v === "string") : [];
}

export function montantPartiel(detail: DetailFacturable, nonFacturees: string[]): number {
  const exclues = new Set(nonFacturees);
  const total = detail.paves.reduce((t, p) => t + p.lignes.reduce((s, l) => (exclues.has(l.cle) ? s : s + l.montant), 0), 0);
  return arrondi(total - montantRemise(total, detail.remise));
}

export function montantAFacturer(devis: { montant: number | null; facturation_partielle?: boolean; montant_facture?: number | null }): number {
  if (devis.facturation_partielle && devis.montant_facture !== null && devis.montant_facture !== undefined) return Number(devis.montant_facture);
  return Number(devis.montant ?? 0);
}
