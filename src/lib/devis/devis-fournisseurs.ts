import type { FichierCommandeClient } from "@/lib/devis/commande-client";

export type FichierDevisFournisseur = FichierCommandeClient;

export const TYPES_DEVIS_FOURNISSEUR_ACCEPTES = ["application/pdf", "image/jpeg", "image/png", "image/webp"];

export function fichiersDevisFournisseurs(valeur: unknown): FichierDevisFournisseur[] {
  return Array.isArray(valeur) ? (valeur as FichierDevisFournisseur[]) : [];
}
