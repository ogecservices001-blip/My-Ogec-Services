export const TYPES_TACHE = ["Relevé / visite technique", "Récupérer du matériel", "Livrer du matériel", "Autre"] as const;

export type ColonnesTache = {
  tache_type: string;
  tache_description: string;
  tache_site_id: string | null;
  tache_equipement_id: string | null;
  tache_fournisseur_id: string | null;
  tache_commande_id: string | null;
  tache_faite_le: string | null;
  tache_faite_par: string;
  tache_commentaire: string;
  tache_contact: string;
};

export const SELECT_TACHE =
  "tache_type, tache_description, tache_site_id, tache_equipement_id, tache_fournisseur_id, tache_commande_id, tache_faite_le, tache_faite_par, tache_commentaire, tache_contact";

export type InfosTache = {
  siteNom: string;
  siteAdresse: string;
  contacts: string[];
  equipement: string;
  fournisseurNom: string;
  fournisseurAdresse: string;
  fournisseurContacts: string[];
  commande: string;
};

export function titreTache(c: { tache_type?: string | null }, infos?: InfosTache | null): string {
  const cible = infos ? infos.siteNom || infos.fournisseurNom : "";
  return ["Tâche", c.tache_type || "", cible].filter(Boolean).join(" — ");
}
