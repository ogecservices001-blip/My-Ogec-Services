import { requireAdminOuAccueil } from "@/lib/auth";
import { ModalEcran } from "@/components/modal-ecran";
import { createClient } from "@/lib/supabase/server";
import { SiteForm } from "../site-form";

export const maxDuration = 300;

export default async function NouveauSitePage({ searchParams }: { searchParams: Promise<{ horsContrat?: string }> }) {
  await requireAdminOuAccueil();
  const { horsContrat } = await searchParams;
  const supabase = await createClient();
  const [{ data: sites }, { data: references }] = await Promise.all([supabase.from("sites").select("nom, n_affaire"), supabase.from("references_horaires").select("*")]);

  return (
    <ModalEcran titre="Nouveau site" hrefFermer="/repertoire/clients" large>
      <SiteForm creation={{ horsContrat: horsContrat === "1", sites: sites ?? [], references: references ?? [] }} />
    </ModalEcran>
  );
}
