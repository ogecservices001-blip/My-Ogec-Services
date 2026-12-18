import ExcelJS from "exceljs";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { ChampsEnTeteEquipement, ReferenceHoraire } from "@/lib/gmao/types";
import { analyserReference } from "@/lib/gmao/suggestion-reference-horaire";
import { calculerHeuresVisite } from "@/lib/gmao/calcul-heures-visite";
import { finaliserFeuille } from "@/lib/excel-export";
import { valeurSimpleCellule } from "@/lib/excel-import";
import { recupererToutesLesLignes } from "@/lib/supabase/pagination";
import { datesPassageVisite } from "./repartition";
import { cleSerie, memesSeries, seriesDe, type Serie } from "./series-visite";
import { chargerVisitesAPlanifier, LIBELLE_ORIGINE, MOIS, type EtatVisite, type LigneVisiteAPlanifier } from "./visites-a-planifier";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Client = SupabaseClient<any>;

export function aujourdhuiReunion(): { jour: string; annee: number; mois: number } {
  const jour = new Intl.DateTimeFormat("en-CA", { timeZone: "Indian/Reunion" }).format(new Date());
  return { jour, annee: Number(jour.slice(0, 4)), mois: Number(jour.slice(5, 7)) };
}

const LIBELLE_ETAT: Record<EtatVisite, string> = { retard: "En retard", ce_mois: "À placer maintenant", a_venir: "À venir", commencee: "Commencée" };
const ENTETES = ["N° affaire", "Client", "Site", "Année", "Visite", "Visites par an", "Mois début", "Mois fin", "Semaine prévue", "État", "Heures de la visite", "Heures déjà posées", "Reste à programmer", "Origine de la période"];
const ENTETES_APPAREILS = [
  "N° affaire", "Client", "Site", "Année", "Visite", "Visites par an", "Mois début", "Mois fin",
  "N° équipement", "Équipement", "Groupe", "Localisation", "Type 1", "Type 2", "Type 3", "Marque", "Référence U. int.", "Référence U. ext.",
  "Fréquence par an", "Heures Tech", "Heures Assistant", "Heures total", "Date interv. prévue", "Déjà fait",
];
const arrondi = (n: number) => Math.round(n * 100) / 100;

