import { chargerVisitesAPlanifier } from "@/lib/planning/visites-a-planifier";
import { cleSerie, seriesDe } from "@/lib/planning/series-visite";
import { aujourdhuiReunion } from "@/lib/planning/visites-excel";

type Client = Parameters<typeof chargerVisitesAPlanifier>[0];

export type ModeEcheances = "effet" | "visites" | "calendrier";

export const MODES_ECHEANCES: { valeur: ModeEcheances; libelle: string; detail: string }[] = [
  { valeur: "effet", libelle: "Date de prise d'effet", detail: "1re échéance au mois de prise d'effet du contrat, puis tous les 12/F mois" },
  { valeur: "visites", libelle: "Mois des visites", detail: "une échéance au mois de chaque passage d'entretien (date au planning, sinon mois prévu)" },
  { valeur: "calendrier", libelle: "Calendrier fixe", detail: "2/an : janvier et juillet · 4/an : janvier, avril, juillet, octobre…" },
];

export function lireMode(v: string | undefined | null): ModeEcheances {
  return v === "visites" || v === "calendrier" ? v : "effet";
}

export type LignePrevFacturation = {
  siteId: string;
  nAffaire: string;
  client: string;
  site: string;
  montant: number;
  frequence: number;
  echeances: number;
  mois: number[];
  total: number;
  remarque: string;
};

export type ContratACompleter = { siteId: string; nAffaire: string; client: string; site: string; manque: string };

export type PrevFacturation = { annee: number; mode: ModeEcheances; lignes: LignePrevFacturation[]; aCompleter: ContratACompleter[] };

const nombre = (v: unknown) => {
  const n = parseFloat(String(v ?? "").replace(/\s|€/g, "").replace(",", "."));
  return Number.isFinite(n) ? n : NaN;
};

function moisEtAnnee(v: string | null | undefined): { annee: number; mois: number } | null {
  const t = (v ?? "").trim();
  const iso = /^(\d{4})-(\d{2})/.exec(t);
  const fr = /^\d{1,2}\/(\d{1,2})\/(\d{4})/.exec(t);
  if (iso) return { annee: Number(iso[1]), mois: Number(iso[2]) };
  if (fr) return { annee: Number(fr[2]), mois: Number(fr[1]) };
  return null;
}

const calendrier = (f: number) => Array.from({ length: f }, (_, k) => 1 + Math.floor((k * 12) / f));

export async function chargerPrevFacturation(supabase: Client, annee: number, mode: ModeEcheances): Promise<PrevFacturation> {
  const { data: sites } = await supabase
    .from("sites_view")
    .select("id, n_affaire, nom, site, montant_contrat_av, freq_factu_annuelle, date_prise_effet_contrat, denonciation_fin")
    .eq("hors_contrat", false)
    .order("nom");

  const moisVisites = new Map<string, number[]>();
  if (mode === "visites") {
    const auj = aujourdhuiReunion();
    const [visites, { data: creneaux }] = await Promise.all([
      chargerVisitesAPlanifier(supabase, annee, auj.mois, auj.annee, true),
      supabase
        .from("creneaux_planning")
        .select("site_id, date, visite_numero, visite_total, autres_series")
        .eq("visite_annee", annee)
        .eq("annule", false)
        .is("devis_id", null)
        .not("visite_numero", "is", null)
        .order("date"),
    ]);
    const premiereDate = new Map<string, string>();
    for (const c of creneaux ?? []) for (const s of seriesDe(c)) if (!premiereDate.has(`${c.site_id}|${cleSerie(s)}`)) premiereDate.set(`${c.site_id}|${cleSerie(s)}`, c.date);
    const maxTotal = new Map<string, number>();
    for (const v of visites) maxTotal.set(v.siteId, Math.max(maxTotal.get(v.siteId) ?? 0, v.total));
    for (const v of visites) {
      if (v.total !== maxTotal.get(v.siteId)) continue;
      const d = premiereDate.get(`${v.siteId}|${cleSerie(v)}`);
      const m = d && d.startsWith(String(annee)) ? Number(d.slice(5, 7)) : v.moisDebut;
      moisVisites.set(v.siteId, [...(moisVisites.get(v.siteId) ?? []), m]);
    }
  }

  const lignes: LignePrevFacturation[] = [];
  const aCompleter: ContratACompleter[] = [];
  for (const s of sites ?? []) {
    const base = { siteId: s.id, nAffaire: s.n_affaire ?? "", client: s.nom ?? "", site: s.site ?? "" };
    const montant = nombre(s.montant_contrat_av);
    const frequence = Math.round(nombre(s.freq_factu_annuelle));
    const manques = [!(montant > 0) && "montant du contrat", !(frequence >= 1 && frequence <= 12) && "fréquence de facturation"].filter(Boolean);
    if (manques.length) {
      aCompleter.push({ ...base, manque: manques.join(" et ") });
      continue;
    }

    const effet = moisEtAnnee(s.date_prise_effet_contrat);
    if (effet && effet.annee > annee) continue;
    const fin = moisEtAnnee(s.denonciation_fin);
    if (fin && fin.annee < annee) continue;

    let remarque = "";
    let moisEcheances: number[];
    if (mode === "visites") {
      const mv = moisVisites.get(s.id);
      if (mv && mv.length) moisEcheances = mv;
      else {
        moisEcheances = calendrier(frequence);
        remarque = "Aucune visite trouvée : calendrier fixe";
      }
    } else if (mode === "effet" && effet) {
      const pas = 12 / frequence;
      moisEcheances = Array.from({ length: frequence }, (_, k) => ((Math.round(effet.mois - 1 + k * pas) % 12) + 12) % 12 + 1);
    } else {
      moisEcheances = calendrier(frequence);
      if (mode === "effet") remarque = "Date de prise d'effet manquante : calendrier fixe";
    }

    const parEcheance = Math.round((montant / moisEcheances.length) * 100) / 100;
    const mois = Array.from({ length: 12 }, () => 0);
    for (const m of moisEcheances) {
      if (effet && effet.annee === annee && m < effet.mois) continue;
      if (fin && fin.annee === annee && m > fin.mois) continue;
      mois[m - 1] = Math.round((mois[m - 1] + parEcheance) * 100) / 100;
    }
    if (effet && effet.annee === annee) remarque = [remarque, `Contrat démarré en ${String(effet.mois).padStart(2, "0")}/${annee}`].filter(Boolean).join(" · ");
    if (fin && fin.annee === annee) remarque = [remarque, `Dénoncé, fin ${String(fin.mois).padStart(2, "0")}/${annee}`].filter(Boolean).join(" · ");
    lignes.push({
      ...base,
      montant,
      frequence,
      echeances: moisEcheances.length,
      mois,
      total: Math.round(mois.reduce((t, x) => t + x, 0) * 100) / 100,
      remarque,
    });
  }
  lignes.sort((a, b) => a.client.localeCompare(b.client, "fr") || a.nAffaire.localeCompare(b.nAffaire, "fr", { numeric: true }));
  aCompleter.sort((a, b) => a.client.localeCompare(b.client, "fr"));
  return { annee, mode, lignes, aCompleter };
}
