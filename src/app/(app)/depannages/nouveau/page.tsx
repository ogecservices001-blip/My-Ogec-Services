import { requireAdminOuAccueil } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { ModalEcran } from "@/components/modal-ecran";
import { NouveauDepannageForm } from "./nouveau-form";

export default async function NouveauDepannagePage() {
  const profile = await requireAdminOuAccueil();
  const supabase = await createClient();

  const [{ data: sites }, { data: techniciens }] = await Promise.all([
    supabase
      .from("sites_view")
      .select("id, nom, site, n_affaire, delai_intervention, courriel_interlocuteur_site, courriel_responsable, responsable_contrat, hors_contrat, interlocuteur_site, tel_fixe_interlocuteur_site, portable_interlocuteur_site, interlocuteur_site_2, tel_fixe_interlocuteur_site_2, portable_interlocuteur_site_2, courriel_interlocuteur_site_2, interlocuteur_site_3, tel_fixe_interlocuteur_site_3, portable_interlocuteur_site_3, courriel_interlocuteur_site_3, interlocuteur_site_4, tel_fixe_interlocuteur_site_4, portable_interlocuteur_site_4, courriel_interlocuteur_site_4, qualite_tiers, interlocuteur_tiers, tel_fixe_tiers, portable_tiers, courriel_tiers, qualite_tiers_2, interlocuteur_tiers_2, tel_fixe_tiers_2, portable_tiers_2, courriel_tiers_2, qualite_tiers_3, interlocuteur_tiers_3, tel_fixe_tiers_3, portable_tiers_3, courriel_tiers_3, qualite_tiers_4, interlocuteur_tiers_4, tel_fixe_tiers_4, portable_tiers_4, courriel_tiers_4, qualite_tiers_5, interlocuteur_tiers_5, tel_fixe_tiers_5, portable_tiers_5, courriel_tiers_5, tel_fixe_responsable, portable_responsable, interlocuteur_facturation, tel_fixe_interlocuteur_facturation, portable_interlocuteur_facturation, courriel_interlocuteur_facturation")
      .order("nom"),
    supabase.from("profiles").select("id, name, portable").in("role", ["technicien", "en_attente"]).order("name"),
  ]);

  return (
    <ModalEcran titre="Créer un dépannage" hrefFermer="/depannages" large>
      <NouveauDepannageForm sites={sites ?? []} techniciens={techniciens ?? []}
        isAdmin={profile.role === "admin"} />
    </ModalEcran>
  );
}
