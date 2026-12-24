export const DEBUT_REGISTRE = "2027-01-01";
export const CLE_CHRONO_FACTURE = "facture";
export const TAUX_TVA_DEFAUT = 8.5;
export const TAUX_RETENUE_GARANTIE = 0.05;
export const DELAI_PAIEMENT_DEFAUT = 30;

export const MODES_ENCAISSEMENT: Record<string, string> = {
  virement: "Virement",
  cheque: "Chèque",
  especes: "Espèces",
  traite: "Traite",
  autre: "Autre",
};

export const BANQUES = ["CA", "CE", "BRED"];

export type FactureRegistre = {
  id: string;
  numero: string;
  annee: number;
  chrono: number;
  type: "facture" | "avoir";
  facture_origine_id: string | null;
  facture_origine_numero: string;
  date_facture: string;
  echeance: string;
  site_id: string | null;
  n_affaire: string;
  client_nom: string;
  site_nom: string;
  pole: string;
  libelle: string;
  objets: { type: string; id: string }[];
  montant_ht: number;
  taux_tva: number;
  montant_ttc: number;
  retenue_garantie: number;
  net_a_payer: number;
  observations: string;
  cree_par: string;
  created_at: string;
  pdf_path: string;
  envoyee_le: string | null;
  envoyee_a: string;
};

export type Encaissement = {
  id: string;
  facture_id: string;
  date_encaissement: string;
  montant: number;
  mode: string;
  banque: string;
  reference: string;
  saisi_par: string;
  created_at: string;
};

export const COLONNES_FACTURE =
  "id, numero, annee, chrono, type, facture_origine_id, facture_origine_numero, date_facture, echeance, site_id, n_affaire, client_nom, site_nom, pole, libelle, objets, montant_ht, taux_tva, montant_ttc, retenue_garantie, net_a_payer, observations, cree_par, created_at, pdf_path, envoyee_le, envoyee_a";

export const COLONNES_ENCAISSEMENT = "id, facture_id, date_encaissement, montant, mode, banque, reference, saisi_par, created_at";

export function arrondi(v: number): number {
  return Math.round(v * 100) / 100;
}

export function formaterDateRegistre(): string {
  return DEBUT_REGISTRE.split("-").reverse().join("/");
}

export function dansLeRegistre(dateIso: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(dateIso) && dateIso >= DEBUT_REGISTRE;
}

export function numeroFacture(annee: number, chrono: number, pole: string, nAffaire: string): string {
  const morceaux = ["F", String(annee % 100).padStart(2, "0"), String(chrono).padStart(3, "0")];
  if (pole.trim()) morceaux.push(pole.trim());
  if (nAffaire.trim()) morceaux.push(nAffaire.trim());
  return morceaux.join("-");
}

export function delaiPaiement(conditions: string | null | undefined): number {
  const texte = String(conditions ?? "").toLowerCase();
  const m = /(\d+)\s*j/.exec(texte);
  if (m) return Number(m[1]);
  if (texte.includes("réception") || texte.includes("reception")) return 0;
  return DELAI_PAIEMENT_DEFAUT;
}

export function ajouterJoursIso(dateIso: string, jours: number): string {
  const [a, m, j] = dateIso.split("-").map(Number);
  const d = new Date(Date.UTC(a, m - 1, j + jours));
  return d.toISOString().slice(0, 10);
}

export function echeanceDe(dateIso: string, conditions: string | null | undefined): string {
  return ajouterJoursIso(dateIso, delaiPaiement(conditions));
}

export function joursEntre(debutIso: string, finIso: string): number {
  const [a1, m1, j1] = debutIso.split("-").map(Number);
  const [a2, m2, j2] = finIso.split("-").map(Number);
  return Math.round((Date.UTC(a2, m2 - 1, j2) - Date.UTC(a1, m1 - 1, j1)) / 86_400_000);
}

export function calculerMontants(ht: number, tauxTva: number, avecRetenue: boolean) {
  const montantHt = arrondi(ht);
  const montantTtc = arrondi(montantHt * (1 + tauxTva / 100));
  const retenue = avecRetenue ? arrondi(montantTtc * TAUX_RETENUE_GARANTIE) : 0;
  return { montant_ht: montantHt, montant_ttc: montantTtc, retenue_garantie: retenue, net_a_payer: arrondi(montantTtc - retenue) };
}

export type SoldeFacture = {
  regle: number;
  avoirs: number;
  reste: number;
  solde: boolean;
  dernierEncaissement: string;
};

export function calculerSoldes(factures: FactureRegistre[], encaissements: Encaissement[]): Map<string, SoldeFacture> {
  const regle = new Map<string, number>();
  const dernier = new Map<string, string>();
  for (const e of encaissements) {
    regle.set(e.facture_id, (regle.get(e.facture_id) ?? 0) + Number(e.montant));
    if ((dernier.get(e.facture_id) ?? "") < e.date_encaissement) dernier.set(e.facture_id, e.date_encaissement);
  }
  const avoirs = new Map<string, number>();
  for (const f of factures) {
    if (f.type === "avoir" && f.facture_origine_id) {
      avoirs.set(f.facture_origine_id, (avoirs.get(f.facture_origine_id) ?? 0) - Number(f.net_a_payer));
    }
  }
  const soldes = new Map<string, SoldeFacture>();
  for (const f of factures) {
    const r = arrondi(regle.get(f.id) ?? 0);
    const a = arrondi(avoirs.get(f.id) ?? 0);
    const reste = f.type === "avoir" && f.facture_origine_id ? 0 : arrondi(Number(f.net_a_payer) - r - a);
    soldes.set(f.id, { regle: r, avoirs: a, reste, solde: Math.abs(reste) < 0.005, dernierEncaissement: dernier.get(f.id) ?? "" });
  }
  return soldes;
}

export type Anciennete = "non_echu" | "r30" | "r60" | "r90" | "r90plus";

export const LIBELLES_ANCIENNETE: Record<Anciennete, string> = {
  non_echu: "Non échu",
  r30: "Retard < 30 j",
  r60: "Retard 30 à 60 j",
  r90: "Retard 60 à 90 j",
  r90plus: "Retard > 90 j",
};

export function ancienneteDe(echeance: string, aujourdhui: string): { retard: number; tranche: Anciennete } {
  const retard = joursEntre(echeance, aujourdhui);
  if (retard <= 0) return { retard: 0, tranche: "non_echu" };
  if (retard < 30) return { retard, tranche: "r30" };
  if (retard < 60) return { retard, tranche: "r60" };
  if (retard < 90) return { retard, tranche: "r90" };
  return { retard, tranche: "r90plus" };
}
