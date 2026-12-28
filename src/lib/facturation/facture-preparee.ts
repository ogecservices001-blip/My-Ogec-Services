import type { SupabaseClient } from "@supabase/supabase-js";
import type { Tables } from "@/lib/types";
import { labelPole } from "@/lib/bi/constants";
import { dureeEnHeures, parsePu, type Presta } from "@/lib/bi/format";
import { chargerTarifRegieDefaut, tauxDuBi } from "@/lib/facturation/tarif-regie";
import { pavesDuDevis } from "@/lib/devis/paves";
import { clesNonFacturees } from "@/lib/devis/facturation-partielle";
import { COLONNES_SITE_CONTRAT, forfaitVisite, periodicite, visitesParAn, type SiteContrat } from "@/lib/facturation/contrat-visite";
import {
  calculerPrixRevient,
  designationLigneClient,
  libelleRemise,
  montantLigneDevis,
  montantRemise,
  prixUniteLigne,
  remiseActive,
  remiseDuDevis,
  type CoutRevient,
  type LigneDevis,
} from "@/lib/devis/pricing";
import { numeroAffaireDuSite } from "@/lib/devis/numerotation";
import { formaterDate } from "@/lib/format";

/// Nombre de lignes que contient le modèle Excel de facture (lignes 27 à 43).
export const LIGNES_MAX_FACTURE = 17;
export const TVA_FACTURE = 0.085;

export type TypeFacture = "bi" | "devis";

export type LigneFacture = { quantite: string; designation: string; pu: string };

export type FacturePreparee = {
  numeroClient: string;
  contrat: string;
  numeroBi: string;
  devis: string;
  date: string;
  ordreService: string;
  tel: string;
  adresse: string[];
  titre: string;
  references: string[];
  lignes: LigneFacture[];
  reglement: string;
  nomFichier: string;
};

type SiteFacture = Pick<
  Tables<"sites">,
  | "id"
  | "nom"
  | "site"
  | "n_affaire"
  | "adresse"
  | "complement_adresse"
  | "code_postal"
  | "commune"
  | "adresse_facturation"
  | "complement_adresse_facturation"
  | "code_postal_facturation"
  | "commune_facturation"
  | "conditions_paiement"
  | "tel_fixe_interlocuteur_site"
  | "portable_interlocuteur_site"
  | "taux_horaire_regie"
  | "forfait_deplacement"
  | "montant_contrat_av"
  | "montant_contrat_av_revise"
  | "freq_entretien_an"
  | "freq_factu_annuelle"
>;

const COLONNES_SITE =
  "id, nom, site, n_affaire, adresse, complement_adresse, code_postal, commune, adresse_facturation, complement_adresse_facturation, code_postal_facturation, commune_facturation, conditions_paiement, tel_fixe_interlocuteur_site, portable_interlocuteur_site, taux_horaire_regie, forfait_deplacement, " + COLONNES_SITE_CONTRAT;

export function nombreFr(v: number): string {
  return String(Math.round(v * 100) / 100).replace(".", ",");
}

export function nombreDe(v: string): number | null {
  return parsePu(v.replace(/\s/g, ""));
}

export function montantLigneFacture(l: LigneFacture): number | null {
  const q = nombreDe(l.quantite);
  const pu = nombreDe(l.pu);
  return q !== null && pu !== null ? Math.round(q * pu * 100) / 100 : null;
}

export function totauxFacture(lignes: LigneFacture[]) {
  const ht = Math.round(lignes.reduce((t, l) => t + (montantLigneFacture(l) ?? 0), 0) * 100) / 100;
  const tva = Math.round(ht * TVA_FACTURE * 100) / 100;
  return { ht, tva, ttc: Math.round((ht + tva) * 100) / 100 };
}

function aujourdhuiIso(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Indian/Reunion" }).format(new Date());
}

export function adresseFacturation(s: SiteFacture): string[] {
  const facturation = [s.adresse_facturation, s.code_postal_facturation, s.commune_facturation].some((v) => v.trim());
  const complement = s.complement_adresse_facturation.split(" – ").map((l) => l.trim()).filter(Boolean);
  const lignes = facturation
    ? [
        ...(complement.length > 0 ? complement : [s.nom]),
        s.adresse_facturation,
        [s.code_postal_facturation, s.commune_facturation].filter((v) => v.trim()).join(" "),
      ]
    : [s.nom, s.complement_adresse, s.adresse, [s.code_postal, s.commune].filter((v) => v.trim()).join(" ")];
  const remplies = lignes.map((l) => l.trim()).filter(Boolean);
  return [...remplies, "", "", "", "", ""].slice(0, 5);
}

