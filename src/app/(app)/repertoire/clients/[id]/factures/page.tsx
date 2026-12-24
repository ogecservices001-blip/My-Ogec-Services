import { notFound } from "next/navigation";
import { requireAdminOuAccueil } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { FilAjouter } from "@/components/fil-extra-context";
import { aujourdhuiReunion } from "@/lib/devis/suivi-commercial";
import { chargerFacturesSites } from "@/lib/facturation/factures-sites";
import { FacturesVue } from "../../factures-vue";

export default async function FacturesSitePage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdminOuAccueil();
  const { id } = await params;
  const supabase = await createClient();
  const { data: s } = await supabase.from("sites_view").select("id, nom, site, hors_contrat").eq("id", id).single();
  if (!s) notFound();
  const lignes = await chargerFacturesSites(supabase, [s.id], aujourdhuiReunion());
  return (
    <div>
      <FilAjouter
        maillons={[
          { nom: s.nom, href: `/repertoire/clients/groupe/${encodeURIComponent(s.nom)}?horsContrat=${s.hors_contrat ? 1 : 0}` },
          { nom: s.site || "Site sans nom", href: `/repertoire/clients/${id}` },
          { nom: "Factures" },
        ]}
      />
      <h1 className="mb-1 text-2xl font-bold tracking-tight text-slate-900">Factures et encaissements</h1>
      <p className="mb-5 text-sm text-slate-500">{[s.nom, s.site].filter(Boolean).join(" — ")}</p>
      <FacturesVue lignes={lignes} plusieursSites={false} />
    </div>
  );
}
