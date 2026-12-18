import type { LignePrevisionnel } from "./previsionnel";

export type FiltrePrevisionnel = { region: string; site: string; visite: string; type: string };

export const FILTRE_VIDE: FiltrePrevisionnel = { region: "", site: "", visite: "", type: "" };

export function libelleSerie(cle: string): string {
  const [total, numero] = cle.split("-").map(Number);
  return total === 1 ? "Visite annuelle" : `Visite ${numero}/${total}`;
}

export function trierSeries(cles: string[]): string[] {
  const n = (c: string) => c.split("-").map(Number);
  return [...new Set(cles)].sort((a, b) => n(b)[0] - n(a)[0] || n(a)[1] - n(b)[1]);
}

export function filtrerLignes(lignes: LignePrevisionnel[], f: FiltrePrevisionnel): LignePrevisionnel[] {
  return lignes.filter(
    (l) =>
      (!f.region || l.region === f.region) &&
      (!f.site || l.siteId === f.site) &&
      (!f.visite || l.series.includes(f.visite)) &&
      (!f.type || l.types.includes(f.type)),
  );
}

export function lireFiltre(params: URLSearchParams): FiltrePrevisionnel {
  const visite = params.get("visite") ?? "";
  return {
    region: params.get("region") ?? "",
    site: params.get("siteFiltre") ?? "",
    visite: /^\d{1,2}-\d{1,2}$/.test(visite) ? visite : "",
    type: params.get("type") ?? "",
  };
}

export function parametresFiltre(f: FiltrePrevisionnel): Record<string, string> {
  return {
    ...(f.region ? { region: f.region } : {}),
    ...(f.site ? { siteFiltre: f.site } : {}),
    ...(f.visite ? { visite: f.visite } : {}),
    ...(f.type ? { type: f.type } : {}),
  };
}

export function libelleFiltre(f: FiltrePrevisionnel): string {
  return [f.region && `Région ${f.region}`, f.visite && libelleSerie(f.visite), f.type]
    .filter(Boolean)
    .join(" · ");
}

export function sitesFiltres<T extends { id: string; region?: string }>(sites: T[], f: FiltrePrevisionnel, lignes: LignePrevisionnel[]): T[] {
  const presents = new Set(lignes.map((l) => l.siteId));
  return sites.filter((s) => (!f.region || s.region === f.region) && (!f.site || s.id === f.site) && (presents.size === 0 || presents.has(s.id)));
}
