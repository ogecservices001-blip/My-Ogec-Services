/// Port du calcul de prix du classeur Excel "Devis MOD.xlsm" (feuilles
/// "Mdle Devis" et "Feuille Vente") — coût de revient détaillé en 5
/// blocs (R1 Fourniture/Sous-traitance, R2 Montage, R3 Chantier, R4
/// Études, R5 Frais divers en % du prix de vente) → marge cible → prix
/// de vente → coefficient de vente appliqué ligne par ligne. Simplifié
/// une fois : "Paniers" (R3) était calculé depuis des cellules non
/// portées (nb jours/techniciens) dans le classeur, devient une saisie
/// manuelle en euros comme les autres lignes de R3.

export type TypeLigneDevis = "normal" | "sous_traitant" | "code2";

export type LigneDevis = {
  designation: string;
  unite: string;
  quantite: string;
  matiere: string;
  moHeures: string;
  /// Historique : plus saisi, toutes les lignes sont calculées en Normal.
  type: TypeLigneDevis;
  /// Article du Référentiel PU d'où vient la ligne : unité, déboursé et MO
  /// sont alors ceux du moment où l'article a été choisi, non modifiables.
  articleId?: string;
  noteRef?: boolean;
  coefSousTraitance?: string;
  sousTraitantId?: string;
  sousTraitantNom?: string;
  mentionSousTraitance?: boolean;
};

export const COEF_SOUS_TRAITANCE_DEFAUT = "1.15";

export function ligneDevisVide(): LigneDevis {
  return { designation: "", unite: "U", quantite: "1", matiere: "", moHeures: "", type: "normal" };
}

export function ligneSousTraitanceVide(): LigneDevis {
  return {
    designation: "",
    unite: "Ens",
    quantite: "1",
    matiere: "",
    moHeures: "",
    type: "sous_traitant",
    coefSousTraitance: COEF_SOUS_TRAITANCE_DEFAUT,
    sousTraitantId: "",
    sousTraitantNom: "",
    mentionSousTraitance: false,
  };
}

export function estSousTraitance(ligne: LigneDevis): boolean {
  return ligne.type === "sous_traitant";
}

export function coefLigneSousTraitance(ligne: LigneDevis): number {
  const c = n(ligne.coefSousTraitance);
  return c > 0 ? c : n(COEF_SOUS_TRAITANCE_DEFAUT);
}

export const MENTION_SOUS_TRAITANCE = "(réalisé en sous-traitance)";

export function designationLigneClient(ligne: LigneDevis): string {
  return estSousTraitance(ligne) && ligne.mentionSousTraitance && ligne.designation.trim()
    ? `${ligne.designation} ${MENTION_SOUS_TRAITANCE}`
    : ligne.designation;
}

export type CoutRevient = {
  r1SousTraitance: string;
  r1Divers: string;
  r2TauxHoraire: string;
  r3Nacelle: string;
  r3Deplacement: string;
  r3Outillage: string;
  r3Manutention: string;
  r3Encadrement: string;
  r3Essais: string;
  r3GarantieSav: string;
  r3Paniers: string;
  r3NbTechniciens?: string;
  r4SyntheseEtudes: string;
  r4TirageDePlans: string;
  r4DessinSousTraite: string;
  r4Encadrement: string;
  r4BilanThermique: string;
  r5CautionnementPct: string;
  r5ContratEntretienPct: string;
  r5FournituresAdminPct: string;
  r5CompteProrataPct: string;
  r5EpiPct: string;
  r5EssaisCoprecPct: string;
  r5FormationsPct: string;
  r5AssurancesPct: string;
  r5FraisCommerciauxPct: string;
  r5DecennalePct: string;
  margeCiblePct: string;
};

/// Mêmes valeurs par défaut que le classeur source.
/// Marge brute cible proposée sur un nouveau devis (modifiable).
export const MARGE_BRUTE_PCT = "20";

export function coutRevientDefaut(): CoutRevient {
  return {
    r1SousTraitance: "",
    r1Divers: "",
    r2TauxHoraire: "52",
    r3Nacelle: "",
    r3Deplacement: "",
    r3Outillage: "",
    r3Manutention: "",
    r3Encadrement: "",
    r3Essais: "",
    r3GarantieSav: "",
    r3Paniers: "",
    r3NbTechniciens: "1",
    r4SyntheseEtudes: "",
    r4TirageDePlans: "",
    r4DessinSousTraite: "",
    r4Encadrement: "",
    r4BilanThermique: "",
    r5CautionnementPct: "0",
    r5ContratEntretienPct: "0",
    r5FournituresAdminPct: "0.2",
    r5CompteProrataPct: "0",
    r5EpiPct: "0.2",
    r5EssaisCoprecPct: "0.2",
    r5FormationsPct: "0.2",
    r5AssurancesPct: "0.5",
    r5FraisCommerciauxPct: "2.5",
    r5DecennalePct: "2.5",
    margeCiblePct: MARGE_BRUTE_PCT,
  };
}

