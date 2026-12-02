import type { Tables } from "@/lib/types";
import { groupeEntretien } from "@/lib/bi/constants";
import { aucuneSerieCommune, libelleSeries, lireAutresSeries, serieEquipement, seriesDe, type Serie } from "@/lib/planning/series-visite";

type Bon = Tables<"bons_intervention">;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Supabase = any;

export type VisiteSaisie = { numero: number; total: number; annee: number; autres?: Serie[] };

export function libelleVisite(v: { numero: number | null; total: number | null; annee: number | null; autres?: unknown }): string {
  if (!v.numero) return "";
  const series = [{ numero: v.numero, total: v.total ?? 0 }, ...lireAutresSeries(v.autres)];
  return `Visite ${libelleSeries(series)}${v.annee ? ` — ${v.annee}` : ""}`;
}

/// "jj/mm/aaaa" de fin de période (ou du début) → "aaaa-mm-jj" ; date du jour à défaut.
export function dateVisiteDuBon(bon: Pick<Bon, "date_fin" | "date_debut">): string {
  const m = (bon.date_fin || bon.date_debut || "").match(/^(\d{2})\/(\d{2})\/(\d{4})/);
  if (m) return `${m[3]}-${m[2]}-${m[1]}`;
  return new Date().toISOString().slice(0, 10);
}

export type EquipementEntretenu = { id: string; nom: string; freq: string; visite: Serie | null };

/// Équipements du site couverts par un BI Entretien sous contrat : ceux des
/// groupes cochés, sauf les non desservis. Si le bon porte sa visite, chaque
/// équipement reçoit la visite de sa série, et ceux dont la série n'est pas
/// dans l'intervention sont écartés.
export async function equipementsEntretenus(
  supabase: Supabase,
  bon: Pick<Bon, "site_id" | "entretien_groupes" | "entretien_non_desservis"> &
    Partial<Pick<Bon, "visite_numero" | "visite_total" | "autres_series">>,
): Promise<EquipementEntretenu[]> {
  if (!bon.site_id || bon.entretien_groupes.length === 0) return [];
  const { data } = await supabase
    .from("equipements")
    .select("id, nom, groupe, champs_en_tete, hors_contrat")
    .eq("site_id", bon.site_id);
  const nonDesservis = new Set(
    ((bon.entretien_non_desservis as { nom?: string }[] | null) ?? []).map((e) => e.nom).filter(Boolean),
  );
  // Un équipement hors contrat (avenant à faire) ne fait pas partie de la
  // visite du contrat : son entretien passe par un BI à facturer.
  const parc = ((data ?? []) as { id: string; nom: string; groupe: string; champs_en_tete: Record<string, unknown>; hors_contrat: boolean }[]).filter(
    (eq) => !eq.hors_contrat,
  );
  const liste = parc
    .filter((eq) => bon.entretien_groupes.includes(groupeEntretien(eq.groupe)) && !nonDesservis.has(eq.nom))
    .map((eq) => ({
      id: eq.id,
      nom: eq.nom,
      freq: typeof eq.champs_en_tete?.freqEntretienAnnuelle === "string" ? (eq.champs_en_tete.freqEntretienAnnuelle as string) : "",
    }))
    .sort((a, b) => a.nom.localeCompare(b.nom, "fr"));
  if (!bon.visite_numero) return liste.map((e) => ({ ...e, visite: null }));
  const principale = { numero: bon.visite_numero, total: bon.visite_total ?? 0 };
  const series = seriesDe({ visite_numero: bon.visite_numero, visite_total: bon.visite_total ?? null, autres_series: bon.autres_series });
  const aucune = aucuneSerieCommune(parc.map((e) => String(e.champs_en_tete?.freqEntretienAnnuelle ?? "")), series);
  return liste.flatMap((e) => {
    const visite = serieEquipement(e.freq, series, principale, aucune);
    return visite ? [{ ...e, visite }] : [];
  });
}

