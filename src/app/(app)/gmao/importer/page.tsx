import { requireAdminOuAccueil } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { ImporterEquipementsClient } from "../importer-client";

export default async function ImporterGlobalPage({ searchParams }: { searchParams: Promise<{ numeros?: string }> }) {
  await requireAdminOuAccueil();
  const numeros = ((await searchParams).numeros ?? "")
    .split(",")
    .map((n) => n.trim())
    .filter((n) => /^\d+$/.test(n));
  const supabase = await createClient();
  let requete = supabase.from("sites").select("id");
  if (numeros.length) requete = requete.or(numeros.map((n) => `n_affaire.like.${n}-%`).join(","));
  const { data: sites } = await requete;
  const siteIds = (sites ?? []).map((s) => s.id);

  return (
    <ImporterEquipementsClient
      titre={numeros.length ? `Importer des équipements — N° client ${numeros.join(", ")} (${siteIds.length} sites)` : "Importer des équipements — tous clients"}
      sousTitre={
        numeros.length
          ? `Classeur "Sommaire", seuls les sites dont le n° commence par ${numeros.map((n) => `${n}-`).join(" ou ")} sont touchés.`
          : 'Classeur "Sommaire" partagé, rattachement automatique par Numéro Client/Site.'
      }
      siteIds={siteIds}
      retourHref="/gmao/clients?horsContrat=0"
      cheminsARevalider={["/gmao/clients"]}
    />
  );
}
