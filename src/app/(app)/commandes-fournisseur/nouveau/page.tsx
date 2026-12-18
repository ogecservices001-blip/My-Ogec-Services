import { notFound } from "next/navigation";
import { requireAdminOuAccueil } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { ModalEcran } from "@/components/modal-ecran";
import { NouvelleCommandeForm } from "./nouvelle-commande-form";
import { fichiersDevisFournisseurs } from "@/lib/devis/devis-fournisseurs";

export default async function NouvelleCommandePage({
  searchParams,
}: {
  searchParams: Promise<{ devisId?: string; brouillon?: string }>;
}) {
  await requireAdminOuAccueil();
  const { devisId: devisIdParam, brouillon: brouillonId } = await searchParams;

  const supabase = await createClient();
  const { data: brouillon } = brouillonId
    ? await supabase.from("commandes_fournisseur").select("*").eq("id", brouillonId).eq("brouillon", true).single()
    : { data: null };
  if (brouillonId && !brouillon) notFound();
  const devisId = brouillon?.devis_id ?? devisIdParam;
  if (!devisId) notFound();
  const { data: devis } = await supabase.from("devis").select("*").eq("id", devisId).single();
  if (!devis) notFound();

  const [{ data: site }, { data: fournisseurs }] = await Promise.all([
    supabase.from("sites").select("nom, site").eq("id", devis.site_id).single(),
    supabase.from("fournisseurs").select("*").order("nom"),
  ]);

  return (
    <ModalEcran titre={brouillon ? "Commande en cours" : "Nouveau bon de commande"} hrefFermer={`/devis/${devis.id}/statut`} large>
      <NouvelleCommandeForm
        devis={{ id: devis.id, numero: devis.numero, libelle: devis.libelle }}
        devisFournisseurs={fichiersDevisFournisseurs(devis.devis_fournisseurs)}
        site={site ?? null}
        fournisseurs={fournisseurs ?? []}
        brouillon={brouillon}
      />
    </ModalEcran>
  );
}
