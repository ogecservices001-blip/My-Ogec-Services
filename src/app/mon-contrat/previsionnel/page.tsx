import { accesClient } from "@/lib/espace-client/session-site";
import { anneeClient, libellesSites, previsionnelClient } from "@/lib/espace-client/previsionnel";
import { aujourdhuiReunion } from "@/lib/planning/visites-excel";
import { EnteteClient } from "../entete-client";
import { ListePrevisionnel } from "./liste-previsionnel";

export const dynamic = "force-dynamic";

export default async function PrevisionnelClientPage({ searchParams }: { searchParams: Promise<{ an?: string }> }) {
  const { an } = await searchParams;
  const { admin, sites } = await accesClient();
  const annee = anneeClient(an);
  const p = await previsionnelClient(admin, sites, annee);
  const courante = aujourdhuiReunion().annee;

  return (
    <div className="space-y-5">
      <EnteteClient titre="Planning prévisionnel" sousTitre="Visites d'entretien de votre contrat de maintenance" />
      <ListePrevisionnel
        lignes={p.lignes}
        sites={libellesSites(sites).map((s) => ({ id: s.id, nom: s.libelle, detail: s.commune, region: s.region }))}
        annee={annee}
        annees={[courante, courante + 1]}
      />
    </div>
  );
}
