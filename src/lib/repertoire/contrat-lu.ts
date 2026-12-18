import { z } from "zod";
import type { SiteInput } from "@/lib/validation/site";
import type { ReferenceHoraire } from "@/lib/gmao/types";
import { analyserReference } from "@/lib/gmao/suggestion-reference-horaire";

const texte = (description: string) => z.string().describe(`${description} Chaîne vide si absent.`);

export const EquipementLu = z.object({
  categorie: z
    .enum(["groupe_vrv", "unite_interieure_vrv", "split", "extracteur", "autre"])
    .describe("groupe_vrv = groupe extérieur VRV/DRV ; unite_interieure_vrv = unité intérieure raccordée à un VRV ; split = climatiseur individuel ; extracteur = ventilation, VMC, caisson d'extraction ; autre = tout le reste."),
  designation: texte("Désignation telle qu'écrite dans l'annexe."),
  marque: texte("Marque, en majuscules."),
  reference: texte("Référence / modèle exact."),
  forme: texte("Pour une unité intérieure ou un split : Cassette, Gainable, Murale, Console ou Plafonnier. Vide sinon."),
  puissance_kw: texte("Puissance frigorifique en kW avec un point décimal (ex. 1.7). Vide si absente."),
  debit_m3h: texte("Débit en m3/h pour un extracteur. Vide si absent."),
  localisation: texte("Localisation si écrite."),
  quantite: z.number().int().describe("Nombre d'appareils identiques sur cette ligne."),
  frequence_an: texte("Nombre de visites d'entretien par an pour cet appareil, si l'annexe des gammes le précise. Vide sinon."),
});

const CATEGORIES = ["groupe_vrv", "unite_interieure_vrv", "split", "extracteur", "autre"] as const;

export const GammeLue = z.object({
  titre: texte("Titre de la gamme technique tel qu'écrit (ex. « Unité Intérieure VRV », « Split-Système », « Ventilateur Extracteur / Insufflateur »)."),
  categorie: z.enum(CATEGORIES).describe("Type d'appareil concerné par cette gamme, mêmes catégories que les équipements."),
  periodicites_cochees: z
    .array(z.enum(["J", "H", "M", "T", "S", "A"]))
    .describe(
      "Colonnes de périodicité dans lesquelles au moins une opération de cette gamme est cochée d'un X. " +
        "Les colonnes sont en en-tête du tableau : J = journalière, H = hebdomadaire, M = mensuelle, T = trimestrielle, S = semestrielle, A = annuelle. " +
        "Regarde la position horizontale de chaque X sous les en-têtes de colonne.",
    ),
});

