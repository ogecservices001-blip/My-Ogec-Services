import type { SupabaseClient } from "@supabase/supabase-js";
import type { ChampsEnTeteEquipement, ReferenceHoraire } from "@/lib/gmao/types";
import { analyserReference } from "@/lib/gmao/suggestion-reference-horaire";
import { heuresEquipementVisiteSite } from "@/lib/gmao/calcul-heures-visite";
import { recupererToutesLesLignes } from "@/lib/supabase/pagination";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Client = SupabaseClient<any>;

export const MOIS = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];

export type OriginePeriode = "2026" | "regroupee" | "ajoutee" | "calendrier" | "nouveau" | "manuel";

export const LIBELLE_ORIGINE: Record<OriginePeriode, string> = {
  "2026": "Comme l'an dernier",
  regroupee: "Passages regroupés",
  ajoutee: "Visite ajoutée",
  calendrier: "Calendrier",
  nouveau: "Début de contrat",
  manuel: "Corrigée à la main",
};

export type EtatVisite = "retard" | "ce_mois" | "a_venir" | "commencee";

export type LigneVisiteAPlanifier = {
  siteId: string;
  client: string;
  site: string;
  nAffaire: string;
  numero: number;
  total: number;
  /// Série la plus courante du site : la seule que le Planning sait poser
  /// pour l'instant ; les autres fréquences du site sont listées à part.
  principale: boolean;
  annee: number;
  moisDebut: number;
  moisFin: number;
  origine: OriginePeriode;
  heures: number;
  heuresProgrammees: number;
  equipementsFaits: number;
  equipementsConcernes: number;
  etat: EtatVisite;
};

/// Période d'une visite au calendrier : 12/an un mois chacune, 4/an un
/// trimestre, 2/an un semestre, 1/an l'année.
export function periodeCalendrier(frequence: number, numero: number): { debut: number; fin: number } {
  const pas = 12 / frequence;
  return { debut: Math.floor((numero - 1) * pas) + 1, fin: Math.max(Math.floor((numero - 1) * pas) + 1, Math.floor(numero * pas)) };
}

/// Contrat qui démarre dans l'année : 1re visite au mois de prise d'effet,
/// puis tous les 12/F mois ; null si la visite tombe après décembre.
export function periodeDebutContrat(frequence: number, numero: number, moisDebut: number): { debut: number; fin: number } | null {
  const pas = 12 / frequence;
  const debut = Math.round(moisDebut + (numero - 1) * pas);
  if (debut > 12) return null;
  return { debut, fin: Math.min(12, Math.max(debut, Math.round(debut + pas) - 1)) };
}

/// Fréquence saisie sur la fiche site (« 2 », « 4 pour Roof top »…) : sert
/// quand le site n'a pas encore d'équipement avec une fréquence.
export function frequenceFiche(v: unknown): number | undefined {
  const n = parseInt(String(v ?? "").trim(), 10);
  return n >= 1 && n <= 12 ? n : undefined;
}

const moisDeDate = (valeur: string, annee: number): number | null => {
  const v = (valeur ?? "").trim();
  const iso = /^(\d{4})-(\d{2})/.exec(v);
  const fr = /^\d{1,2}\/(\d{1,2})\/(\d{4})/.exec(v);
  const [a, m] = iso ? [Number(iso[1]), Number(iso[2])] : fr ? [Number(fr[2]), Number(fr[1])] : [0, 0];
  return a === annee && m >= 1 && m <= 12 ? m : null;
};

