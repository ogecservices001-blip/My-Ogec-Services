import type { SiteClient } from "./acces";
import { AUTRES_REGION, regionDuSite } from "./region";
import { chargerPrevisionnel, type Previsionnel } from "@/lib/planning/previsionnel";
import { aujourdhuiReunion } from "@/lib/planning/visites-excel";

type Client = Parameters<typeof chargerPrevisionnel>[0];

export function anneeClient(brut: string | undefined | null): number {
  const { annee, mois } = aujourdhuiReunion();
  const defaut = mois === 12 ? annee + 1 : annee;
  const n = Number(brut);
  return Number.isInteger(n) && n >= annee - 1 && n <= annee + 1 ? n : defaut;
}

export function libellesSites(sites: SiteClient[]) {
  return sites.map((s) => ({ id: s.id, libelle: s.site || s.nom, region: regionDuSite(s.code_postal, s.commune) ?? AUTRES_REGION, commune: s.commune }));
}

export function nomClient(sites: SiteClient[]): string {
  return [...new Set(sites.map((s) => s.nom).filter(Boolean))].join(" · ");
}

export async function previsionnelClient(admin: Client, sites: SiteClient[], annee: number): Promise<Previsionnel> {
  return chargerPrevisionnel(admin, libellesSites(sites), annee);
}