/// Classeur de l'écran « Visites à planifier » : une feuille par visite
/// (seules les périodes se réimportent) et une feuille des appareils de ces
/// visites, en consultation.
export async function construireClasseurVisites(supabase: Client, annee: number, filtre: { client?: string; site?: string }): Promise<ExcelJS.Workbook> {
  const auj = aujourdhuiReunion();
  const lignes = (await chargerVisitesAPlanifier(supabase, annee, auj.mois, auj.annee)).filter((l) =>
    filtre.site ? `${l.client}|${l.site}` === filtre.site : !filtre.client || l.client === filtre.client,
  );

  const workbook = new ExcelJS.Workbook();
  const visites = workbook.addWorksheet("Visites", { views: [{ state: "frozen", ySplit: 1 }] });
  visites.addRow(ENTETES).font = { bold: true };
  for (const col of [7, 8, 9]) visites.getRow(1).getCell(col).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFC6EFCE" } };
  for (const l of lignes) {
    visites.addRow([
      l.nAffaire, l.client, l.site, l.annee, l.numero, l.total, MOIS[l.moisDebut - 1], MOIS[l.moisFin - 1], l.semaine ?? "", LIBELLE_ETAT[l.etat],
      l.heures, l.heuresProgrammees, arrondi(Math.max(0, l.heures - l.heuresProgrammees)), LIBELLE_ORIGINE[l.origine],
    ]);
  }

  const appareils = workbook.addWorksheet("Appareils (consultation)", { views: [{ state: "frozen", ySplit: 1 }] });
  appareils.addRow(ENTETES_APPAREILS).font = { bold: true };
  const parSite = new Map<string, LigneVisiteAPlanifier[]>();
  for (const l of lignes) parSite.set(l.siteId, [...(parSite.get(l.siteId) ?? []), l]);

  const [equipements, { data: refs }, faites, { data: creneaux }] = await Promise.all([
    recupererToutesLesLignes<{ id: string; site_id: string; nom: string; groupe: string; numero_equipement: string; localisation: string; champs_en_tete: ChampsEnTeteEquipement | null }>((d, f) =>
      supabase.from("equipements").select("id, site_id, nom, groupe, numero_equipement, localisation, champs_en_tete").eq("hors_contrat", false).order("id").range(d, f),
    ),
    supabase.from("references_horaires").select("*"),
    recupererToutesLesLignes<{ equipement_id: string; visite_numero: number }>((d, f) =>
      supabase.from("visites_entretien").select("equipement_id, visite_numero").eq("annee", annee).order("id").range(d, f),
    ),
    supabase.from("creneaux_planning").select("site_id, visite_numero, visite_total, autres_series").eq("visite_annee", annee).eq("annule", false).is("devis_id", null),
  ]);
  const references = (refs ?? []) as ReferenceHoraire[];
  const dejaFait = new Set(faites.map((f) => `${f.equipement_id}|${f.visite_numero}`));

  // Dates de passage des visites déjà en partie planifiées.
  const dates = new Map<string, string>();
  const interventions: { siteId: string; series: Serie[] }[] = [];
  for (const c of creneaux ?? []) {
    const series = seriesDe(c);
    const siteId = c.site_id as string | null;
    if (!siteId || series.length === 0 || !parSite.has(siteId)) continue;
    if (!interventions.some((i) => i.siteId === siteId && memesSeries(i.series, series))) interventions.push({ siteId, series });
  }
  for (const i of interventions) {
    for (const [id, date] of await datesPassageVisite(supabase, i.siteId, annee, i.series)) {
      for (const s of i.series) if (!dates.has(`${id}|${cleSerie(s)}`)) dates.set(`${id}|${cleSerie(s)}`, date);
    }
  }

  const eqParSite = new Map<string, typeof equipements>();
  for (const e of equipements) eqParSite.set(e.site_id, [...(eqParSite.get(e.site_id) ?? []), e]);
  const texte = (c: ChampsEnTeteEquipement, cle: string) => (typeof c[cle] === "string" ? (c[cle] as string) : "");
  for (const [siteId, visitesSite] of parSite) {
    const parc = (eqParSite.get(siteId) ?? []).map((e) => {
      const champs = e.champs_en_tete ?? {};
      return { ...e, champs, freq: parseInt(texte(champs, "freqEntretienAnnuelle"), 10), reference: analyserReference(champs, references).reference };
    });
    parc.sort((a, b) => a.groupe.localeCompare(b.groupe, "fr", { numeric: true }) || a.numero_equipement.localeCompare(b.numero_equipement, "fr", { numeric: true }));
    for (const l of visitesSite) {
      for (const e of parc) {
        if (e.freq !== l.total) continue;
        const h = e.reference ? calculerHeuresVisite(e.freq, l.numero, e.reference) : null;
        const tech = h ? Number(h.heuresTech) || 0 : "";
        const assistant = h ? Number(h.heuresAssistant) || 0 : "";
        const date = dates.get(`${e.id}|${cleSerie(l)}`);
        appareils.addRow([
          l.nAffaire, l.client, l.site, l.annee, l.numero, l.total, MOIS[l.moisDebut - 1], MOIS[l.moisFin - 1],
          e.numero_equipement, e.nom, e.groupe, e.localisation, texte(e.champs, "typeEquipement1"), texte(e.champs, "typeEquipement2"), texte(e.champs, "typeEquipement3"),
          texte(e.champs, "marque"), texte(e.champs, "referenceUInt"), texte(e.champs, "referenceUExt"), e.freq,
          tech, assistant, h ? arrondi(Number(tech) + Number(assistant)) : "",
          date ? date.split("-").reverse().join("/") : "", dejaFait.has(`${e.id}|${l.numero}`) ? "Oui" : "Non",
        ]);
      }
    }
  }
  finaliserFeuille(visites);
  finaliserFeuille(appareils);
  return workbook;
}

export type PeriodeImport = { siteId: string; numero: number; total: number; moisDebut: number; moisFin: number; semaine?: number | null };
export type ChangementPeriode = PeriodeImport & { libelle: string; avant: string; apres: string };
export type ApercuPeriodes = { changements: ChangementPeriode[]; inchangees: number; refus: string[] };

const normaliser = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\s+/g, " ").trim().toLowerCase();
const PREFIXES = ["janv", "fev", "mars", "avr", "mai", "juin", "juil", "aou", "sept", "oct", "nov", "dec"];

/// « janv. », « janvier » ou 1 → 1 ; null si ce n'est pas un mois.
export function lireMois(v: unknown): number | null {
  const t = normaliser(String(v ?? ""));
  if (/^\d{1,2}$/.test(t)) return Number(t) >= 1 && Number(t) <= 12 ? Number(t) : null;
  const i = PREFIXES.findIndex((p) => t.startsWith(p));
  return i >= 0 ? i + 1 : null;
}

