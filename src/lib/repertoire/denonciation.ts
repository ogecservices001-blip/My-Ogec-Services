export const MOTIFS_DENONCIATION = ["Prix", "Changement de prestataire", "Vente ou fermeture du site", "Insatisfaction", "Autre"] as const;

export const PARTIES_DENONCIATION = [
  { valeur: "client", libelle: "Le client" },
  { valeur: "ogec", libelle: "OGEC" },
] as const;

export type SaisieDenonciation = {
  par: string;
  dateCourrier: string;
  fin: string;
  motif: string;
  observation: string;
  courrierId: string;
};

export const libellePartie = (v: string) => PARTIES_DENONCIATION.find((p) => p.valeur === v)?.libelle ?? v;
