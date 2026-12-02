/// Où mène un créneau quand le technicien le touche : le devis d'une prestation
/// sur commande, sinon le parc GMAO du site ; rien pour un poste hors client.
export function lienCreneauTechnicien(c: { id: string; site_id: string | null; devis_id: string | null }): { href: string; libelle: string } | undefined {
  if (c.devis_id) return { href: `/planning/mon-planning/devis/${c.devis_id}`, libelle: "Voir le devis" };
  if (c.site_id) return { href: `/gmao/clients/${c.site_id}/equipements?creneau=${c.id}`, libelle: "Voir les équipements" };
  return undefined;
}
