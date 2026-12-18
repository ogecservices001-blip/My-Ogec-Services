import { createClient } from "@/lib/supabase/server";
import { requireAdmin } from "@/lib/auth";
import { FilAjouter } from "@/components/fil-extra-context";
import { InterventionsVue } from "../../../interventions-vue";
import { Onglets } from "../../../previsionnel/onglets";
import { PrevisionnelVue, anneePrevisionnel } from "../../../previsionnel/previsionnel-vue";

export default async function InterventionsGroupePage({
  params,
  searchParams,
}: {
  params: Promise<{ nom: string }>;
  searchParams: Promise<{ horsContrat?: string; annee?: string; vue?: string; an?: string }>;
}) {
  await requireAdmin();
  const { nom } = await params;
  const nomDecode = decodeURIComponent(nom);
  const { horsContrat: horsContratParam, annee, vue, an } = await searchParams;
  const horsContrat = horsContratParam === "1";
  const supabase = await createClient();
  const { data: sites } = await supabase
    .from("sites_view")
    .select("id, site, n_affaire")
    .eq("nom", nomDecode)
    .eq("hors_contrat", horsContrat)
    .order("n_affaire");
  const liste = (sites ?? []).map((s) => ({ id: s.id, libelle: [s.n_affaire, s.site].filter(Boolean).join(" ") }));

  return (
    <div>
      <FilAjouter
        maillons={[
          { nom: nomDecode, href: `/repertoire/clients/groupe/${encodeURIComponent(nomDecode)}?horsContrat=${horsContrat ? 1 : 0}` },
          { nom: "Interventions" },
        ]}
      />
      <div className="mb-5">
        <h1 className="mb-1 text-2xl font-bold tracking-tight text-slate-900">Interventions</h1>
        <p className="text-sm text-slate-500">
          {nomDecode} — {liste.length} site{liste.length > 1 ? "s" : ""}
        </p>
      </div>
      <Onglets base={`/repertoire/clients/groupe/${encodeURIComponent(nomDecode)}/interventions?horsContrat=${horsContrat ? 1 : 0}`} vue={vue} />
      {vue === "previsionnel" ? (
        <PrevisionnelVue
          cible={{ groupe: nomDecode }}
          annee={anneePrevisionnel(an)}
          lienAnnee={(a) => `/repertoire/clients/groupe/${encodeURIComponent(nomDecode)}/interventions?horsContrat=${horsContrat ? 1 : 0}&vue=previsionnel&an=${a}`}
        />
      ) : (
        <InterventionsVue
          sites={liste}
          annee={annee}
          base={`/repertoire/clients/groupe/${encodeURIComponent(nomDecode)}/interventions?horsContrat=${horsContrat ? 1 : 0}`}
        />
      )}
    </div>
  );
}
