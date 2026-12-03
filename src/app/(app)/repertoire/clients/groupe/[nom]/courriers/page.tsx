import { requireAdminOuAccueil } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { FilAjouter } from "@/components/fil-extra-context";
import { CourriersVue } from "../../../courriers-vue";
import { chargerCourriers } from "../../../charger-courriers";

export default async function CourriersClientPage({
  params,
  searchParams,
}: {
  params: Promise<{ nom: string }>;
  searchParams: Promise<{ horsContrat?: string }>;
}) {
  await requireAdminOuAccueil();
  const { nom } = await params;
  const nomDecode = decodeURIComponent(nom);
  const horsContrat = (await searchParams).horsContrat === "1";
  const supabase = await createClient();
  const { data } = await supabase.from("sites_view").select("id, site").eq("nom", nomDecode).eq("hors_contrat", horsContrat).order("site");
  const sites = (data ?? []).map((s) => ({ id: s.id as string, site: s.site as string }));
  const courriers = await chargerCourriers(supabase, sites);
  return (
    <div>
      <FilAjouter maillons={[{ nom: nomDecode, href: `/repertoire/clients/groupe/${nom}?horsContrat=${horsContrat ? 1 : 0}` }, { nom: "Courrier / Échanges" }]} />
      <h1 className="mb-1 text-2xl font-bold tracking-tight text-slate-900">Courrier / Échanges</h1>
      <p className="mb-5 text-sm text-slate-500">{nomDecode} — tous les sites</p>
      <CourriersVue courriers={courriers} sites={sites} />
    </div>
  );
}
