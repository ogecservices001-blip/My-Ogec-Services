const normaliser = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, " ").trim().toLowerCase();

/// Un N° Affaire en 362-… est hors contrat (même règle que la vue sites_view).
export const PREFIXE_HORS_CONTRAT = "362";
export const estHorsContrat = (nAffaire: string) => nAffaire.trim().startsWith(`${PREFIXE_HORS_CONTRAT}-`);

export type SiteNumerote = { nom: string; n_affaire: string };

/// N° Affaire proposé pour un nouveau site : hors contrat, le 362 suivant ;
/// sous contrat, le site suivant du client s'il existe déjà, sinon le n°
/// client suivant. Vide tant que le client n'est pas saisi (sous contrat).
export function proposerNumeroAffaire(sites: SiteNumerote[], horsContrat: boolean, client: string): string {
  const numeros = sites.flatMap((s) => {
    const m = /^(\d+)-(\d+)$/.exec(s.n_affaire.trim());
    return m ? [{ nom: normaliser(s.nom), prefixe: m[1], suffixe: Number(m[2]) }] : [];
  });
  const suivant = (prefixe: string) => {
    const max = Math.max(0, ...numeros.filter((n) => n.prefixe === prefixe).map((n) => n.suffixe));
    return `${prefixe}-${String(max + 1).padStart(2, "0")}`;
  };
  if (horsContrat) return suivant(PREFIXE_HORS_CONTRAT);

  const nom = normaliser(client);
  if (!nom) return "";
  const contrat = numeros.filter((n) => n.prefixe !== PREFIXE_HORS_CONTRAT);
  const compte = new Map<string, number>();
  for (const n of contrat) if (n.nom === nom) compte.set(n.prefixe, (compte.get(n.prefixe) ?? 0) + 1);
  const [prefixe] = [...compte.entries()].sort((a, b) => b[1] - a[1])[0] ?? [];
  if (prefixe) return suivant(prefixe);
  return `${String(Math.max(0, ...contrat.map((n) => Number(n.prefixe))) + 1).padStart(3, "0")}-01`;
}
