import { chargerVisitesAPlanifier, MOIS } from "./visites-a-planifier";
import { cleSerie, seriesDe } from "./series-visite";
import { aujourdhuiReunion } from "./visites-excel";

type Client = Parameters<typeof chargerVisitesAPlanifier>[0];

export type LignePrevisionnel = {
  siteId: string;
  site: string;
  region: string;
  series: string[];
  types: string[];
  visites: string;
  semaines: string;
  dates: string;
  datesIso: string[];
  periode: string;
  confirme: boolean;
  equipements: string;
  tri: string;
};

export type Previsionnel = { annee: number; lignes: LignePrevisionnel[] };

const JOURS = ["dim.", "lun.", "mar.", "mer.", "jeu.", "ven.", "sam."];
const MOIS_LONGS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];

export function semaineIso(dateISO: string): number {
  const d = new Date(`${dateISO}T00:00:00Z`);
  const jour = (d.getUTCDay() + 6) % 7;
  d.setUTCDate(d.getUTCDate() - jour + 3);
  const premierJeudi = new Date(Date.UTC(d.getUTCFullYear(), 0, 4));
  return 1 + Math.round(((d.getTime() - premierJeudi.getTime()) / 86400000 - 3 + ((premierJeudi.getUTCDay() + 6) % 7)) / 7);
}

const s2 = (n: number) => `S${String(n).padStart(2, "0")}`;
const jourCourt = (iso: string) => {
  const d = new Date(`${iso}T00:00:00Z`);
  return `${JOURS[d.getUTCDay()]} ${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
};

function libelleDates(dates: string[]): string {
  const premier = dates[0];
  const dernier = dates[dates.length - 1];
  const annee = dernier.slice(0, 4);
  if (dates.length === 1) return `${jourCourt(premier)}/${annee}`;
  return `du ${jourCourt(premier)} au ${jourCourt(dernier)}/${annee} (${dates.length} jours)`;
}

function libelleSemaines(dates: string[]): string {
  const s = [...new Set(dates.map(semaineIso))].sort((a, b) => a - b);
  return s.length === 1 ? s2(s[0]) : `${s2(s[0])} – ${s2(s[s.length - 1])}`;
}

function libelleVisite(numero: number, total: number): string {
  return total === 1 ? "Visite annuelle" : `Visite ${numero}/${total}`;
}

function resumeGroupes(groupes: string[]): string {
  if (groupes.length <= 4) return groupes.join(", ");
  return `${groupes.slice(0, 4).join(", ")} et ${groupes.length - 4} autre${groupes.length - 4 > 1 ? "s" : ""}`;
}

export async function chargerPrevisionnel(supabase: Client, sites: { id: string; libelle: string; region?: string }[], annee: number): Promise<Previsionnel> {
  const siteIds = sites.map((s) => s.id);
  if (siteIds.length === 0) return { annee, lignes: [] };
  const libelle = new Map(sites.map((s) => [s.id, s.libelle]));
  const regions = new Map(sites.map((s) => [s.id, s.region ?? ""]));
  const auj = aujourdhuiReunion();
  const [visites, { data: creneaux }] = await Promise.all([
    chargerVisitesAPlanifier(supabase, annee, auj.mois, auj.annee, true, siteIds),
    supabase
      .from("creneaux_planning")
      .select("site_id, date, visite_numero, visite_total, autres_series")
      .in("site_id", siteIds)
      .eq("visite_annee", annee)
      .eq("annule", false)
      .is("devis_id", null)
      .not("visite_numero", "is", null)
      .order("date"),
  ]);

  const datesParSerie = new Map<string, Set<string>>();
  for (const c of creneaux ?? []) {
    for (const s of seriesDe(c)) {
      const cle = `${c.site_id}|${cleSerie(s)}`;
      datesParSerie.set(cle, (datesParSerie.get(cle) ?? new Set()).add(c.date));
    }
  }

  const groupesLignes = new Map<string, { siteId: string; visites: { numero: number; total: number }[]; dates: string[]; semaine: number | null; moisDebut: number; moisFin: number; groupes: Set<string>; types: Set<string> }>();
  for (const v of visites) {
    const dates = [...(datesParSerie.get(`${v.siteId}|${cleSerie(v)}`) ?? [])].sort();
    const cle = dates.length ? `${v.siteId}|d|${dates.join(",")}` : `${v.siteId}|p|${v.semaine ?? ""}|${v.moisDebut}|${v.moisFin}`;
    const g = groupesLignes.get(cle) ?? { siteId: v.siteId, visites: [], dates, semaine: v.semaine, moisDebut: v.moisDebut, moisFin: v.moisFin, groupes: new Set<string>(), types: new Set<string>() };
    g.visites.push({ numero: v.numero, total: v.total });
    for (const x of v.groupes) g.groupes.add(x);
    for (const x of v.types) g.types.add(x);
    groupesLignes.set(cle, g);
  }

  const lignes: LignePrevisionnel[] = [...groupesLignes.values()].map((g) => {
    const visitesTxt = g.visites
      .sort((a, b) => b.total - a.total || a.numero - b.numero)
      .map((x) => libelleVisite(x.numero, x.total))
      .join(" + ");
    const confirme = g.dates.length > 0;
    const periode = g.moisDebut === g.moisFin ? `${MOIS_LONGS[g.moisDebut - 1]} ${annee}` : `${MOIS[g.moisDebut - 1]} à ${MOIS[g.moisFin - 1]} ${annee}`;
    return {
      siteId: g.siteId,
      site: libelle.get(g.siteId) ?? "",
      region: regions.get(g.siteId) ?? "",
      series: g.visites.map((x) => `${x.total}-${x.numero}`),
      types: [...g.types].sort((a, b) => a.localeCompare(b, "fr")),
      visites: visitesTxt,
      semaines: confirme ? libelleSemaines(g.dates) : g.semaine ? s2(g.semaine) : "",
      dates: confirme ? libelleDates(g.dates) : `${periode} — date à confirmer`,
      datesIso: g.dates,
      periode,
      confirme,
      equipements: resumeGroupes(g.types.size ? [...g.types].sort((a, b) => a.localeCompare(b, "fr")) : [...g.groupes].sort((a, b) => a.localeCompare(b, "fr", { numeric: true }))),
      tri: confirme ? g.dates[0] : `${annee}-${String(g.moisDebut).padStart(2, "0")}-${g.semaine ? String(g.semaine).padStart(2, "0") : "99"}`,
    };
  });
  lignes.sort((a, b) => a.tri.localeCompare(b.tri) || a.site.localeCompare(b.site, "fr"));
  return { annee, lignes };
}
