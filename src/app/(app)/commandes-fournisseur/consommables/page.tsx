import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { ModalEcran } from "@/components/modal-ecran";
import { NouvelleCommandeForm } from "../nouveau/nouvelle-commande-form";

/// Commande de consommables d'entretien pour le stock : même formulaire que
/// la commande affaire, sans devis.
export default async function NouvelleCommandeConsommablesPage({
  searchParams,
}: {
  searchParams: Promise<{ brouillon?: string }>;
}) {
  await requireAdmin();
  const { brouillon: brouillonId } = await searchParams;
  const supabase = await createClient();
  const [{ data: fournisseurs }, { data: brouillon }] = await Promise.all([
    supabase.from("fournisseurs").select("*").order("nom"),
    brouillonId
      ? supabase.from("commandes_fournisseur").select("*").eq("id", brouillonId).eq("brouillon", true).single()
      : Promise.resolve({ data: null }),
  ]);
  if (brouillonId && !brouillon) notFound();

  return (
    <ModalEcran titre={brouillon ? "Commande consommables en cours" : "Nouvelle commande consommables"} hrefFermer="/commandes-fournisseur" large>
      <NouvelleCommandeForm devis={null} site={null} fournisseurs={fournisseurs ?? []} brouillon={brouillon} />
    </ModalEcran>
  );
}
