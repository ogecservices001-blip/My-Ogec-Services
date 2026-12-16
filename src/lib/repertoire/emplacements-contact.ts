import { telLocal } from "@/lib/format";

export type EmplacementContact =
  | "site1"
  | "site2"
  | "site3"
  | "site4"
  | "responsable"
  | "facturation"
  | "tiers"
  | "tiers2"
  | "tiers3"
  | "tiers4"
  | "tiers5";

export type ContactSite = { nom: string; fixe: string; portable: string; courriel: string };

/// Colonnes de la table sites pour chaque emplacement de contact : nom,
/// téléphone fixe, portable, courriel.
export const EMPLACEMENTS_CONTACT: {
  valeur: EmplacementContact;
  libelle: string;
  colonnes: [string, string, string, string];
  colonneRole?: string;
}[] = [
  {
    valeur: "site1",
    libelle: "Interlocuteur site 1",
    colonnes: ["interlocuteur_site", "tel_fixe_interlocuteur_site", "portable_interlocuteur_site", "courriel_interlocuteur_site"],
  },
  ...[2, 3, 4].map((n) => ({
    valeur: `site${n}` as EmplacementContact,
    libelle: `Interlocuteur site ${n}`,
    colonnes: [
      `interlocuteur_site_${n}`,
      `tel_fixe_interlocuteur_site_${n}`,
      `portable_interlocuteur_site_${n}`,
      `courriel_interlocuteur_site_${n}`,
    ] as [string, string, string, string],
  })),
  {
    valeur: "responsable",
    libelle: "Responsable contrat",
    colonnes: ["responsable_contrat", "tel_fixe_responsable", "portable_responsable", "courriel_responsable"],
  },
  {
    valeur: "facturation",
    libelle: "Facturation",
    colonnes: [
      "interlocuteur_facturation",
      "tel_fixe_interlocuteur_facturation",
      "portable_interlocuteur_facturation",
      "courriel_interlocuteur_facturation",
    ],
  },
  {
    valeur: "tiers",
    libelle: "Tiers 1",
    colonnes: ["interlocuteur_tiers", "tel_fixe_tiers", "portable_tiers", "courriel_tiers"],
    colonneRole: "qualite_tiers",
  },
  ...[2, 3, 4, 5].map((n) => ({
    valeur: `tiers${n}` as EmplacementContact,
    libelle: `Tiers ${n}`,
    colonnes: [`interlocuteur_tiers_${n}`, `tel_fixe_tiers_${n}`, `portable_tiers_${n}`, `courriel_tiers_${n}`] as [
      string,
      string,
      string,
      string,
    ],
    colonneRole: `qualite_tiers_${n}`,
  })),
];

export function colonneQualiteContact(emplacement: string): string | null {
  if (emplacement === "site1") return "qualite_interlocuteur_site";
  const m = /^site([234])$/.exec(emplacement);
  return m ? `qualite_interlocuteur_site_${m[1]}` : null;
}

/// Libellé d'un emplacement, complété du rôle saisi (« Tiers 2 (Syndic) »).
export function libelleEmplacement(site: Record<string, unknown>, e: (typeof EMPLACEMENTS_CONTACT)[number]): string {
  const role = e.colonneRole ? String(site[e.colonneRole] ?? "").trim() : "";
  return role ? `${e.libelle} (${role})` : e.libelle;
}

export function contactDeLEmplacement(site: Record<string, unknown>, emplacement: EmplacementContact): ContactSite {
  const e = EMPLACEMENTS_CONTACT.find((x) => x.valeur === emplacement)!;
  const [nom, fixe, portable, courriel] = e.colonnes.map((c) => String(site[c] ?? "").trim());
  return { nom, fixe, portable, courriel };
}

export function contactVide(c: ContactSite): boolean {
  return !c.nom && !c.fixe && !c.portable && !c.courriel;
}

/// Numéro rangé au format des fiches : « 0692 00 33 00 ».
export function telephoneContact(numero: string): string {
  const local = telLocal(numero.trim());
  const chiffres = local.replace(/\D/g, "");
  const groupes = /^(0\d{3})(\d{2})(\d{2})(\d{2})$/.exec(chiffres);
  return groupes ? groupes.slice(1).join(" ") : local;
}
