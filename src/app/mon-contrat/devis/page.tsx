import { accesClient } from "@/lib/espace-client/session-site";
import { devisClient } from "@/lib/espace-client/donnees-parc";
import { AUTRES_REGION, regionDuSite } from "@/lib/espace-client/region";
import { EnteteClient } from "../entete-client";
import { ListeDevis } from "./liste-devis";

export const dynamic = "force-dynamic";

export default async function TousDevisPage({ searchParams }: { searchParams: Promise<{ etat?: string }> }) {
  const { etat } = await searchParams;
  const { admin, sites } = await accesClient();
  const devis = (
    await Promise.all(sites.map(async (s) => (await devisClient(admin, s.id)).map((d) => ({ ...d, siteId: s.id, siteNom: s.site || s.nom }))))
  )
    .flat()
    .sort((a, b) => Number(b.attenteAccord) - Number(a.attenteAccord) || b.date.localeCompare(a.date));

  return (
    <div className="space-y-5">
      <EnteteClient titre="Mes devis" sousTitre={sites.length > 1 ? "Tous vos sites" : undefined} />
      <ListeDevis
        devis={devis}
        sites={sites.map((s) => ({ id: s.id, nom: s.site || s.nom, detail: s.commune, region: regionDuSite(s.code_postal, s.commune) ?? AUTRES_REGION }))}
        etatInitial={etat ?? ""}
      />
    </div>
  );
}