function n(v: string | undefined): number {
  const x = parseFloat((v ?? "").trim().replace(",", "."));
  return Number.isFinite(x) ? x : 0;
}

export const HEURES_JOUR_CHANTIER = 7.5;

export function calculerPaniers(
  heuresMO: number,
  nbTechniciens: string | undefined,
  panier: { montant: number; seuilHeures: number },
): { techniciens: number; jours: number; paniers: number; montant: number } {
  const techniciens = Math.max(1, Math.round(n(nbTechniciens)) || 1);
  const heuresParTechnicien = heuresMO / techniciens;
  const joursPleins = Math.floor(heuresParTechnicien / HEURES_JOUR_CHANTIER + 1e-9);
  const reste = heuresParTechnicien - joursPleins * HEURES_JOUR_CHANTIER;
  const jours = joursPleins + (reste >= panier.seuilHeures - 1e-9 ? 1 : 0);
  const paniers = jours * techniciens;
  return { techniciens, jours, paniers, montant: Math.round(paniers * panier.montant * 100) / 100 };
}

export type CalculPrixRevient = {
  materiel: number;
  heuresMO: number;
  tauxHoraire: number;
  r1Total: number;
  r2Total: number;
  r3Total: number;
  r4Total: number;
  coutAvantFraisDivers: number;
  sommePourcentages: number;
  prixDeVente: number;
  coefficientVente: number;
  r5Total: number;
  margeBrute: number;
  sousTraitanceAchat: number;
  sousTraitanceVente: number;
  sousTraitanceMarge: number;
};

const CLES_R5: (keyof CoutRevient)[] = [
  "r5CautionnementPct",
  "r5ContratEntretienPct",
  "r5FournituresAdminPct",
  "r5CompteProrataPct",
  "r5EpiPct",
  "r5EssaisCoprecPct",
  "r5FormationsPct",
  "r5AssurancesPct",
  "r5FraisCommerciauxPct",
  "r5DecennalePct",
];

/// Port de la "RECAPITULATION PRIX DE REVIENT" (Feuille Vente!H27:H44).
/// Matière/MO de chaque ligne comptent pour la quantité commandée —
/// même principe que le Montant par ligne (voir montantLigneDevis),
/// sinon R1 ne correspond plus à ce qui est réellement facturé.
export function calculerPrixRevient(toutes: LigneDevis[], c: CoutRevient): CalculPrixRevient {
  const lignes = toutes.filter((l) => !estSousTraitance(l));
  const sousTraitees = toutes.filter((l) => estSousTraitance(l) && l.quantite.trim());
  const sousTraitanceAchat = Math.round(sousTraitees.reduce((s, l) => s + n(l.matiere) * n(l.quantite), 0) * 100) / 100;
  const sousTraitanceVente =
    Math.round(sousTraitees.reduce((s, l) => s + n(l.quantite) * (Math.round(n(l.matiere) * coefLigneSousTraitance(l) * 10) / 10), 0) * 100) / 100;
  const materiel = lignes.reduce((s, l) => s + n(l.matiere) * n(l.quantite), 0);
  const heuresMO = Math.round(lignes.reduce((s, l) => s + n(l.moHeures) * n(l.quantite), 0) * 10) / 10;
  const tauxHoraire = n(c.r2TauxHoraire);

  const r1Total = materiel + n(c.r1SousTraitance) + n(c.r1Divers);
  const r2Total = heuresMO * tauxHoraire;
  const r3Total =
    n(c.r3Nacelle) +
    n(c.r3Deplacement) +
    n(c.r3Outillage) +
    n(c.r3Manutention) +
    n(c.r3Encadrement) +
    n(c.r3Essais) +
    n(c.r3GarantieSav) +
    n(c.r3Paniers);
  const r4Total =
    n(c.r4SyntheseEtudes) + n(c.r4TirageDePlans) + n(c.r4DessinSousTraite) + n(c.r4Encadrement) + n(c.r4BilanThermique);

  const coutAvantFraisDivers = r1Total + r2Total + r3Total + r4Total;

  const pctR5 = CLES_R5.reduce((s, cle) => s + n(c[cle]), 0);
  const margeCiblePct = n(c.margeCiblePct);
  const sommePourcentages = pctR5 + margeCiblePct;

  const diviseur = 100 - sommePourcentages;
  const prixDeVente = diviseur > 0 ? Math.round((100 * coutAvantFraisDivers) / diviseur) : 0;

  const r5Total = Math.round(prixDeVente * pctR5) / 100;
  const margeBrute = Math.round(prixDeVente * margeCiblePct) / 100;

  // K = Prix de vente / (Matière + Sous-traitance + Montant Main d'œuvre)
  const denominateurCoef = materiel + n(c.r1SousTraitance) + r2Total;
  const coefficientVente = denominateurCoef > 0 ? Math.round((prixDeVente / denominateurCoef) * 100000) / 100000 : 1;

  return {
    materiel,
    heuresMO,
    tauxHoraire,
    r1Total,
    r2Total,
    r3Total,
    r4Total,
    coutAvantFraisDivers,
    sommePourcentages,
    prixDeVente,
    coefficientVente,
    r5Total,
    margeBrute,
    sousTraitanceAchat,
    sousTraitanceVente,
    sousTraitanceMarge: Math.round((sousTraitanceVente - sousTraitanceAchat) * 100) / 100,
  };
}

