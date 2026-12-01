import { requireAdminOuAccueil } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { anneeEnCours, calculerLignesAuditHeures } from "./calcul";
import { AuditHeuresTableau } from "./tableau";

export default async function AuditHeuresPage({ searchParams }: { searchParams: Promise<{ annee?: string }> }) {
  await requireAdminOuAccueil();
  const { annee: anneeParam } = await searchParams;
  const demandee = Number(anneeParam);
  const annee = Number.isInteger(demandee) && demandee >= 2000 && demandee <= 2100 ? demandee : anneeEnCours();
  const supabase = await createClient();
  const lignes = await calculerLignesAuditHeures(supabase, annee);

  return <AuditHeuresTableau lignes={lignes} annee={annee} />;
}
