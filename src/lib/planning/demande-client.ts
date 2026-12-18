export const NATURES_DEMANDE = ["Visite pour devis", "Petite réparation / travaux", "Autre"] as const;

export function estDemandeClient(c: { demande_nature?: string | null }): boolean {
  return Boolean(c.demande_nature);
}
