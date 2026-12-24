import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { aujourdhuiReunion } from "@/lib/devis/suivi-commercial";
import { COLONNES_ENCAISSEMENT, COLONNES_FACTURE, type Encaissement, type FactureRegistre } from "@/lib/facturation/registre";
import { COLONNES_RELANCE, type RelanceFacture } from "@/lib/facturation/relances";
import { VueEncaissements } from "./vue";

export default async function SuiviEncaissementPage({ searchParams }: { searchParams: Promise<{ facture?: string }> }) {
  const profile = await requireAdmin();
  const supabase = await createClient();
  const [{ data: factures }, { data: encaissements }, { data: sites }, { data: relances }] = await Promise.all([
    supabase.from("factures").select(COLONNES_FACTURE).order("annee", { ascending: false }).order("chrono", { ascending: false }),
    supabase.from("encaissements").select(COLONNES_ENCAISSEMENT).order("date_encaissement"),
    supabase.from("sites").select("id, nom, site, n_affaire, conditions_paiement, courriel_interlocuteur_facturation, courriel_responsable").order("nom"),
    supabase.from("relances_factures").select(COLONNES_RELANCE).order("relance_le"),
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
        courriel: (s.courriel_interlocuteur_facturation || s.courriel_responsable || "").trim(),
      }))}
      relances={(relances ?? []) as unknown as RelanceFacture[]}
      nomUtilisateur={profile.name}
      factureOuverte={(await searchParams).facture ?? null}
      aujourdhui={aujourdhuiReunion()}
    />
  );
}