/// Compare les périodes du fichier à celles de l'appli. Ne modifie rien.
export async function analyserClasseurVisites(supabase: Client, contenu: ArrayBuffer, annee: number): Promise<ApercuPeriodes | { erreur: string }> {
  const workbook = new ExcelJS.Workbook();
  try {
    await workbook.xlsx.load(contenu);
  } catch {
    return { erreur: "Fichier illisible : un .xlsx est attendu." };
  }
  const feuille = workbook.getWorksheet("Visites") ?? workbook.worksheets[0];
  if (!feuille) return { erreur: "Classeur vide." };
  const colonnes = new Map<string, number>();
  feuille.getRow(1).eachCell((cell, i) => colonnes.set(normaliser(String(valeurSimpleCellule(cell.value) ?? "")), i));
  const manquantes = ["N° affaire", "Client", "Site", "Année", "Visite", "Visites par an", "Mois début", "Mois fin"].filter((t) => !colonnes.has(normaliser(t)));
  if (manquantes.length) return { erreur: `Colonnes manquantes : ${manquantes.join(", ")}. Pars du fichier exporté depuis cet écran.` };

  const auj = aujourdhuiReunion();
  const visites = await chargerVisitesAPlanifier(supabase, annee, auj.mois, auj.annee, true);
  const mois = (d: number, f: number, s: number | null) => `${d === f ? MOIS[d - 1] : `${MOIS[d - 1]} → ${MOIS[f - 1]}`}${s ? ` · S${s}` : ""}`;
  const avecSemaine = colonnes.has(normaliser("Semaine prévue"));

  const changements: ChangementPeriode[] = [];
  const refus: string[] = [];
  const vues = new Set<string>();
  let inchangees = 0;
  for (let n = 2; n <= feuille.rowCount; n++) {
    const lire = (t: string) => String(valeurSimpleCellule(feuille.getRow(n).getCell(colonnes.get(normaliser(t))!).value) ?? "").trim();
    const [affaire, client, site] = [lire("N° affaire"), lire("Client"), lire("Site")];
    if (!affaire && !client && !site) continue;
    const numero = Number(lire("Visite"));
    const total = Number(lire("Visites par an"));
    const nom = `Ligne ${n} — ${affaire} ${client} ${site}, visite ${lire("Visite")} de ${lire("Visites par an")}`;
    if (Number(lire("Année")) !== annee) {
      refus.push(`${nom} : année ${lire("Année") || "vide"}, l'écran est sur ${annee}.`);
      continue;
    }
    let trouvees = visites.filter((v) => v.nAffaire.trim() === affaire && v.numero === numero && v.total === total);
    if (trouvees.length > 1) trouvees = trouvees.filter((v) => normaliser(v.client) === normaliser(client) && normaliser(v.site) === normaliser(site));
    if (trouvees.length !== 1) {
      refus.push(`${nom} : ${trouvees.length === 0 ? "visite introuvable dans l'appli" : "plusieurs sites ont ce n° d'affaire"}.`);
      continue;
    }
    const v = trouvees[0];
    const cle = `${v.siteId}|${cleSerie(v)}`;
    if (vues.has(cle)) {
      refus.push(`${nom} : cette visite est déjà plus haut dans le fichier.`);
      continue;
    }
    vues.add(cle);
    const debut = lireMois(lire("Mois début"));
    const fin = lireMois(lire("Mois fin"));
    if (debut === null || fin === null) {
      refus.push(`${nom} : mois « ${lire("Mois début")} » → « ${lire("Mois fin")} » non reconnu.`);
      continue;
    }
    if (fin < debut) {
      refus.push(`${nom} : le mois de fin est avant le mois de début.`);
      continue;
    }
    const brutSemaine = avecSemaine ? lire("Semaine prévue").replace(/^s/i, "").trim() : "";
    const semaine = avecSemaine ? (brutSemaine ? Number(brutSemaine) : null) : v.semaine;
    if (semaine !== null && (!Number.isInteger(semaine) || semaine < 1 || semaine > 53)) {
      refus.push(`${nom} : semaine « ${lire("Semaine prévue")} » non reconnue (1 à 53).`);
      continue;
    }
    if (debut === v.moisDebut && fin === v.moisFin && semaine === v.semaine) {
      inchangees += 1;
      continue;
    }
    changements.push({
      siteId: v.siteId, numero, total, moisDebut: debut, moisFin: fin, semaine,
      libelle: `${v.client} — ${v.site}, visite ${numero} de ${total}`,
      avant: mois(v.moisDebut, v.moisFin, v.semaine), apres: mois(debut, fin, semaine),
    });
  }
  return { changements, inchangees, refus };
}
