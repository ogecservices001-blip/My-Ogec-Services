export type OriginePeriode = "2026" | "regroupee" | "ajoutee" | "calendrier" | "nouveau" | "manuel" | "lissage";
export type PeriodeStockee = { mois_debut: number; mois_fin: number; origine: string };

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

export function moisDeDate(valeur: string | null | undefined, annee: number): number | null {
  const v = (valeur ?? "").trim();
  const iso = /^(\d{4})-(\d{2})/.exec(v);
  const fr = /^\d{1,2}\/(\d{1,2})\/(\d{4})/.exec(v);
  const [a, m] = iso ? [Number(iso[1]), Number(iso[2])] : fr ? [Number(fr[2]), Number(fr[1])] : [0, 0];
  return a === annee && m >= 1 && m <= 12 ? m : null;
}

/// Période d'une visite : celle enregistrée, sinon le début du contrat, sinon
/// le calendrier. Null si la visite ne tombe pas dans l'année.
export function periodeVisite(
  stockee: PeriodeStockee | undefined,
  moisContrat: number | null,
  frequence: number,
  numero: number,
): { debut: number; fin: number; origine: OriginePeriode } | null {
  if (stockee) return { debut: stockee.mois_debut, fin: stockee.mois_fin, origine: stockee.origine as OriginePeriode };
  if (moisContrat) {
    const p = periodeDebutContrat(frequence, numero, moisContrat);
    return p && { ...p, origine: "nouveau" };
  }
  return { ...periodeCalendrier(frequence, numero), origine: "calendrier" };
}
