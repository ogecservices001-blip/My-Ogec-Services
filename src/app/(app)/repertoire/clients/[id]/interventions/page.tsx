import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { requireAdmin } from "@/lib/auth";
import { FilAjouter } from "@/components/fil-extra-context";
import { Onglets } from "../../previsionnel/onglets";
import { InterventionsVue } from "../../interventions-vue";
import { PrevisionnelVue, anneePrevisionnel } from "../../previsionnel/previsionnel-vue";

export default async function InterventionsSitePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ annee?: string; vue?: string; an?: string }>;
}) {
  await requireAdmin();
  const { id } = await params;
  const { annee, vue, an } = await searchParams;
  const base = `/repertoire/clients/${id}/interventions`;
  const supabase = await createClient();
  const { data: site } = await supabase.from("sites_view").select("id, nom, site, hors_contrat").eq("id", id).single();
  if (!site) notFound();

  return (
    <div>
      <FilAjouter
        maillons={[
          { nom: site.nom, href: `/repertoire/clients/groupe/${encodeURIComponent(site.nom)}?horsContrat=${site.hors_contrat ? 1 : 0}` },
          { nom: site.site || "Site sans nom", href: `/repertoire/clients/${id}` },
          { nom: "Interventions" },
        ]}
      />
      <div className="mb-5">
        <h1 className="mb-1 text-2xl font-bold tracking-tight text-slate-900">Interventions</h1>
        <p className="text-sm text-slate-500">{[site.nom, site.site].filter(Boolean).join(" — ")}</p>
      </div>
      <Onglets base={base} vue={vue} />
      {vue === "previsionnel" ? (
        <PrevisionnelVue cible={{ siteId: id }} annee={anneePrevisionnel(an)} lienAnnee={(a) => `${base}?vue=previsionnel&an=${a}`} />
      ) : (
        <InterventionsVue sites={[{ id: site.id, libelle: site.site }]} annee={annee} base={base} />
      )}
    </div>
  );
}