export const ContratInfosLues = z.object({
  client: texte("Raison sociale du client."),
  site: texte("Nom du site ou de l'établissement couvert (ex. « Etude Saint Pierre »)."),
  adresse: texte("Adresse de l'installation (numéro et voie)."),
  complement_adresse: texte("Complément d'adresse de l'installation (bâtiment, résidence, espace…)."),
  code_postal: texte("Code postal de l'installation."),
  commune: texte("Commune de l'installation."),
  representant: texte("Représentant du client signataire (nom et qualité). Vide si la ligne est vide."),
  tel_client: texte("Téléphone du client écrit dans le contrat. Vide si la ligne est vide."),
  email_client: texte("Email du client écrit dans le contrat. Vide si la ligne est vide."),
  numeros_contrat: z.array(z.string()).describe("Tous les numéros de contrat ou d'offre écrits dans le document, sans doublon, tels qu'écrits (ex. « 2026-018 », « 25-018 »)."),
  date_offre: texte("Date de l'offre ou du contrat au format AAAA-MM-JJ. Vide si absente."),
  date_prise_effet: texte("Date de prise d'effet au format AAAA-MM-JJ si elle est remplie. Vide si laissée en blanc."),
  date_fin: texte("Date de fin du contrat au format AAAA-MM-JJ si elle est écrite. Vide sinon."),
  duree: texte("Durée et reconduction, en une courte phrase (ex. « 1 an renouvelable par tacite reconduction »)."),
  montant_annuel_ht: texte("Redevance annuelle HT en euros, chiffres seuls avec un point décimal (ex. 4320). Vide si absente."),
  freq_facturation_an: texte("Nombre de factures par an (trimestrielle = 4, semestrielle = 2, mensuelle = 12, annuelle = 1). Vide si non précisé."),
  freq_entretien_an: texte("Nombre de visites d'entretien par an pour l'ensemble du contrat. Vide si non précisé."),
  delai_intervention: texte("Délai d'intervention en cas de panne (ex. « 48h »)."),
  astreinte: texte("Astreinte prévue ou non, en quelques mots."),
  taux_horaire_regie: texte("Taux horaire de main-d'œuvre hors contrat (régie) HT, chiffres seuls."),
  forfait_deplacement: texte("Forfait de déplacement HT, chiffres seuls."),
  conditions_paiement: texte("Conditions ou délai de paiement (ex. « 30 jours date de facture »)."),
  formule_revision: texte("Formule de révision des prix telle qu'écrite, sur une ligne."),
  date_indice_s: texte("Date (mois) de l'indice salaires de référence S° / So au format AAAA-MM-01. Vide si absente."),
  valeur_indice_s: texte("Valeur de l'indice salaires de référence S° / So, avec un point décimal."),
  date_indice_i: texte("Date (mois) de l'indice matériel/produits de référence I° / Io / CH° au format AAAA-MM-01. Vide si absente."),
  valeur_indice_i: texte("Valeur de l'indice matériel/produits de référence I° / Io / CH°, avec un point décimal."),
  signe_client: z.boolean().describe("Vrai seulement si une signature du client est visible."),
  remarques: z.array(z.string()).describe("Points à vérifier remarqués à la lecture : incohérences, cases laissées vides, montants ou dates contradictoires. Phrases courtes."),
});

export const AnnexesLues = z.object({
  equipements: z.array(EquipementLu).describe("Liste des appareils de l'annexe des installations (Annexe I)."),
  gammes: z.array(GammeLue).describe("Une entrée par gamme technique de l'annexe des opérations d'entretien (Annexe II)."),
});

export const ContratLu = ContratInfosLues.extend(AnnexesLues.shape);

export type ContratLuResultat = z.infer<typeof ContratLu>;
type EquipementLuResultat = z.infer<typeof EquipementLu>;
type GammeLueResultat = z.infer<typeof GammeLue>;

const VISITES_PAR_PERIODICITE: Record<string, number> = { J: 365, H: 52, M: 12, T: 4, S: 2, A: 1 };

export function frequenceDeLaGamme(g: GammeLueResultat): number {
  return Math.max(0, ...g.periodicites_cochees.map((p) => VISITES_PAR_PERIODICITE[p] ?? 0));
}

function frequencesParCategorie(lu: ContratLuResultat): Map<string, number> {
  const freqs = new Map<string, number>();
  for (const g of lu.gammes) {
    const f = frequenceDeLaGamme(g);
    if (f > 0) freqs.set(g.categorie, Math.max(freqs.get(g.categorie) ?? 0, f));
  }
  return freqs;
}

export type EquipementContrat = {
  inclus: boolean;
  nom: string;
  type_equipement_id: string;
  groupe: string;
  marque: string;
  reference: string;
  famille1: string;
  famille2: string;
  famille3: string;
  frequence: string;
  localisation: string;
};

export const TYPES_EQUIPEMENT_CONTRAT: { id: string; libelle: string }[] = [
  { id: "mod_uevrv", libelle: "Groupe extérieur VRV" },
  { id: "mod_uivrv", libelle: "Unité intérieure VRV" },
  { id: "mod_split", libelle: "Split" },
  { id: "mod_ext_ed_mono", libelle: "Extracteur direct mono" },
  { id: "mod_ext_ed", libelle: "Extracteur direct tri" },
  { id: "mod_ext_ec", libelle: "Extracteur courroie" },
  { id: "mod_cta_dd", libelle: "CTA détente directe" },
  { id: "mod_roof", libelle: "Roof-top" },
  { id: "mod_geg", libelle: "Groupe eau glacée" },
  { id: "mod_vceg", libelle: "Ventilo-convecteur" },
];

