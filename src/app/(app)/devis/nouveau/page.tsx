import { estLigneRegieDefaut } from "@/lib/facturation/tarif-regie";
import { requireAdminOuAccueil } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { NATURES_DEVIS_SELECTIONNABLES } from "@/lib/devis/constants";
import { ModalEcran } from "@/components/modal-ecran";
import { coutRevientDefaut, remiseDuDevis, type CoutRevient } from "@/lib/devis/pricing";
import { indiceSuivant } from "@/lib/devis/numerotation";
import { chargerDevisAEtablir } from "@/lib/bi/devis-a-etablir";
import { pavesDuDevis, type PaveDevis } from "@/lib/devis/paves";
import { tauxHoraireDepuisArticles, type ArticlePU } from "@/lib/devis/referentiel-pu";
import { NouveauDevisForm } from "./nouveau-devis-form";
import { fichiersDevisFournisseurs } from "@/lib/devis/devis-fournisseurs";

export default async function NouveauDevisPage({
  searchParams,
}: {
  searchParams: Promise<{
    brouillonId?: string;
    reviserId?: string;
    siteId?: string;
    signalement?: string;
  }>;
}) {
  await requireAdminOuAccueil();
  const { brouillonId, reviserId, siteId, signalement } = await searchParams;
  const supabase = await createClient();

  const [{ data: sites }, { data: articlesBruts }, prefillSite, brouillon, revision] = await Promise.all([
    supabase.from("sites_view").select("id, nom, site, n_affaire, hors_contrat").order("nom"),
    supabase.from("referentiel_pu").select("*").order("ordre").order("created_at"),
    siteId ? chargerPrefillSite(supabase, siteId) : Promise.resolve(null),
    brouillonId ? chargerBrouillon(supabase, brouillonId) : Promise.resolve(null),
    reviserId ? chargerBrouillon(supabase, reviserId) : Promise.resolve(null),
  ]);
  const { data: fournisseurs } = await supabase.from("fournisseurs").select("id, nom").order("nom");
  const sousTraitants = (fournisseurs ?? []).map((f) => ({ id: f.id, nom: f.nom }));
  const { data: rh } = await supabase.from("rh_parametres").select("panier_montant, panier_seuil_heures").eq("id", 1).maybeSingle();
  const panier = { montant: Number(rh?.panier_montant ?? 0), seuilHeures: Number(rh?.panier_seuil_heures ?? 5) };
  const articles = ((articlesBruts as ArticlePU[] | null) ?? []).filter((a) => !estLigneRegieDefaut(a));
  const tauxReferentiel = tauxHoraireDepuisArticles(articles);
  if (revision) {
    return (
      <ModalEcran titre={`Réviser le devis ${revision.numero}`} hrefFermer={`/devis/${revision.id}/statut`} large enLigne>
        <NouveauDevisForm
          sites={(sites ?? []).map((s) => ({ id: s.id, nom: s.nom, site: s.site, n_affaire: s.n_affaire, horsContrat: s.hors_contrat }))}
          natures={Object.entries(NATURES_DEVIS_SELECTIONNABLES).map(([valeur, label]) => ({ valeur, label }))}
          prefill={null}
          articles={articles}
          tauxReferentiel={tauxReferentiel}
          panier={panier}
          sousTraitants={sousTraitants}
          brouillon={revision}
          revision={{ indiceSuivant: indiceSuivant(revision.indiceRevision), commande: revision.commande }}
        />
      </ModalEcran>
    );
  }
  const aEtablir = signalement && siteId ? (await chargerDevisAEtablir([siteId])).find((a) => a.biNumero === signalement) : undefined;
  const pavesSignales: PaveDevis[] = (aEtablir?.entrees ?? []).map((e) => ({
    equipementId: e.equipementId,
    equipementNom: e.equipementNom,
    localisation: e.localisation,
    libelle: e.objet || e.compteRendu,
    nature: "",
    lignes: [],
  }));
  const prefill = prefillSite
    ? { ...prefillSite, paves: pavesSignales, signalementBi: signalement ?? "", equipementSignale: aEtablir?.equipementNom ?? "" }
    : null;

  return (
    <ModalEcran titre={brouillon ? "Reprendre le devis en cours" : "Nouveau devis"} hrefFermer="/devis" large enLigne>
      <NouveauDevisForm
        sites={(sites ?? []).map((s) => ({ id: s.id, nom: s.nom, site: s.site, n_affaire: s.n_affaire, horsContrat: s.hors_contrat }))}
        natures={Object.entries(NATURES_DEVIS_SELECTIONNABLES).map(([valeur, label]) => ({ valeur, label }))}
        prefill={prefill}
        articles={articles}
        tauxReferentiel={tauxReferentiel}
          panier={panier}
          sousTraitants={sousTraitants}
        brouillon={brouillon}
      />
    </ModalEcran>
  );
}

async function chargerBrouillon(supabase: Awaited<ReturnType<typeof createClient>>, id: string) {
  const { data: devis } = await supabase.from("devis").select("*").eq("id", id).single();
  if (!devis) return null;
  const { data: site } = await supabase.from("sites_view").select("id, nom, hors_contrat").eq("id", devis.site_id).single();
  if (!site) return null;
  return {
    id: devis.id,
    numero: devis.numero,
    indiceRevision: devis.indice_revision,
    commande: Boolean(devis.date_commande_client) || devis.annule,
    siteId: devis.site_id,
    clientNom: site.nom,
    type: (site.hors_contrat ? "hors" : "sous") as "hors" | "sous",
    paves: pavesDuDevis(devis),
    coutRevient: (devis.cout_revient as unknown as CoutRevient) ?? coutRevientDefaut(),
    remise: remiseDuDevis(devis),
    delaiApprovisionnement: devis.delai_approvisionnement,
    note: devis.note,
    devisFournisseurs: fichiersDevisFournisseurs(devis.devis_fournisseurs),
  };
}

async function chargerPrefillSite(
  supabase: Awaited<ReturnType<typeof createClient>>,
  siteId: string,
) {
  const { data: site } = await supabase.from("sites_view").select("id, nom, hors_contrat").eq("id", siteId).single();
  if (!site) return null;
  return {
    siteId: site.id,
    clientNom: site.nom,
    type: (site.hors_contrat ? "hors" : "sous") as "hors" | "sous",
  };
}