function completer(valeurs: string[], n: number): string[] {
  return [...valeurs.filter(Boolean), ...Array(n).fill("")].slice(0, n);
}

function numeroClient(pole: string, nAffaire: string): string {
  const num = numeroAffaireDuSite(nAffaire);
  return num ? `OS${pole}-${String(num.client).padStart(3, "0")}` : "";
}

function nomFichier(pole: string, nAffaire: string): string {
  const num = numeroAffaireDuSite(nAffaire);
  const annee = aujourdhuiIso().slice(2, 4);
  return num
    ? `F-${annee}-XXX-${String(num.client).padStart(3, "0")}-${String(num.site).padStart(2, "0")}-${pole}.xlsx`
    : `F-${annee}-XXX.xlsx`;
}

const telDuSite = (s: SiteFacture) => s.tel_fixe_interlocuteur_site || s.portable_interlocuteur_site;

async function chargerSite(supabase: SupabaseClient<any>, siteId: string | null): Promise<SiteFacture | null> { // eslint-disable-line @typescript-eslint/no-explicit-any
  if (!siteId) return null;
  const { data } = await supabase.from("sites").select(COLONNES_SITE).eq("id", siteId).maybeSingle();
  return (data as SiteFacture | null) ?? null;
}

type BiFacture = {
  id: string;
  numero: string;
  pole: string;
  client_nom: string;
  site: string;
  site_id: string | null;
  date_intervention: string;
  equipement_nom: string;
  temps_passe: string;
  nombre_deplacements: number;
  prestas: unknown;
  interventions_supplementaires: unknown;
  taux_horaire_facture: string | null;
  forfait_deplacement_facture: string | null;
  classement: string;
  visite_numero: number | null;
  visite_total: number | null;
  visite_annee: number | null;
};

const COLONNES_BI =
  "id, numero, pole, client_nom, site, site_id, date_intervention, equipement_nom, temps_passe, nombre_deplacements, prestas, interventions_supplementaires, taux_horaire_facture, forfait_deplacement_facture, classement, visite_numero, visite_total, visite_annee";

const estContrat = (b: BiFacture) => b.classement === "maintenance";

function lignesDuBi(b: BiFacture, taux: { taux_horaire_regie: string; forfait_deplacement: string }, site?: SiteFacture): LigneFacture[] {
  if (estContrat(b)) {
    const forfait = site ? forfaitVisite(site as SiteContrat, b.visite_total) : null;
    return [{ quantite: "1", designation: `Forfait Entretien selon contrat (${site?.site || b.site})`, pu: forfait !== null ? nombreFr(forfait) : "" }];
  }
  const lignes: LigneFacture[] = [];
  const heures = dureeEnHeures(b.temps_passe);
  if (heures) lignes.push({ quantite: nombreFr(heures), designation: "Main d'œuvre", pu: taux.taux_horaire_regie });
  if (b.nombre_deplacements > 0) lignes.push({ quantite: String(b.nombre_deplacements), designation: "Déplacement", pu: taux.forfait_deplacement });
  const prestas = [
    ...((b.prestas as Presta[] | null) ?? []),
    ...((b.interventions_supplementaires as { prestas?: Presta[] }[] | null) ?? []).flatMap((i) => i.prestas ?? []),
  ].filter((p) => p.designation.trim());
  for (const p of prestas) lignes.push({ quantite: p.quantite, designation: p.designation, pu: p.pu ?? "" });
  return lignes;
}

