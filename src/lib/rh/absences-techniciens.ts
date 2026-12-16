import { ajouterJours, jourSemaineUTC } from "@/lib/planning/dates";

export function joursOuvres(debut: string, fin: string, feries: Set<string>): string[] {
  const jours: string[] = [];
  for (let d = debut; d <= fin && jours.length < 400; d = ajouterJours(d, 1)) {
    const j = jourSemaineUTC(d);
    if (j === 0 || j === 6 || feries.has(d)) continue;
    jours.push(d);
  }
  return jours;
}

export type JourAbsence = { creneauId: string; date: string; posteId: string; heures: number; observations: string };

export type PeriodeAbsence = {
  cle: string;
  technicienId: string;
  technicien: string;
  posteId: string;
  debut: string;
  fin: string;
  jours: number;
  heures: number;
  observations: string;
  creneauIds: string[];
};

export function regrouperPeriodes(
  parTechnicien: Map<string, { nom: string; jours: JourAbsence[] }>,
  feries: Set<string>,
): PeriodeAbsence[] {
  const periodes: PeriodeAbsence[] = [];
  for (const [technicienId, { nom, jours }] of parTechnicien) {
    const tries = [...jours].sort((a, b) => a.date.localeCompare(b.date));
    let courante: PeriodeAbsence | null = null;
    for (const j of tries) {
      const suite =
        courante &&
        courante.posteId === j.posteId &&
        courante.observations === j.observations &&
        joursOuvres(ajouterJours(courante.fin, 1), j.date, feries).length <= 1;
      if (courante && suite) {
        courante.fin = j.date;
        courante.jours += 1;
        courante.heures += j.heures;
        courante.creneauIds.push(j.creneauId);
      } else {
        courante = {
          cle: `${technicienId}-${j.creneauId}`,
          technicienId,
          technicien: nom,
          posteId: j.posteId,
          debut: j.date,
          fin: j.date,
          jours: 1,
          heures: j.heures,
          observations: j.observations,
          creneauIds: [j.creneauId],
        };
        periodes.push(courante);
      }
    }
  }
  return periodes.sort((a, b) => b.debut.localeCompare(a.debut) || a.technicien.localeCompare(b.technicien));
}

export function joursOuvrablesDecomptes(debut: string, fin: string, feries: Set<string>): number {
  let reprise = ajouterJours(fin, 1);
  for (let i = 0; i < 30; i++) {
    const j = jourSemaineUTC(reprise);
    if (j !== 0 && j !== 6 && !feries.has(reprise)) break;
    reprise = ajouterJours(reprise, 1);
  }
  let n = 0;
  for (let d = debut; d < reprise; d = ajouterJours(d, 1)) {
    if (jourSemaineUTC(d) !== 0 && !feries.has(d)) n++;
  }
  return n;
}