const kw = (v: string) => (v.trim() ? `${v.trim().replace(",", ".")} kW` : "");

function versEquipement(e: EquipementLuResultat, freqGamme: number | undefined, freqContrat: string): Omit<EquipementContrat, "nom"> & { prefixe: string } {
  const frequence = freqGamme ? String(freqGamme) : e.frequence_an.trim() || freqContrat;
  const base = { inclus: true, marque: e.marque.trim().toUpperCase(), reference: e.reference.trim(), localisation: e.localisation.trim(), frequence };
  if (e.categorie === "groupe_vrv") return { ...base, prefixe: "VRV", type_equipement_id: "mod_uevrv", groupe: "Production", famille1: "Groupe VRV", famille2: kw(e.puissance_kw), famille3: "" };
  if (e.categorie === "unite_interieure_vrv")
    return { ...base, prefixe: "UI", type_equipement_id: "mod_uivrv", groupe: "Unités intérieures", famille1: "Unité intérieure VRV", famille2: e.forme.trim(), famille3: kw(e.puissance_kw) };
  if (e.categorie === "split")
    return { ...base, prefixe: "SPLIT", type_equipement_id: "mod_split", groupe: "Split Autonome", famille1: "Split Autonome", famille2: e.forme.trim() || "Murale", famille3: kw(e.puissance_kw) };
  if (e.categorie === "extracteur") {
    const vmc = /vmc|double flux|rectilys/i.test(`${e.designation} ${e.reference}`);
    return {
      ...base,
      prefixe: vmc ? "VMC" : "EXT",
      type_equipement_id: "mod_ext_ed_mono",
      groupe: "Extraction",
      famille1: "Extracteur",
      famille2: "Entrainement Direct",
      famille3: e.debit_m3h.trim() ? `${e.debit_m3h.trim()} m3/h` : "",
    };
  }
  return { ...base, prefixe: "EQ", type_equipement_id: "", groupe: "", famille1: e.designation.trim(), famille2: "", famille3: "" };
}

export function equipementsDepuisContrat(lu: ContratLuResultat): EquipementContrat[] {
  const compteurs = new Map<string, number>();
  const lignes: EquipementContrat[] = [];
  const freqs = frequencesParCategorie(lu);
  for (const e of lu.equipements) {
    const { prefixe, ...eq } = versEquipement(e, freqs.get(e.categorie), lu.freq_entretien_an.trim());
    for (let i = 0; i < Math.max(1, Math.min(e.quantite || 1, 200)); i++) {
      const n = (compteurs.get(prefixe) ?? 0) + 1;
      compteurs.set(prefixe, n);
      lignes.push({ ...eq, nom: `${prefixe} ${String(n).padStart(2, "0")}` });
    }
  }
  return lignes;
}

const nombre = (v: string) => v.trim().replace(/\s/g, "").replace(",", ".").replace(/[^\d.]/g, "");

