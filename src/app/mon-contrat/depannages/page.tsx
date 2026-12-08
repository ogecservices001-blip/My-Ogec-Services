import Link from "next/link";
import { Wrench } from "lucide-react";
import { accesClient } from "@/lib/espace-client/session-site";
import { depannagesClient } from "@/lib/espace-client/donnees-parc";
import { AUTRES_REGION, regionDuSite } from "@/lib/espace-client/region";
import { EnteteClient } from "../entete-client";
import { ChoixSitePanne } from "./choix-site-panne";
import { ListeDepannages } from "./liste-depannages";

export const dynamic = "force-dynamic";

export default async function TousDepannagesPage({ searchParams }: { searchParams: Promise<{ etat?: string }> }) {
  const { etat } = await searchParams;
  const { admin, sites } = await accesClient();
  const demandes = (
    await Promise.all(sites.map(async (s) => (await depannagesClient(admin, s.id)).map((d) => ({ ...d, siteId: s.id, siteNom: s.site || s.nom }))))
  )
    .flat()
    .sort((a, b) => Number(a.etat === "realisee") - Number(b.etat === "realisee") || b.dateDemande.localeCompare(a.dateDemande));

  return (
    <div className="space-y-5">
      <EnteteClient titre="Mes dépannages" sousTitre={sites.length > 1 ? "Tous vos sites" : undefined} />
      {sites.length === 1 ? (
        <Link
          href={`/mon-contrat/sites/${sites[0].id}/depannages`}
          className="inline-flex items-center gap-2 rounded-xl bg-[#4f9a41] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#3d7a32]"
        >
          <Wrench className="h-4 w-4" /> Déclarer une panne
        </Link>
      ) : (
        sites.length > 1 && <ChoixSitePanne sites={sites.map((s) => ({ id: s.id, nom: s.site || s.nom, detail: s.commune, region: regionDuSite(s.code_postal, s.commune) ?? AUTRES_REGION }))} />
      )}
      <ListeDepannages
        demandes={demandes}
        sites={sites.map((s) => ({ id: s.id, nom: s.site || s.nom, detail: s.commune, region: regionDuSite(s.code_postal, s.commune) ?? AUTRES_REGION }))}
        etatInitial={etat ?? ""}
      />
    </div>
  );
}
