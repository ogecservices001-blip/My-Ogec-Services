import { journeeType } from "./periode";
import type { chargerVisitesAPlanifier, LigneVisiteAPlanifier } from "./visites-a-planifier";

type Client = Parameters<typeof chargerVisitesAPlanifier>[0];

export const SEMAINES_CONGES = 5;
export const QUALITE_EQUIPE_ENTRETIEN = "Assistant Technicien";

export type CapaciteAnnee = { personnes: number; theorique: number[]; conges: number[]; nette: number[] };

export async function chargerCapacite(supabase: Client, annee: number): Promise<CapaciteAnnee> {
  const [{ count }, { data: feries }] = await Promise.all([
    supabase.from("profiles").select("id", { count: "exact", head: true }).eq("role", "technicien").eq("qualite", QUALITE_EQUIPE_ENTRETIEN),
    supabase.from("jours_feries").select("date").gte("date", `${annee}-01-01`).lte("date", `${annee}-12-31`),
  ]);
  const personnes = count ?? 0;
  const exclus = new Set((feries ?? []).map((f) => f.date));
  const parPersonne = Array.from({ length: 12 }, () => 0);
  for (let d = new Date(Date.UTC(annee, 0, 1)); d.getUTCFullYear() === annee; d.setUTCDate(d.getUTCDate() + 1)) {
    const iso = d.toISOString().slice(0, 10);
    if (!exclus.has(iso)) parPersonne[d.getUTCMonth()] += journeeType(iso);
  }
  const annuel = parPersonne.reduce((t, x) => t + x, 0);
  const semaineType = [1, 2, 3, 4, 5].reduce((t, j) => t + journeeType(`2024-01-0${j}`), 0);
  const congesAnnuels = SEMAINES_CONGES * semaineType;
  const theorique = parPersonne.map((h) => Math.round(h * personnes));
  const conges = parPersonne.map((h) => Math.round(annuel ? (congesAnnuels * h * personnes) / annuel : 0));
  return { personnes, theorique, conges, nette: theorique.map((t, i) => t - conges[i]) };
}

export function moisDeSemaine(annee: number, semaine: number): number {
  const quatreJanvier = new Date(Date.UTC(annee, 0, 4));
  const lundiS1 = new Date(quatreJanvier);
  lundiS1.setUTCDate(quatreJanvier.getUTCDate() - ((quatreJanvier.getUTCDay() + 6) % 7));
  const jeudi = new Date(lundiS1);
  jeudi.setUTCDate(lundiS1.getUTCDate() + (semaine - 1) * 7 + 3);
  return jeudi.getUTCFullYear() === annee ? jeudi.getUTCMonth() + 1 : semaine > 26 ? 12 : 1;
}

export type ChargeMois = { faites: number; placees: number; reste: number };

export function chargeParMois(lignes: LigneVisiteAPlanifier[]): ChargeMois[] {
  const mois = Array.from({ length: 12 }, () => ({ faites: 0, placees: 0, reste: 0 }));
  for (const l of lignes) {
    const largeur = l.moisFin - l.moisDebut + 1;
    for (let m = l.moisDebut; m <= l.moisFin; m++) mois[m - 1].faites += l.heuresFaites / largeur;
    const posees = l.programmeesParMois.reduce((t, x) => t + x, 0);
    const placees = Math.min(posees, l.heures);
    const echelle = posees > 0 ? placees / posees : 0;
    l.programmeesParMois.forEach((x, i) => (mois[i].placees += x * echelle));
    const reste = Math.max(0, l.heures - placees);
    if (reste <= 0) continue;
    if (l.semaine) mois[moisDeSemaine(l.annee, l.semaine) - 1].reste += reste;
    else for (let m = l.moisDebut; m <= l.moisFin; m++) mois[m - 1].reste += reste / largeur;
  }
  return mois;
}