export function champsDepuisContrat(lu: ContratLuResultat): Partial<Record<keyof SiteInput, string>> {
  const numero = lu.numeros_contrat.find((n) => /^\d{4}-\d+/.test(n.trim())) ?? lu.numeros_contrat[0] ?? "";
  const champs: Partial<Record<keyof SiteInput, string>> = {
    nom: lu.client.trim().toUpperCase(),
    site: lu.site.trim(),
    adresse: lu.adresse.trim(),
    complement_adresse: lu.complement_adresse.trim(),
    code_postal: lu.code_postal.trim(),
    commune: lu.commune.trim(),
    reference_offre_ogs: numero.trim(),
    date_offre: lu.date_offre,
    date_prise_effet_contrat: lu.date_prise_effet,
    date_fin_contrat: lu.date_fin,
    duree_contrat: lu.duree.trim(),
    montant_contrat_av: nombre(lu.montant_annuel_ht),
    freq_factu_annuelle: nombre(lu.freq_facturation_an),
    freq_entretien_an: nombre(lu.freq_entretien_an),
    delai_intervention: lu.delai_intervention.trim(),
    taux_horaire_regie: nombre(lu.taux_horaire_regie),
    forfait_deplacement: nombre(lu.forfait_deplacement),
    conditions_paiement: lu.conditions_paiement.trim(),
    formule_revision_entretien: lu.formule_revision.trim(),
    formule_revision_depannage: lu.formule_revision.trim(),
    date_indice_s_prime: lu.date_indice_s,
    valeur_indice_s_prime: nombre(lu.valeur_indice_s),
    date_indice_ch_prime: lu.date_indice_i,
    valeur_indice_ch_prime: nombre(lu.valeur_indice_i),
    responsable_contrat: lu.representant.trim(),
    tel_fixe_responsable: lu.tel_client.trim(),
    courriel_responsable: lu.email_client.trim(),
  };
  return Object.fromEntries(Object.entries(champs).filter(([, v]) => v)) as Partial<Record<keyof SiteInput, string>>;
}

export type PointAVerifier = { texte: string; cle?: keyof SiteInput };

export function pointsAVerifier(lu: ContratLuResultat, equipements: EquipementContrat[]): PointAVerifier[] {
  const points: PointAVerifier[] = [];
  const manque = (cle: keyof SiteInput, libelle: string, v: string) => {
    if (!v.trim()) points.push({ texte: `${libelle} : absent du contrat, à saisir.`, cle });
  };
  manque("nom", "Client", lu.client);
  manque("site", "Nom du site", lu.site);
  manque("adresse", "Adresse de l'installation", lu.adresse);
  manque("date_prise_effet_contrat", "Date de prise d'effet", lu.date_prise_effet);
  manque("date_fin_contrat", "Date de fin de contrat", lu.date_fin);
  manque("montant_contrat_av", "Montant annuel", lu.montant_annuel_ht);
  manque("freq_factu_annuelle", "Fréquence de facturation", lu.freq_facturation_an);
  manque("freq_entretien_an", "Fréquence d'entretien", lu.freq_entretien_an);
  manque("responsable_contrat", "Représentant du client", lu.representant);
  manque("tel_fixe_responsable", "Téléphone du client", lu.tel_client);
  manque("courriel_responsable", "Email du client", lu.email_client);
  manque("valeur_indice_s_prime", "Indice S°", lu.valeur_indice_s);
  manque("valeur_indice_ch_prime", "Indice CH° / I°", lu.valeur_indice_i);
  if (!lu.signe_client) points.push({ texte: "Pas de signature du client visible sur ce fichier." });
  const numeros = [...new Set(lu.numeros_contrat.map((n) => n.trim()).filter(Boolean))];
  if (numeros.length > 1) points.push({ texte: `Plusieurs numéros de contrat dans le document : ${numeros.join(", ")}.`, cle: "reference_offre_ogs" });
  if (lu.astreinte.trim()) points.push({ texte: `Astreinte : ${lu.astreinte.trim()}.` });
  points.push({ texte: "Heures vendues : comparer au calcul ci-dessous, puis saisir celles du chiffrage.", cle: "nb_heures_vendues" });
  points.push({ texte: "Montant : à corriger s'il a été négocié.", cle: "montant_contrat_av" });
  points.push({ texte: "Adresse de facturation et interlocuteurs du site : à compléter.", cle: "adresse_facturation" });
  for (const g of lu.gammes) {
    const f = frequenceDeLaGamme(g);
    const cochees = Object.keys(VISITES_PAR_PERIODICITE).filter((p) => g.periodicites_cochees.some((c) => c === p));
    points.push({ texte: f ? `Gamme ${g.titre || g.categorie} : ${cochees.join(" + ")} coché → ${f}/an appliqué aux appareils de ce type.` : `Gamme ${g.titre || g.categorie} : aucune périodicité lue, fréquence à saisir.` });
  }
  const categoriesAvecGamme = new Set(lu.gammes.filter((g) => frequenceDeLaGamme(g) > 0).map((g) => g.categorie));
  const sansGamme = [...new Set(lu.equipements.filter((e) => !categoriesAvecGamme.has(e.categorie)).map((e) => e.designation.trim() || e.categorie))];
  if (lu.equipements.length && sansGamme.length) points.push({ texte: `Pas de gamme lue pour : ${sansGamme.join(", ")} — fréquence prise sur le contrat ou à saisir.` });
  if (equipements.length === 0) points.push({ texte: "Aucun équipement lu dans l'annexe." });
  else if (equipements.some((e) => !e.type_equipement_id)) points.push({ texte: "Certains équipements n'ont pas de type : choisis-le dans le tableau ou décoche-les." });
  for (const r of lu.remarques) if (r.trim()) points.push({ texte: r.trim() });
  return points;
}

