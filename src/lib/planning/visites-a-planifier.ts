import type { SupabaseClient } from "@supabase/supabase-js";
import type { ChampsEnTeteEquipement, ReferenceHoraire } from "@/lib/gmao/types";
import { analyserReference } from "@/lib/gmao/suggestion-reference-horaire";
import { calculerHeuresVisite } from "@/lib/gmao/calcul-heures-visite";
import { moisDeDate, periodeVisite, type OriginePeriode } from "./periodes-visites";
import { cleSerie, compterFrequences, partagerHeures, seriesDe } from "./series-visite";
import { recupererToutesLesLignes } from "@/lib/supabase/pagination";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Client = SupabaseClient<any>;

export const MOIS = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];

export type { OriginePeriode };

export const LIBELLE_ORIGINE: Record<OriginePeriode, string> = {
  "2026": "Comme l'an dernier",
  regroupee: "Passages regroupés",
  ajoutee: "Visite ajoutée",
  calendrier: "Calendrier",
  nouveau: "Début de contrat",
  manuel: "Corrigée à la main",
  lissage: "Lissage",
};

export type EtatVisite = "retard" | "ce_mois" | "a_venir" | "commencee";

export type LigneVisiteAPlanifier = {
  siteId: string;
  client: string;
  site: string;
  nAffaire: string;
  numero: number;
  total: number;
  annee: number;
  moisDebut: number;
  moisFin: number;
  semaine: number | null;
  groupes: string[];
  types: string[];
  origine: OriginePeriode;
  heures: number;
  heuresProgrammees: number;
  heuresFaites: number;
  programmeesParMois: number[];
  aPlanifier: boolean;
  equipementsFaits: number;
  equipementsConcernes: number;
  etat: EtatVisite;
};

/// Fréquence saisie sur la fiche site (« 2 », « 4 pour Roof top »…) : sert
/// quand le site n'a pas encore d'équipement avec une fréquence.
export function frequenceFiche(v: unknown): number | undefined {
  const n = parseInt(String(v ?? "").trim(), 10);
  return n >= 1 && n <= 12 ? n : undefined;
}

