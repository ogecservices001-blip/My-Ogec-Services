import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { aujourdhuiReunion } from "@/lib/devis/suivi-commercial";
import { COLONNES_ENCAISSEMENT, COLONNES_FACTURE, type Encaissement, type FactureRegistre } from "@/lib/facturation/registre";
import { VueEncaissements } from "./vue";

export default async function SuiviEncaissementPage() {
  await requireAdmin();
  const supabase = await createClient();
  const [{ data: factures }, { data: encaissements }, { data: sites }] = await Promise.all([
    supabase.from("factures").select(COLONNES_FACTURE).order("annee", { ascending: false }).order("chrono", { ascending: false }),
    supabase.from("encaissements").select(COLONNES_ENCAISSEMENT).order("date_encaissement"),
    supabase.from("sites").select("id, nom, site, n_affaire, conditions_paiement").order("nom"),
  ]);
  return (
    <VueEncaissements
      factures={(factures ?? []) as unknown as FactureRegistre[]}
      encaissements={(encaissements ?? []) as unknown as Encaissement[]}
      sites={(sites ?? []).map((s) => ({
        id: s.id,
        nom: s.nom ?? "",
        site: s.site ?? "",
        n_affaire: s.n_affaire ?? "",
        conditions_paiement: s.conditions_paiement ?? "",
      }))}
      aujourdhui={aujourdhuiReunion()}
    />
  );
}
