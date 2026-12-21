import { requireAdminOuAccueil } from "@/lib/auth";
import { localisationsDesDemandes } from "@/lib/depannage/motifs";
import { createClient } from "@/lib/supabase/server";
import type { Tables } from "@/lib/types";
import { DepannagesListe } from "../depannages-liste";
import { chargerDevisEnCoursParEquipement } from "@/lib/devis/en-cours";

export default async function DepannagesTraiteesPage() {
  await requireAdminOuAccueil();
  const supabase = await createClient();
  const [{ data }, { data: techniciens }, devisEnCours] = await Promise.all([
    supabase.from("demandes_depannage").select("*").order("date_creation", { ascending: false }),
    supabase.from("profiles").select("id, name, portable"),
    chargerDevisEnCoursParEquipement(),
  ]);

  const biIds = [...new Set((data ?? []).map((d) => d.bon_intervention_id).filter((x): x is string => Boolean(x)))];
  const { data: bons } = biIds.length
    ? await supabase.from("bons_intervention").select("id, numero").in("id", biIds)
    : { data: [] as { id: string; numero: string }[] };
  const numeroBi: Record<string, string> = {};
  for (const b of bons ?? []) numeroBi[b.id] = b.numero || "BI (brouillon)";

  const techniciensParId: Record<string, { name: string; portable: string }> = {};
  for (const t of techniciens ?? []) techniciensParId[t.id] = { name: t.name, portable: t.portable };

  return (
    <DepannagesListe
      demandes={(data ?? []) as Tables<"demandes_depannage">[]}
      techniciensParId={techniciensParId}
      isAdmin
      vue="traitees"
      numeroBi={numeroBi}
      devisEnCours={devisEnCours}
      localisations={await localisationsDesDemandes(supabase, data ?? [])}
    />
  );
}