export function champsEquipement(e: EquipementContrat): Record<string, string> {
  const champs: Record<string, string> = {
    marque: e.marque.trim(),
    [e.type_equipement_id === "mod_uevrv" ? "referenceUExt" : "referenceUInt"]: e.reference.trim(),
    puissance: /kW$/.test(e.famille3) ? e.famille3 : /kW$/.test(e.famille2) ? e.famille2 : "",
    typeEquipement1: e.famille1.trim(),
    typeEquipement2: e.famille2.trim(),
    typeEquipement3: e.famille3.trim(),
    freqEntretienAnnuelle: e.frequence.trim(),
  };
  return Object.fromEntries(Object.entries(champs).filter(([, v]) => v));
}

type TypeVisite = "an" | "sem" | "tri" | "men";

const VISITES: { type: TypeVisite; libelle: string; parAn: number; frequences: number[] }[] = [
  { type: "an", libelle: "Visite annuelle", parAn: 1, frequences: [1, 2, 4, 12] },
  { type: "sem", libelle: "Visite semestrielle", parAn: 1, frequences: [2, 4, 12] },
  { type: "tri", libelle: "Visite trimestrielle", parAn: 2, frequences: [4, 12] },
  { type: "men", libelle: "Visite mensuelle", parAn: 8, frequences: [12] },
];

export type LigneHeures = { libelle: string; parAn: number; nbAppareils: number; tech: number; assistant: number };
export type HeuresContrat = { visites: LigneHeures[]; totalTech: number; totalAssistant: number; sansReference: string[]; approchees: string[]; sansFrequence: string[] };

export function heuresContrat(lignes: EquipementContrat[], references: ReferenceHoraire[]): HeuresContrat {
  const visites: LigneHeures[] = VISITES.map((v) => ({ libelle: v.libelle, parAn: v.parAn, nbAppareils: 0, tech: 0, assistant: 0 }));
  const sansReference: string[] = [];
  const approchees: string[] = [];
  const sansFrequence: string[] = [];
  for (const e of lignes) {
    if (!e.inclus) continue;
    const freq = parseInt(e.frequence, 10);
    if (![1, 2, 4, 12].includes(freq)) {
      sansFrequence.push(e.nom);
      continue;
    }
    const { reference, approchee } = analyserReference(champsEquipement(e), references);
    if (!reference) {
      sansReference.push(`${e.nom} (${[e.famille1, e.famille2, e.famille3].filter(Boolean).join("-")})`);
      continue;
    }
    if (approchee) approchees.push(e.nom);
    VISITES.forEach((v, i) => {
      if (!v.frequences.includes(freq)) return;
      visites[i].nbAppareils++;
      visites[i].tech += Number(reference[`hrs_tech_${v.type}`] ?? 0);
      visites[i].assistant += Number(reference[`hrs_assistant_${v.type}`] ?? 0);
    });
  }
  const utiles = visites.filter((v) => v.nbAppareils > 0);
  return {
    visites: utiles,
    totalTech: utiles.reduce((t, v) => t + v.tech * v.parAn, 0),
    totalAssistant: utiles.reduce((t, v) => t + v.assistant * v.parAn, 0),
    sansReference,
    approchees,
    sansFrequence,
  };
}
