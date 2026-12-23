export function heureFr(h: string | null | undefined): string {
  const m = /^(\d{1,2}):(\d{2})/.exec(String(h ?? "").trim());
  return m ? `${Number(m[1])}h${m[2]}` : "";
}

export function avecHeure(date: string, h: string | null | undefined): string {
  const heure = heureFr(h);
  return date && heure ? `${date} à ${heure}` : date;
}