/// Proposition pré-remplie à la validation : année de l'intervention, n° =
/// plus haut n° déjà validé cette année-là sur ces équipements + 1, total =
/// fréquence la plus courante. Le bureau corrige si besoin.
export async function proposerVisite(
  supabase: Supabase,
  bon: Pick<Bon, "date_fin" | "date_debut">,
  equipements: { id: string; freq: string }[],
): Promise<VisiteSaisie> {
  const annee = Number(dateVisiteDuBon(bon).slice(0, 4));
  const comptes = new Map<number, number>();
  for (const e of equipements) {
    const f = parseInt(e.freq, 10);
    if (Number.isFinite(f) && f >= 1 && f <= 12) comptes.set(f, (comptes.get(f) ?? 0) + 1);
  }
  const total = [...comptes.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 1;
  let dernier = 0;
  if (equipements.length > 0) {
    const { data } = await supabase
      .from("visites_entretien")
      .select("visite_numero")
      .eq("annee", annee)
      .in("equipement_id", equipements.map((e) => e.id));
    for (const v of (data ?? []) as { visite_numero: number }[]) dernier = Math.max(dernier, v.visite_numero);
  }
  return { numero: Math.min(dernier + 1, total), total, annee };
}

export function controlerVisite(v: VisiteSaisie | null | undefined): string | null {
  if (!v) return "Renseigne le n° de visite d'entretien.";
  if (!Number.isInteger(v.total) || v.total < 1 || v.total > 12) return "Nombre de visites par an invalide (1 à 12).";
  if (!Number.isInteger(v.numero) || v.numero < 1 || v.numero > v.total) return `N° de visite invalide (1 à ${v.total}).`;
  if (!Number.isInteger(v.annee) || v.annee < 2020 || v.annee > 2100) return "Année de la visite invalide.";
  for (const s of v.autres ?? []) {
    if (!Number.isInteger(s.total) || s.total < 1 || s.total > 12 || !Number.isInteger(s.numero) || s.numero < 1 || s.numero > s.total)
      return "Visite d'une autre série invalide.";
  }
  if (new Set([v.total, ...(v.autres ?? []).map((s) => s.total)]).size !== 1 + (v.autres ?? []).length)
    return "La même série de visites est indiquée deux fois.";
  return null;
}

/// Équipements ayant déjà eu leur visite (n° de leur série, même année) par un autre
/// BI validé — cas d'un BI de rattrapage : on ne la compte pas deux fois.
/// Renvoie équipement → "le jj/mm/aaaa — BI-…" (date de la visite et BI qui l'a faite).
export async function visitesDejaValidees(
  supabase: Supabase,
  equipements: { id: string; visite: Serie | null }[],
  annee: number | null,
  biExclu?: string,
): Promise<Map<string, string>> {
  const resultat = new Map<string, string>();
  const numeroParId = new Map(equipements.flatMap((e) => (e.visite ? [[e.id, e.visite.numero] as const] : [])));
  if (numeroParId.size === 0 || !annee) return resultat;
  let requete = supabase
    .from("visites_entretien")
    .select("equipement_id, bon_intervention_id, date, visite_numero")
    .in("equipement_id", [...numeroParId.keys()])
    .eq("annee", annee);
  if (biExclu) requete = requete.neq("bon_intervention_id", biExclu);
  const { data } = await requete;
  const lignes = ((data ?? []) as { equipement_id: string; bon_intervention_id: string; date: string; visite_numero: number }[]).filter(
    (l) => numeroParId.get(l.equipement_id) === l.visite_numero,
  );
  if (lignes.length === 0) return resultat;
  const { data: bons } = await supabase
    .from("bons_intervention")
    .select("id, numero")
    .in("id", [...new Set(lignes.map((l) => l.bon_intervention_id))]);
  const numeroBi = new Map(((bons ?? []) as { id: string; numero: string }[]).map((b) => [b.id, b.numero]));
  for (const l of lignes) {
    const [a, m, j] = l.date.slice(0, 10).split("-");
    resultat.set(l.equipement_id, `le ${j}/${m}/${a} — ${numeroBi.get(l.bon_intervention_id) ?? "un autre BI"}`);
  }
  return resultat;
}
