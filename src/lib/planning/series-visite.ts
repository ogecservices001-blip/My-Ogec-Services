/// Une visite d'une série : « 1 de 12 ». Un site mixte a une série par
/// fréquence ; un créneau ou un BI porte une visite principale et celles des
/// autres séries faites en même temps.
export type Serie = { numero: number; total: number };

export type PorteurSeries = { visite_numero: number | null; visite_total: number | null; autres_series?: unknown };

export function lireAutresSeries(v: unknown): Serie[] {
  if (!Array.isArray(v)) return [];
  return v
    .map((s) => ({ numero: Number((s as Serie)?.numero), total: Number((s as Serie)?.total) }))
    .filter((s) => Number.isInteger(s.numero) && Number.isInteger(s.total) && s.numero >= 1 && s.total >= 1);
}

export const trierSeries = (series: Serie[]): Serie[] => [...series].sort((a, b) => a.total - b.total || a.numero - b.numero);

/// Toutes les séries, la moins fréquente d'abord.
export function seriesDe(p: PorteurSeries): Serie[] {
  if (!p.visite_numero) return [];
  return trierSeries([{ numero: p.visite_numero, total: p.visite_total ?? 0 }, ...lireAutresSeries(p.autres_series)]);
}

/// La visite principale enregistrée est toujours celle de la série la moins
/// fréquente : deux créneaux d'une même intervention ont la même clé.
export function colonnesSeries(series: Serie[]): { visite_numero: number | null; visite_total: number | null; autres_series: Serie[] } {
  const [premiere, ...autres] = trierSeries(series);
  return { visite_numero: premiere?.numero ?? null, visite_total: premiere?.total ?? null, autres_series: autres };
}

export const cleSerie = (s: Serie) => `${s.total}|${s.numero}`;
export const memesSeries = (a: Serie[], b: Serie[]) => trierSeries(a).map(cleSerie).join() === trierSeries(b).map(cleSerie).join();
export const partagentUneSerie = (a: Serie[], b: Serie[]) => a.some((x) => b.some((y) => cleSerie(x) === cleSerie(y)));
export const unionSeries = (a: Serie[], b: Serie[]): Serie[] =>
  trierSeries([...a, ...b.filter((y) => !a.some((x) => cleSerie(x) === cleSerie(y)))]);
/// Deux visites différentes de la même série ne vont pas dans la même intervention.
export const serieEnDouble = (series: Serie[]): boolean => new Set(series.map((s) => s.total)).size !== series.length;

/// « 1 de 2 + 1 de 12 »
export const libelleSeries = (series: Serie[]): string =>
  trierSeries(series)
    .map((s) => `${s.numero}${s.total ? ` de ${s.total}` : ""}`)
    .join(" + ");

/// Visite d'un équipement dans une intervention : celle de la série de sa
/// fréquence. Sans fréquence connue, la visite principale ; null si sa série
/// n'est pas dans l'intervention. Si aucune série ne correspond au parc
/// (`aucuneCommune`), tous suivent la visite principale.
export function serieEquipement(freq: number | string | null | undefined, series: Serie[], principale: Serie, aucuneCommune = false): Serie | null {
  const f = typeof freq === "number" ? freq : parseInt(String(freq ?? ""), 10);
  if (!Number.isFinite(f) || f < 1 || f > 12 || aucuneCommune) return principale;
  return series.find((s) => s.total === f) ?? null;
}

export function aucuneSerieCommune(freqs: (number | string | null | undefined)[], series: Serie[]): boolean {
  return !freqs.some((v) => {
    const f = typeof v === "number" ? v : parseInt(String(v ?? ""), 10);
    return series.some((s) => s.total === f);
  });
}

/// Partage des heures posées entre les séries d'une intervention, au prorata
/// de leurs heures (à parts égales si aucune n'a d'heures).
export function partagerHeures(posees: number, besoins: number[]): number[] {
  const total = besoins.reduce((t, b) => t + b, 0);
  return besoins.map((b) => (total > 0 ? (posees * b) / total : posees / Math.max(1, besoins.length)));
}

function repartirDemiHeures(unites: number, poids: number[]): number[] {
  const total = poids.reduce((t, b) => t + b, 0);
  const brut = poids.map((b) => (total > 0 ? (unites * b) / total : unites / Math.max(1, poids.length)));
  const parts = brut.map(Math.floor);
  let reste = unites - parts.reduce((t, b) => t + b, 0);
  const ordre = brut.map((b, i) => ({ i, r: b - Math.floor(b) })).sort((a, b) => b.r - a.r);
  for (let k = 0; reste > 0 && ordre.length > 0; k++, reste--) parts[ordre[k % ordre.length].i]++;
  return parts;
}

export function repartirSurGroupes(posees: number, besoinsRestants: number[], poids: number[]): number[] {
  const unites = Math.round(posees * 2);
  if (Math.abs(unites - posees * 2) > 0.001) return partagerHeures(posees, poids);
  const besoins = besoinsRestants.map((b) => Math.max(0, Math.round(b * 2)));
  const totalBesoins = besoins.reduce((t, b) => t + b, 0);
  if (totalBesoins >= unites) {
    const parts = besoins.map(() => 0);
    let reste = unites;
    for (const i of besoins.map((_, i) => i).sort((x, y) => besoins[x] - besoins[y])) {
      parts[i] = Math.min(besoins[i], reste);
      reste -= parts[i];
    }
    return parts.map((u) => u / 2);
  }
  const surplus = repartirDemiHeures(unites - totalBesoins, poids);
  return besoins.map((b, i) => (b + surplus[i]) / 2);
}

/// Fréquences présentes, avec le nombre d'équipements, la plus courante d'abord.
export function compterFrequences(freqs: (number | string | null | undefined)[]): { freq: number; nb: number }[] {
  const comptes = new Map<number, number>();
  for (const v of freqs) {
    const f = typeof v === "number" ? v : parseInt(String(v ?? ""), 10);
    if (Number.isFinite(f) && f >= 1 && f <= 12) comptes.set(f, (comptes.get(f) ?? 0) + 1);
  }
  return [...comptes.entries()].sort((a, b) => b[1] - a[1]).map(([freq, nb]) => ({ freq, nb }));
}
