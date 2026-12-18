import type { LignePrevisionnel } from "./previsionnel";

export type FiltrePrevisionnel = { region: string; site: string; frequence: number | null; type: string };

export const FILTRE_VIDE: FiltrePrevisionnel = { region: "", site: "", frequence: null, type: "" };

export function libelleFrequence(f: number): string {
  if (f === 12) return "Mensuelle";
  if (f === 4) return "Trimestrielle";
  if (f === 3) return "Quadrimestrielle";
  if (f === 2) return "Semestrielle";
  if (f === 1) return "Annuelle";
  return `${f} fois par an`;
}

export function filtrerLignes(lignes: LignePrevisionnel[], f: FiltrePrevisionnel): LignePrevisionnel[] {
  return lignes.filter(
    (l) =>
      (!f.region || l.region === f.region) &&
      (!f.site || l.siteId === f.site) &&
      (f.frequence === null || l.frequences.includes(f.frequence)) &&
      (!f.type || l.types.includes(f.type)),
  );
}

export function lireFiltre(params: URLSearchParams): FiltrePrevisionnel {
  const freq = Number(params.get("freq"));
  return {
    region: params.get("region") ?? "",
    site: params.get("siteFiltre") ?? "",
    frequence: Number.isInteger(freq) && freq >= 1 && freq <= 12 ? freq : null,
    type: params.get("type") ?? "",
  };
}

export function parametresFiltre(f: FiltrePrevisionnel): Record<string, string> {
  return {
    ...(f.region ? { region: f.region } : {}),
    ...(f.site ? { siteFiltre: f.site } : {}),
    ...(f.frequence !== null ? { freq: String(f.frequence) } : {}),
    ...(f.type ? { type: f.type } : {}),
  };
}

export function libelleFiltre(f: FiltrePrevisionnel): string {
  return [f.region && `Région ${f.region}`, f.frequence !== null && `Visites ${libelleFrequence(f.frequence).toLowerCase()}s`, f.type]
    .filter(Boolean)
    .join(" · ");
}

export function sitesFiltres<T extends { id: string; region?: string }>(sites: T[], f: FiltrePrevisionnel, lignes: LignePrevisionnel[]): T[] {
  const presents = new Set(lignes.map((l) => l.siteId));
  return sites.filter((s) => (!f.region || s.region === f.region) && (!f.site || s.id === f.site) && (presents.size === 0 || presents.has(s.id)));
}