/// Port de la formule partagée I13 ("Mdle Devis") : (matière + MO × taux)
/// × coefficient général, pour toutes les lignes.
export function prixUniteLigne(ligne: LigneDevis, coefficient: number, tauxHoraire: number): number | null {
  if (!ligne.quantite.trim()) return null;
  if (estSousTraitance(ligne)) return Math.round(n(ligne.matiere) * coefLigneSousTraitance(ligne) * 10) / 10;
  const base = n(ligne.matiere) + n(ligne.moHeures) * tauxHoraire;
  return Math.round(base * coefficient * 10) / 10;
}

export function montantLigneDevis(ligne: LigneDevis, coefficient: number, tauxHoraire: number): number | null {
  const pu = prixUniteLigne(ligne, coefficient, tauxHoraire);
  if (pu === null) return null;
  return n(ligne.quantite) * pu;
}

/// Total HT "bordereau" (somme des lignes) — à comparer au Prix de
/// vente calculé par la Feuille de vente, pas forcément identique
/// (écarts d'arrondi ligne à ligne), même principe que "Calculé
/// bordereau" vs "Feuille de vente" dans le classeur source.
export function totalHTLignes(lignes: LigneDevis[], coefficient: number, tauxHoraire: number): number {
  return lignes.reduce((s, l) => s + (montantLigneDevis(l, coefficient, tauxHoraire) ?? 0), 0);
}

/// Remise commerciale exceptionnelle sur le devis entier, appliquée après
/// la Feuille de vente : "" = pas de remise.
export type TypeRemise = "" | "pct" | "eur";
export type RemiseDevis = { type: TypeRemise; valeur: string };

export function remiseVide(): RemiseDevis {
  return { type: "", valeur: "" };
}

export function remiseDuDevis(devis: { remise_type: string; remise_valeur: number | null }): RemiseDevis {
  const type = devis.remise_type === "pct" || devis.remise_type === "eur" ? devis.remise_type : "";
  return { type, valeur: type && devis.remise_valeur !== null ? String(devis.remise_valeur).replace(".", ",") : "" };
}

export function remiseActive(remise: RemiseDevis): boolean {
  return remise.type !== "" && n(remise.valeur) > 0;
}

export function montantRemise(totalHT: number, remise: RemiseDevis): number {
  if (!remiseActive(remise)) return 0;
  const brut = remise.type === "pct" ? (totalHT * n(remise.valeur)) / 100 : n(remise.valeur);
  return Math.round(Math.min(brut, totalHT) * 100) / 100;
}

export function libelleRemise(remise: RemiseDevis): string {
  const valeur = n(remise.valeur).toLocaleString("fr-FR", { maximumFractionDigits: 2 });
  return remise.type === "pct" ? `Remise commerciale exceptionnelle (${valeur} %)` : "Remise commerciale exceptionnelle";
}

export function colonnesRemise(remise: RemiseDevis): { remise_type: TypeRemise; remise_valeur: number | null } {
  return remiseActive(remise) ? { remise_type: remise.type, remise_valeur: n(remise.valeur) } : { remise_type: "", remise_valeur: null };
}

