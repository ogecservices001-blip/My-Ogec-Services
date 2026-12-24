import { joursEntre } from "@/lib/facturation/registre";

export const JOURS_AVANT_RELANCE_1 = 7;
export const JOURS_ENTRE_RELANCES = 15;
export const DELAI_REGULARISATION = 8;

export const CANAUX_RELANCE: Record<string, string> = {
  mail: "Mail",
  courrier: "Courrier",
  telephone: "Téléphone",
};

export const LIBELLES_NIVEAU: Record<number, string> = {
  1: "1re relance",
  2: "2e relance",
  3: "Mise en demeure",
};

export type RelanceFacture = {
  id: string;
  facture_id: string;
  niveau: number;
  relance_le: string;
  canal: string;
  destinataires: string;
  note: string;
  par: string;
  created_at: string;
  courrier_id: string | null;
  courriers: { numero: string } | null;
};

export const COLONNES_RELANCE = "id, facture_id, niveau, relance_le, canal, destinataires, note, par, created_at, courrier_id, courriers(numero)";

export type EtatRelance = { niveau: number; derniere: string; prochaine: number | null; aRelancer: boolean };

export function etatRelance(
  facture: { type: string; echeance: string },
  reste: number,
  relances: RelanceFacture[],
  aujourdhui: string,
): EtatRelance {
  const niveau = relances.reduce((m, r) => Math.max(m, r.niveau), 0);
  const derniere = relances.reduce((m, r) => (r.relance_le > m ? r.relance_le : m), "");
  if (facture.type !== "facture" || reste <= 0.005 || niveau >= 3) return { niveau, derniere, prochaine: null, aRelancer: false };
  const retard = joursEntre(facture.echeance, aujourdhui);
  const pret = niveau === 0 ? retard >= JOURS_AVANT_RELANCE_1 : joursEntre(derniere, aujourdhui) >= JOURS_ENTRE_RELANCES;
  return { niveau, derniere, prochaine: niveau + 1, aRelancer: retard > 0 && pret };
}

const eur = (v: number) => `${v.toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`;
const fr = (iso: string) => iso.split("-").reverse().join("/");

export type LigneRelance = { numero: string; date_facture: string; echeance: string; reste: number };

export function messageMiseEnDemeure(client: string, total: number, signataire: string): string {
  return [
    "Madame, Monsieur,",
    `Veuillez trouver ci-joint notre mise en demeure de payer${client ? ` concernant ${client}` : ""}, pour un montant total dû de ${eur(total)}.`,
    "Nous vous remercions de prendre connaissance de ce courrier et de procéder au règlement dans le délai indiqué.",
    `Cordialement,\n${signataire}\nOGEC Services\n02 62 59 27 39 – ogec.services@orange.fr`,
  ].join("\n\n");
}

export function sujetRelance(niveau: number, client: string): string {
  const base = niveau >= 3 ? "Mise en demeure de payer" : niveau === 2 ? "2e relance – factures impayées" : "Relance – factures en attente de règlement";
  return `${base} – OGEC Services${client ? ` – ${client}` : ""}`;
}

export function texteRelance(params: {
  niveau: number;
  lignes: LigneRelance[];
  precedente: string;
  signataire: string;
  site: string;
}): string {
  const { niveau, lignes, precedente, signataire, site } = params;
  const total = lignes.reduce((t, l) => t + l.reste, 0);
  const plusieurs = lignes.length > 1;
  const liste = lignes
    .map((l) => `- Facture ${l.numero} du ${fr(l.date_facture)}, échue le ${fr(l.echeance)} : ${eur(l.reste)} restant dû`)
    .join("\n");
  const objet = site ? ` concernant ${site}` : "";
  const reglement =
    "Règlement par virement (BRED 10107 00755 00631022779 38) ou par chèque à l'ordre de OGEC Services, 918 Chemin Tour des Roches, 97460 Saint-Paul.";
  const signature = `Cordialement,\n${signataire}\nOGEC Services\n02 62 59 27 39 – ogec.services@orange.fr`;

  if (niveau >= 3) {
    return [
      "Madame, Monsieur,",
      `Malgré nos relances${precedente ? `, dont la dernière du ${fr(precedente)}` : ""}, ${plusieurs ? "les factures suivantes restent impayées" : "la facture suivante reste impayée"}${objet} :`,
      `${liste}\nTotal dû : ${eur(total)}`,
      `Par la présente, nous vous mettons en demeure de régler ${plusieurs ? "ces sommes" : "cette somme"} sous ${DELAI_REGULARISATION} jours à compter de la réception de ce courrier.`,
      "Conformément à l'article 5.1 de nos conditions générales de vente, tout retard de paiement entraîne de plein droit des pénalités égales à trois fois le taux d'intérêt légal, ainsi qu'une indemnité forfaitaire de 40 € par facture pour frais de recouvrement.",
      `À défaut de règlement dans ce délai, nous nous réservons la possibilité de suspendre nos interventions (article 5.3 de nos conditions générales de vente) et d'engager une procédure de recouvrement.`,
      reglement,
      "Si votre règlement a été effectué entre-temps, merci de ne pas tenir compte de ce courrier.",
      signature,
    ].join("\n\n");
  }
  if (niveau === 2) {
    return [
      "Madame, Monsieur,",
      `Sauf erreur de notre part, et malgré notre relance${precedente ? ` du ${fr(precedente)}` : ""}, ${plusieurs ? "les factures suivantes restent impayées" : "la facture suivante reste impayée"}${objet} :`,
      `${liste}\nTotal dû : ${eur(total)}`,
      `Nous vous remercions de bien vouloir procéder à ${plusieurs ? "leur" : "son"} règlement sous ${DELAI_REGULARISATION} jours.`,
      reglement,
      "Si votre règlement a été effectué entre-temps, merci de ne pas tenir compte de ce message.",
      signature,
    ].join("\n\n");
  }
  return [
    "Madame, Monsieur,",
    `Sauf erreur ou omission de notre part, ${plusieurs ? "les factures suivantes restent" : "la facture suivante reste"} à ce jour en attente de règlement${objet} :`,
    `${liste}\nTotal : ${eur(total)}`,
    `Nous vous remercions de bien vouloir procéder à ${plusieurs ? "leur" : "son"} règlement dans les meilleurs délais.`,
    reglement,
    "Si votre règlement a été effectué entre-temps, merci de ne pas tenir compte de ce message.",
    signature,
  ].join("\n\n");
}