export async function chargerVisitesAPlanifier(supabase: Client, annee: number, moisCourant: number, anneeCourante: number): Promise<LigneVisiteAPlanifier[]> {
  const [{ data: sites }, equipements, { data: references }, { data: periodes }, { data: creneaux }] = await Promise.all([
    supabase.from("sites_view").select("id, nom, site, n_affaire, date_prise_effet_contrat, freq_entretien_an").eq("hors_contrat", false),
    recupererToutesLesLignes<{ id: string; site_id: string; champs_en_tete: ChampsEnTeteEquipement }>((d, f) =>
      supabase.from("equipements").select("id, site_id, champs_en_tete").eq("hors_contrat", false).order("id").range(d, f),
    ),
    supabase.from("references_horaires").select("*"),
    supabase.from("periodes_visites").select("site_id, visite_numero, mois_debut, mois_fin, origine").eq("annee", annee),
    supabase
      .from("creneaux_planning")
      .select("site_id, visite_numero, visite_total, heures_prevues, creneau_techniciens(technicien_id)")
      .eq("visite_annee", annee)
      .eq("annule", false)
      .is("devis_id", null),
  ]);
  const faites = await recupererToutesLesLignes<{ equipement_id: string; visite_numero: number }>((d, f) =>
    supabase.from("visites_entretien").select("equipement_id, visite_numero").eq("annee", annee).order("id").range(d, f),
  );
  const faitesParEq = new Map<string, Set<number>>();
  for (const v of faites) faitesParEq.set(v.equipement_id, (faitesParEq.get(v.equipement_id) ?? new Set()).add(v.visite_numero));

  const refs = (references ?? []) as ReferenceHoraire[];
  const parcParSite = new Map<string, { id: string; freq: number; reference: ReferenceHoraire | null }[]>();
  for (const e of equipements) {
    const brut = e.champs_en_tete?.freqEntretienAnnuelle;
    const freq = typeof brut === "string" ? parseInt(brut, 10) : NaN;
    const ligne = { id: e.id, freq, reference: analyserReference(e.champs_en_tete ?? {}, refs).reference };
    parcParSite.set(e.site_id, [...(parcParSite.get(e.site_id) ?? []), ligne]);
  }
  const periodeStockee = new Map((periodes ?? []).map((p) => [`${p.site_id}|${p.visite_numero}`, p]));
  const programmees = new Map<string, number>();
  for (const c of creneaux ?? []) {
    if (!c.visite_numero) continue;
    const nb = Math.max(1, ((c.creneau_techniciens as unknown[] | null) ?? []).length);
    const cle = `${c.site_id}|${c.visite_total}|${c.visite_numero}`;
    programmees.set(cle, (programmees.get(cle) ?? 0) + Number(c.heures_prevues) * nb);
  }

  const lignes: LigneVisiteAPlanifier[] = [];
  for (const s of sites ?? []) {
    const parc = parcParSite.get(s.id) ?? [];
    const comptes = new Map<number, number>();
    for (const e of parc) if (Number.isFinite(e.freq) && e.freq >= 1 && e.freq <= 12) comptes.set(e.freq, (comptes.get(e.freq) ?? 0) + 1);
    const series = [...comptes.entries()].sort((a, b) => b[1] - a[1]).map(([f]) => f);
    const fiche = frequenceFiche(s.freq_entretien_an);
    if (series.length === 0 && fiche) series.push(fiche);
    const moisContrat = moisDeDate(String(s.date_prise_effet_contrat ?? ""), annee);

    for (const [rang, frequence] of series.entries())
    for (let numero = 1; numero <= frequence; numero++) {
      const principale = rang === 0;
      let heures = 0;
      let concernes = 0;
      let faits = 0;
      for (const e of parc) {
        if (!e.reference || e.freq !== frequence) continue;
        const h = heuresEquipementVisiteSite(e.freq, frequence, numero, e.reference);
        const total = h ? (Number(h.heuresTech) || 0) + (Number(h.heuresAssistant) || 0) : 0;
        if (total <= 0) continue;
        concernes += 1;
        if (faitesParEq.get(e.id)?.has(numero)) faits += 1;
        else heures += total;
      }
      if (concernes > 0 && faits >= concernes) continue;

      const stockee = principale ? periodeStockee.get(`${s.id}|${numero}`) : undefined;
      let periode: { debut: number; fin: number } | null;
      let origine: OriginePeriode;
      if (stockee) {
        periode = { debut: stockee.mois_debut, fin: stockee.mois_fin };
        origine = stockee.origine as OriginePeriode;
      } else if (moisContrat) {
        periode = periodeDebutContrat(frequence, numero, moisContrat);
        origine = "nouveau";
      } else {
        periode = periodeCalendrier(frequence, numero);
        origine = "calendrier";
      }
      if (!periode) continue;

      const heuresProgrammees = Math.round((programmees.get(`${s.id}|${frequence}|${numero}`) ?? 0) * 100) / 100;
      if (heures > 0 && heuresProgrammees >= heures - 0.01) continue;
      if (heures <= 0 && concernes > 0) continue;
      if (concernes === 0 && heuresProgrammees > 0) continue;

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
        principale,
        annee,
        moisDebut: periode.debut,
        moisFin: periode.fin,
        origine,
        heures: Math.round(heures * 100) / 100,
        heuresProgrammees,
        equipementsFaits: faits,
        equipementsConcernes: concernes,
        etat,
      });
    }
  }
  return lignes.sort((a, b) => a.moisDebut - b.moisDebut || a.client.localeCompare(b.client, "fr") || a.numero - b.numero);
}