/// `toutes` : aussi les visites faites ou entièrement programmées (import Excel).
export async function chargerVisitesAPlanifier(
  supabase: Client,
  annee: number,
  moisCourant: number,
  anneeCourante: number,
  toutes = false,
  siteIds?: string[],
): Promise<LigneVisiteAPlanifier[]> {
  const qSites = supabase.from("sites_view").select("id, nom, site, n_affaire, date_prise_effet_contrat, freq_entretien_an, denonciation_fin").eq("hors_contrat", false);
  const qPeriodes = supabase.from("periodes_visites").select("site_id, visite_numero, visite_total, mois_debut, mois_fin, origine, semaine").eq("annee", annee);
  const qCreneaux = supabase
    .from("creneaux_planning")
    .select("site_id, date, visite_numero, visite_total, autres_series, heures_prevues, creneau_techniciens(technicien_id)")
    .eq("visite_annee", annee)
    .eq("annule", false)
    .is("devis_id", null);
  const [{ data: sites }, equipements, { data: references }, { data: periodes }, { data: creneaux }] = await Promise.all([
    siteIds ? qSites.in("id", siteIds) : qSites,
    recupererToutesLesLignes<{ id: string; site_id: string; groupe: string | null; champs_en_tete: ChampsEnTeteEquipement }>((d, f) =>
      (siteIds
        ? supabase.from("equipements").select("id, site_id, groupe, champs_en_tete").eq("hors_contrat", false).in("site_id", siteIds)
        : supabase.from("equipements").select("id, site_id, groupe, champs_en_tete").eq("hors_contrat", false)
      )
        .order("id")
        .range(d, f),
    ),
    supabase.from("references_horaires").select("*"),
    siteIds ? qPeriodes.in("site_id", siteIds) : qPeriodes,
    siteIds ? qCreneaux.in("site_id", siteIds) : qCreneaux,
  ]);
  const faites = await recupererToutesLesLignes<{ equipement_id: string; visite_numero: number }>((d, f) =>
    supabase.from("visites_entretien").select("equipement_id, visite_numero").eq("annee", annee).order("id").range(d, f),
  );
  const faitesParEq = new Map<string, Set<number>>();
  for (const v of faites) faitesParEq.set(v.equipement_id, (faitesParEq.get(v.equipement_id) ?? new Set()).add(v.visite_numero));

  const refs = (references ?? []) as ReferenceHoraire[];
  const parcParSite = new Map<string, { id: string; freq: number; groupe: string; type: string; reference: ReferenceHoraire | null }[]>();
  for (const e of equipements) {
    const brut = e.champs_en_tete?.freqEntretienAnnuelle;
    const freq = typeof brut === "string" ? parseInt(brut, 10) : NaN;
    const typeBrut = e.champs_en_tete?.typeEquipement1;
    const ligne = { id: e.id, freq, groupe: (e.groupe ?? "").trim(), type: typeof typeBrut === "string" ? typeBrut.trim() : "", reference: analyserReference(e.champs_en_tete ?? {}, refs).reference };
    parcParSite.set(e.site_id, [...(parcParSite.get(e.site_id) ?? []), ligne]);
  }
  const periodeStockee = new Map((periodes ?? []).map((p) => [`${p.site_id}|${p.visite_total}|${p.visite_numero}`, p]));
  const creneauxParSite = new Map<string, NonNullable<typeof creneaux>>();
  for (const c of creneaux ?? []) if (c.site_id) creneauxParSite.set(c.site_id, [...(creneauxParSite.get(c.site_id) ?? []), c]);

  const lignes: LigneVisiteAPlanifier[] = [];
  for (const s of sites ?? []) {
    const parc = parcParSite.get(s.id) ?? [];
    const series = compterFrequences(parc.map((e) => e.freq)).map((c) => c.freq);
    const fiche = frequenceFiche(s.freq_entretien_an);
    if (series.length === 0 && fiche) series.push(fiche);
    const moisContrat = moisDeDate(String(s.date_prise_effet_contrat ?? ""), annee);

    const visitesSite = series.flatMap((frequence) =>
      Array.from({ length: frequence }, (_, i) => {
        const numero = i + 1;
        let heures = 0;
        let concernes = 0;
        let faits = 0;
        let heuresFaites = 0;
        const groupes = new Set<string>();
        const types = new Set<string>();
        for (const e of parc) {
          if (!e.reference || e.freq !== frequence) continue;
          const h = calculerHeuresVisite(e.freq, numero, e.reference);
          const total = h ? (Number(h.heuresTech) || 0) + (Number(h.heuresAssistant) || 0) : 0;
          if (total <= 0) continue;
          concernes += 1;
          if (e.groupe) groupes.add(e.groupe);
          if (e.type) types.add(e.type);
          if (faitesParEq.get(e.id)?.has(numero)) {
            faits += 1;
            heuresFaites += total;
          } else heures += total;
        }
        return { numero, total: frequence, heures, concernes, faits, heuresFaites, groupes: [...groupes].sort((a, b) => a.localeCompare(b, "fr")), types: [...types].sort((a, b) => a.localeCompare(b, "fr")) };
      }),
    );
    const heuresParSerie = new Map(visitesSite.map((v) => [cleSerie(v), v.heures]));
    const programmees = new Map<string, number>();
    const programmeesMois = new Map<string, number[]>();
    for (const c of creneauxParSite.get(s.id) ?? []) {
      const portees = seriesDe(c);
      const posees = Number(c.heures_prevues) * Math.max(1, ((c.creneau_techniciens as unknown[] | null) ?? []).length);
      const parts = partagerHeures(posees, portees.map((p) => heuresParSerie.get(cleSerie(p)) ?? 0));
      const moisCreneau = String(c.date ?? "").startsWith(String(annee)) ? Number(String(c.date).slice(5, 7)) : 0;
      portees.forEach((p, i) => {
        programmees.set(cleSerie(p), (programmees.get(cleSerie(p)) ?? 0) + parts[i]);
        if (moisCreneau) {
          const t = programmeesMois.get(cleSerie(p)) ?? Array.from({ length: 12 }, () => 0);
          t[moisCreneau - 1] += parts[i];
          programmeesMois.set(cleSerie(p), t);
        }
      });
    }

    for (const { numero, total: frequence, heures, concernes, faits, heuresFaites, groupes, types } of visitesSite) {
      const terminee = concernes > 0 && faits >= concernes;
      if (!toutes && terminee) continue;

      const stockee = periodeStockee.get(`${s.id}|${frequence}|${numero}`);
      const periode = periodeVisite(stockee, moisContrat, frequence, numero);
      if (!periode) continue;
      if (s.denonciation_fin) {
        const anneeFin = Number(s.denonciation_fin.slice(0, 4));
        const moisFin = Number(s.denonciation_fin.slice(5, 7));
        if (annee > anneeFin || (annee === anneeFin && periode.debut > moisFin)) continue;
      }

      const heuresProgrammees = Math.round((programmees.get(cleSerie({ numero, total: frequence })) ?? 0) * 100) / 100;
      const aPlanifier =
        !terminee &&
        !(heures > 0 && heuresProgrammees >= heures - 0.01) &&
        !(heures <= 0 && concernes > 0) &&
        !(concernes === 0 && heuresProgrammees > 0);
      if (!toutes && !aPlanifier) continue;

      const moisRef = annee < anneeCourante ? 13 : annee > anneeCourante ? 0 : moisCourant;
      const etat: EtatVisite =
        faits > 0 ? "commencee" : periode.fin < moisRef ? "retard" : periode.debut <= moisRef ? "ce_mois" : "a_venir";
      lignes.push({
        siteId: s.id,
        client: s.nom,
        site: s.site,
        nAffaire: s.n_affaire,
        numero,
        total: frequence,
        annee,
        moisDebut: periode.debut,
        moisFin: periode.fin,
        semaine: stockee?.semaine ?? null,
        groupes,
        types,
        origine: periode.origine,
        heures: Math.round(heures * 100) / 100,
        heuresProgrammees,
        heuresFaites: Math.round(heuresFaites * 100) / 100,
        programmeesParMois: (programmeesMois.get(cleSerie({ numero, total: frequence })) ?? Array.from({ length: 12 }, () => 0)).map((x) => Math.round(x * 100) / 100),
        aPlanifier,
        equipementsFaits: faits,
        equipementsConcernes: concernes,
        etat,
      });
    }
  }
  return lignes.sort((a, b) => a.moisDebut - b.moisDebut || a.client.localeCompare(b.client, "fr") || a.numero - b.numero);
}
