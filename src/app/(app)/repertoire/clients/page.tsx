import { createClient } from "@/lib/supabase/server";
import { getCurrentProfile } from "@/lib/profile";
import { ClientsListe, type SiteListe } from "./clients-liste";

export default async function ClientsListePage({
  searchParams,
}: {
  searchParams: Promise<{ horsContrat?: string }>;
}) {
  const { horsContrat: horsContratParam } = await searchParams;
  const horsContrat = horsContratParam === "1";

  const supabase = await createClient();
  const profile = await getCurrentProfile();

  const { data } = await supabase
    .from("sites_view")
    .select("id, nom, site, n_affaire, code_postal, commune, adresse, complement_adresse")
    .eq("hors_contrat", horsContrat)
    .order("nom");

  return (
    <ClientsListe
      sites={(data as SiteListe[]) ?? []}
      horsContrat={horsContrat}
      isAdmin={profile?.role === "admin"}
    />
  );
}
