import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { chargerCaFacturable } from "@/lib/facturation/ca-facturable";
import { aujourdhuiReunion } from "@/lib/devis/suivi-commercial";
import { VueFacturation } from "./vue";

export default async function AFacturerPage() {
  await requireAdmin();
  const supabase = await createClient();
  const lignes = (await chargerCaFacturable(supabase)).filter((l) => !l.factureNumero);
  return <VueFacturation lignes={lignes} mode="a-facturer" aujourdhui={aujourdhuiReunion()} />;
}
