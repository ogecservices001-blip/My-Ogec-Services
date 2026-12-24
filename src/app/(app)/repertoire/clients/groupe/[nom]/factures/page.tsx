import { requireAdminOuAccueil } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { FilAjouter } from "@/components/fil-extra-context";
import { aujourdhuiReunion } from "@/lib/devis/suivi-commercial";
import { chargerFacturesSites } from "@/lib/facturation/factures-sites";
import { FacturesVue } from "../../../factures-vue";

export default async function FacturesClientPage({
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
  const { data } = await supabase.from("sites_view").select("id").eq("nom", nomDecode).eq("hors_contrat", horsContrat);
  const lignes = await chargerFacturesSites(supabase, (data ?? []).map((s) => s.id as string), aujourdhuiReunion());
  return (
    <div>
      <FilAjouter maillons={[{ nom: nomDecode, href: `/repertoire/clients/groupe/${nom}?horsContrat=${horsContrat ? 1 : 0}` }, { nom: "Factures" }]} />
      <h1 className="mb-1 text-2xl font-bold tracking-tight text-slate-900">Factures et encaissements</h1>
      <p className="mb-5 text-sm text-slate-500">{nomDecode} — tous les sites</p>
      <FacturesVue lignes={lignes} plusieursSites />
    </div>
  );
}
