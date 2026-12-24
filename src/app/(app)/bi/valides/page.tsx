import { requireAdminOuAccueil } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { montantBi, STATUTS_BI_VALIDES as STATUTS_VALIDES } from "@/lib/facturation/ca-facturable";
import { COLONNES_SITE_CONTRAT, forfaitVisite, type SiteContrat } from "@/lib/facturation/contrat-visite";
import { montantAFacturer } from "@/lib/devis/facturation-partielle";
import { chargerTarifRegieDefaut, tauxDuBi } from "@/lib/facturation/tarif-regie";
import { BonsValidesTableau } from "./bons-valides";

export default async function BiValidesPage() {
  await requireAdminOuAccueil();
  const supabase = await createClient();

  const { data: bons } = await supabase
    .from("bons_intervention")
    .select(
      "id, numero, statut, pole, client_nom, site, equipement_nom, equipement_localisation, updated_at, classement, mois_facturation, site_id, devis_id, temps_passe, nombre_deplacements, prestas, interventions_supplementaires, taux_horaire_facture, forfait_deplacement_facture, visite_total, facture_numero, facture_le",
    )
    .in("statut", STATUTS_VALIDES)
    .order("updated_at", { ascending: false });

  const siteIds = [...new Set((bons ?? []).map((b) => b.site_id).filter((id): id is string => Boolean(id)))];
  const { data: sites } =
    siteIds.length > 0
      ? await supabase.from("sites").select(`id, n_affaire, taux_horaire_regie, forfait_deplacement, ${COLONNES_SITE_CONTRAT}`).in("id", siteIds)
      : { data: [] };
  const tauxParSite = new Map((sites ?? []).map((s) => [s.id, s]));
  const defaut = await chargerTarifRegieDefaut(supabase);
  const devisIds = [...new Set((bons ?? []).map((b) => b.devis_id).filter((id): id is string => Boolean(id)))];
  const { data: devis } =
    devisIds.length > 0
      ? await supabase.from("devis").select("id, numero, mois_facturation, montant, facturation_partielle, montant_facture, facture_numero, facture_le").in("id", devisIds)
      : { data: [] };
  const devisParId = new Map((devis ?? []).map((d) => [d.id, d]));

  // Prestation sur devis : aucun montant ici, le prix est celui du devis.
  const lignes = (bons ?? []).map((b) => ({
    ...b,
    montantHt:
      b.classement === "maintenance"
        ? (() => {
            const s = b.site_id ? tauxParSite.get(b.site_id) : undefined;
            return s ? forfaitVisite(s as unknown as SiteContrat, b.visite_total) : null;
          })()
        : montantBi(b, tauxDuBi(b, b.site_id ? tauxParSite.get(b.site_id) : null, defaut)),
    devis: (() => {
      const d = b.devis_id ? devisParId.get(b.devis_id) : undefined;
      return d ? { id: d.id, numero: d.numero, mois: d.mois_facturation ?? "", montant: montantAFacturer(d) } : null;
    })(),
    factureNumero: b.facture_numero || (b.devis_id ? devisParId.get(b.devis_id)?.facture_numero : "") || "",
    factureLe: (b.facture_numero ? b.facture_le : b.devis_id ? devisParId.get(b.devis_id)?.facture_le : null) ?? "",
  }));

  return <BonsValidesTableau bons={lignes} />;
}
