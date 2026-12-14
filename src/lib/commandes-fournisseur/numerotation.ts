/// Le n° de devis ("D-26-279-BG-362-32-10") contient déjà année, n°
/// client et n° site et nature — on les réutilise tels quels pour
/// numéroter la commande fournisseur, comme le faisait la macro VBA
/// (MID sur le n° d'affaire).
export function piecesDepuisNumeroDevis(numeroDevis: string): { annee: string; client: string; site: string; nature: string } | null {
  const p = numeroDevis.split("-");
  if (p.length < 7 || p[0] !== "D") return null;
  return { annee: p[1], client: p[4], site: p[5], nature: p[6] };
}

/// "C-{initiales rédacteur}-{année}-{n° client}-{n° site}-{nature}-
/// {code commande du fournisseur}-{chrono du code pour l'année}"
/// ("C-BG-26-244-01-10-FRA-013").
export function formaterNumeroCommande(p: {
  initiales: string;
  annee: string;
  client: string;
  site: string;
  nature: string;
  initialesFournisseur: string;
  chrono: number;
}): string {
  return `C-${p.initiales}-${p.annee}-${p.client}-${p.site}-${p.nature}-${p.initialesFournisseur}-${String(p.chrono).padStart(3, "0")}`;
}

/// Commande de consommables pour le stock : pas d'affaire, "CONSO" à la place
/// ("C-BG-26-CONSO-FRAN-002"), même compteur par fournisseur que les affaires.
export function formaterNumeroConsommables(p: { initiales: string; annee: string; initialesFournisseur: string; chrono: number }): string {
  return `C-${p.initiales}-${p.annee}-CONSO-${p.initialesFournisseur}-${String(p.chrono).padStart(3, "0")}`;
}

export const DERNIERS_CHRONOS_EXCEL: Record<string, Record<string, number>> = {
  "26": {
    FRA: 12,
    MCF: 48,
    "CLIM+": 42,
    GFF: 10,
    GFR: 9,
    ETT: 6,
    AERO: 4,
    ROL: 4,
    FRI: 2,
    AIRDB: 1,
    DMP: 1,
    ECONCEPT: 1,
    HASA: 1,
    LDC: 1,
    REX: 1,
  },
};