const numeroCourtBi = (numero: string) => numero.replace(/^BI-/, "");

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function preparerDepuisBis(supabase: SupabaseClient<any>, ids: string[]): Promise<FacturePreparee | null> {
  const { data } = await supabase.from("bons_intervention").select(COLONNES_BI).in("id", ids);
  const bis = ((data ?? []) as BiFacture[]).sort((a, b) => a.numero.localeCompare(b.numero));
  if (bis.length === 0 || bis.length !== ids.length) return null;
  const premier = bis[0];
  const sitesIds = [...new Set(bis.map((b) => b.site_id).filter((x): x is string => Boolean(x)))];
  const [sites, defaut] = await Promise.all([Promise.all(sitesIds.map((id) => chargerSite(supabase, id))), chargerTarifRegieDefaut(supabase)]);
  const siteParId = new Map(sites.filter((x): x is SiteFacture => Boolean(x)).map((x) => [x.id, x]));
  const s = premier.site_id ? (siteParId.get(premier.site_id) ?? null) : null;
  const groupee = bis.length > 1;
  const poles = [...new Set(bis.map((b) => b.pole))];

  const lignes: LigneFacture[] = [];
  for (const b of bis) {
    const siteBi = b.site_id ? siteParId.get(b.site_id) : undefined;
    if (groupee) {
      const titre = [`B.I n°${numeroCourtBi(b.numero)} du ${formaterDate(b.date_intervention)}`, siteBi?.site ?? b.site, b.equipement_nom].filter(Boolean).join(" – ");
      lignes.push({ quantite: "", designation: titre, pu: "" });
    }
    lignes.push(...lignesDuBi(b, tauxDuBi(b, siteBi, defaut), siteBi));
  }

  const sitesDifferents = sitesIds.length > 1;
  const contratSeul = !groupee && estContrat(premier);
  const titre = groupee
    ? [sitesDifferents ? premier.client_nom : (s?.site ?? premier.site), poles.length === 1 ? labelPole(premier.pole) : "Interventions"].filter(Boolean).join(" - ")
    : contratSeul
      ? [s?.site ?? premier.site, `Entretien ${periodicite(s ? visitesParAn(s as SiteContrat, premier.visite_total) : premier.visite_total ?? 0)} de la Climatisation`].join(" - ")
      : [s?.site ?? premier.site, labelPole(premier.pole)].filter(Boolean).join(" - ");
  const references = groupee
    ? completer([`${bis.length} bons d'intervention`], 3)
    : contratSeul
      ? completer([
          `B.I n°${numeroCourtBi(premier.numero)} du ${formaterDate(premier.date_intervention)}`,
          premier.visite_numero && premier.visite_total ? `Visite ${premier.visite_numero}/${premier.visite_total}${premier.visite_annee ? ` – ${premier.visite_annee}` : ""}` : "",
        ], 3)
      : completer([`B.I n°${numeroCourtBi(premier.numero)} du ${formaterDate(premier.date_intervention)}`, premier.equipement_nom ? `Équipement : ${premier.equipement_nom}` : ""], 3);

  return {
    numeroClient: s ? numeroClient(premier.pole, s.n_affaire) : "",
    contrat: "",
    numeroBi: groupee ? "Voir détail" : numeroCourtBi(premier.numero),
    devis: "",
    date: aujourdhuiIso(),
    ordreService: "",
    tel: s ? telDuSite(s) : "",
    adresse: s ? adresseFacturation(s) : completer([premier.client_nom], 5),
    titre,
    references,
    lignes,
    reglement: s?.conditions_paiement.trim() || "Règlement à 30 jours",
    nomFichier: s ? nomFichier(poles.length === 1 ? premier.pole : "00", s.n_affaire) : "Facture.xlsx",
  };
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function preparerDepuisDevis(supabase: SupabaseClient<any>, id: string): Promise<FacturePreparee | null> {
  const { data: d } = await supabase.from("devis").select("*").eq("id", id).maybeSingle();
  if (!d) return null;
  const s = await chargerSite(supabase, d.site_id);

  const exclues = new Set(d.facturation_partielle ? clesNonFacturees(d.lignes_non_facturees) : []);
  const tousPaves = pavesDuDevis(d);
  const prix = calculerPrixRevient(
    tousPaves.flatMap((p) => p.lignes.filter((l) => l.designation.trim())),
    d.cout_revient as unknown as CoutRevient,
  );
  const paves = tousPaves
    .map((p, pi) => ({ ...p, lignes: p.lignes.filter((l, li) => l.designation.trim() && !exclues.has(`${pi}-${li}`)) }))
    .filter((p) => p.lignes.length > 0);
  const toutes = paves.flatMap((p) => p.lignes);
  const pu = (l: LigneDevis) => prixUniteLigne(l, prix.coefficientVente, prix.tauxHoraire);

  const lignes: LigneFacture[] = [];
  for (const p of paves) {
    if (paves.length > 1) {
      const entete = [p.equipementNom.split(" — ")[0].trim(), p.localisation.trim(), p.libelle.trim()].filter(Boolean).join(" — ");
      if (entete) lignes.push({ quantite: "", designation: entete, pu: "" });
    }
    for (const l of p.lignes) {
      const prixUnite = l.quantite.trim() ? pu(l) : null;
      lignes.push({
        quantite: l.quantite.trim(),
        designation: designationLigneClient(l),
        pu: prixUnite !== null ? nombreFr(prixUnite) : "",
      });
    }
  }
  const remise = remiseDuDevis(d);
  if (remiseActive(remise)) {
    const total = toutes.reduce((t, l) => t + (montantLigneDevis(l, prix.coefficientVente, prix.tauxHoraire) ?? 0), 0);
    lignes.push({ quantite: "1", designation: libelleRemise(remise) || "Remise", pu: nombreFr(-montantRemise(total, remise)) });
  }

  const pole = d.nature || d.numero.split("-").pop() || "";
  const commande = d.reference_client.trim()
    ? `Votre commande n°${d.reference_client.trim()}${d.date_commande_client ? ` du ${formaterDate(d.date_commande_client)}` : ""}`
    : "";
  return {
    numeroClient: s ? numeroClient(pole, s.n_affaire) : "",
    contrat: "",
    numeroBi: "",
    devis: d.numero,
    date: aujourdhuiIso(),
    ordreService: d.reference_client,
    tel: s ? telDuSite(s) : "",
    adresse: s ? adresseFacturation(s) : completer([], 5),
    titre: [s?.site, d.libelle].filter(Boolean).join(" - "),
    references: completer([`Devis n°${d.numero}${d.date_devis ? ` du ${formaterDate(d.date_devis)}` : ""}`, commande], 3),
    lignes,
    reglement: s?.conditions_paiement.trim() || "Règlement à 30 jours",
    nomFichier: s ? nomFichier(pole, s.n_affaire) : "Facture.xlsx",
  };
}

export async function preparerDepuisRegistre(
  supabase: SupabaseClient<any>, // eslint-disable-line @typescript-eslint/no-explicit-any
  f: { site_id: string | null; pole: string; client_nom: string; site_nom: string; libelle: string; montant_ht: number; type: string; facture_origine_numero: string; date_facture: string },
): Promise<FacturePreparee> {
  const s = await chargerSite(supabase, f.site_id);
  const avoir = f.type === "avoir";
  return {
    numeroClient: s ? numeroClient(f.pole, s.n_affaire) : "",
    contrat: "",
    numeroBi: "",
    devis: "",
    date: f.date_facture,
    ordreService: "",
    tel: s ? telDuSite(s) : "",
    adresse: s ? adresseFacturation(s) : completer([f.client_nom], 5),
    titre: [s?.site ?? f.site_nom, labelPole(f.pole)].filter(Boolean).join(" - "),
    references: completer([avoir && f.facture_origine_numero ? `Avoir sur la facture n° ${f.facture_origine_numero}` : ""], 3),
    lignes: [{ quantite: avoir ? "-1" : "1", designation: f.libelle || (avoir ? "Avoir" : "Prestation"), pu: nombreFr(Math.abs(Number(f.montant_ht))) }],
    reglement: s?.conditions_paiement.trim() || "Règlement à 30 jours",
    nomFichier: "",
  };
}

export type ObjetFacture = { type: TypeFacture; id: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/// « bi:uuid,bi:uuid » → objets triés, sans doublon. Une facture groupée ne
/// contient que des BI ; un devis se facture seul.
export function lireObjets(texte: string | undefined): ObjetFacture[] | null {
  const objets = [...new Set((texte ?? "").split(",").map((x) => x.trim()).filter(Boolean))].map((x) => {
    const [type, id] = x.split(":");
    return { type: type as TypeFacture, id };
  });
  if (objets.length === 0) return null;
  if (objets.some((o) => (o.type !== "bi" && o.type !== "devis") || !UUID.test(o.id ?? ""))) return null;
  if (objets.length > 1 && objets.some((o) => o.type !== "bi")) return null;
  return objets.sort((a, b) => a.id.localeCompare(b.id));
}

export const cleObjets = (objets: ObjetFacture[]) => objets.map((o) => `${o.type}:${o.id}`).join(",");

export async function preparerFacture(
  supabase: SupabaseClient<any>, // eslint-disable-line @typescript-eslint/no-explicit-any
  objets: ObjetFacture[],
): Promise<FacturePreparee | null> {
  if (objets.length === 1 && objets[0].type === "devis") return preparerDepuisDevis(supabase, objets[0].id);
  return preparerDepuisBis(supabase, objets.map((o) => o.id));
}

export function factureValide(v: unknown): v is FacturePreparee {
  const f = v as FacturePreparee | null;
  return Boolean(f && Array.isArray(f.lignes) && Array.isArray(f.adresse) && Array.isArray(f.references));
}
