import { redirect } from "next/navigation";
import { createAdminClient } from "@/lib/supabase/admin";
import { emailConnecte, sitesAutorises } from "@/lib/espace-client/acces";
import { EnteteClient } from "../entete-client";
import { ListeSites } from "./liste-sites";

export const dynamic = "force-dynamic";

export default async function MesSitesPage() {
  const admin = createAdminClient();
  const email = await emailConnecte(admin);
  if (!email) redirect("/mon-contrat");
  const sites = await sitesAutorises(admin, email);
  if (sites.length === 1) redirect(`/mon-contrat/sites/${sites[0].id}`);

  return (
    <div className="space-y-4">
      <EnteteClient titre="Vos sites" sousTitre={`Connecté avec ${email}`} />
      {sites.length === 0 ? (
        <p className="rounded-2xl bg-white p-6 text-center text-sm text-slate-500 shadow-sm">
          Aucun site n&apos;est ouvert pour cette adresse. Contactez-nous à ogec.services@orange.fr.
        </p>
      ) : (
        <ListeSites sites={sites} />
      )}
    </div>
  );
}
