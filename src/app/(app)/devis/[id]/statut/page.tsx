import { notFound } from "next/navigation";
import { requireAdminOuAccueil } from "@/lib/auth";
import { getCurrentProfile } from "@/lib/profile";
import { createClient } from "@/lib/supabase/server";
import type { Site, Tables } from "@/lib/types";
import { sommeDurees } from "@/lib/bi/format";
import { calculerTotaux, type LigneCommande } from "@/lib/commandes-fournisseur/format";
import { STATUTS_BI_REALISE } from "../../statut";
import { StatutDevisForm } from "./statut-form";
import { dateCreneauAffichee } from "@/lib/devis/suivi-execution";
import { Poles } from "@/lib/bi/constants";
import { contactsAvecCourriel } from "@/lib/repertoire/contacts-courriel";

export default async function StatutDevisPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdminOuAccueil();
  const { id } = await params;

  const profile = await getCurrentProfile();
  const supabase = await createClient();
  const { data: devis } = await supabase.from("devis").select("*").eq("id", id).single();
  if (!devis) notFound();

  const [{ data: site }, { data: bons }, { data: equipements }, { data: commandes }] = await Promise.all([
    supabase.from("sites").select("*").eq("id", devis.site_id).single(),
    supabase
      .from("bons_intervention")
      .select("id, numero, statut, date_intervention, date_debut, date_fin, temps_passe, nombre_deplacements")
      .eq("devis_id", id),
    supabase.from("equipements").select("id, nom, numero_equipement, localisation").eq("site_id", devis.site_id).order("nom"),
    supabase
      .from("commandes_fournisseur")
      .select("id, numero, brouillon, fournisseur_id, lignes, taux_tva, date_livraison_prevue")
      .eq("devis_id", id)
      .order("created_at", { ascending: false }),
  ]);
  const { data: revisions } = await supabase
    .from("devis_revisions")
    .select("id, numero, created_at, revise_par")
    .eq("devis_id", id)
    .order("created_at", { ascending: false });
  const { count: nbCreneaux } = await supabase
    .from("creneaux_planning")
    .select("id", { count: "exact", head: true })
    .eq("devis_id", id);
  const { data: creneauxDevis } = await supabase.from("creneaux_planning").select("date").eq("devis_id", id).eq("annule", false);
  const dateCreneau = dateCreneauAffichee((creneauxDevis ?? []).map((c) => c.date));
  const numeroBiOrigine = (devis.signalement_bi ?? "").split("|")[0].trim();
  const { data: biOrigine } = numeroBiOrigine
    ? await supabase.from("bons_intervention").select("numero, date_intervention, statut, pole, techniciens, equipement_nom, equipement_localisation, compte_rendu, etat_equipement, signataire").eq("numero", numeroBiOrigine).maybeSingle()
    : { data: null };
  const normaliser = (s: string) => s.toLowerCase().split(/\s+/).filter(Boolean).sort().join(" ");
  const signataire = normaliser(biOrigine?.signataire ?? "");
  const contactSignataire = signataire ? contactsAvecCourriel(site as Record<string, unknown> | null).find((c) => normaliser(c.nom) === signataire) : undefined;
  const bonsRealises = (bons ?? []).filter((b) => STATUTS_BI_REALISE.has(b.statut));
  const realise = bonsRealises.length > 0 || Boolean(devis.bi_reference_historique);

  // Une seule date d'exécution a du sens à l'affichage : la plus
  // récente intervention réalisée (date_intervention sinon date_fin/
  // date_debut pour les pôles à période).
  const datesExecution = bonsRealises
    .map((b) => b.date_intervention || b.date_fin || b.date_debut)
    .filter(Boolean)
    .sort();
  const dateHistorique = /(\d{2}\/\d{2}\/\d{4})$/.exec(devis.bi_reference_historique ?? "")?.[1] ?? "";
  const dateExecution = datesExecution[datesExecution.length - 1] ?? dateHistorique;
  const heuresExecutees = sommeDurees(bonsRealises.map((b) => b.temps_passe));
  const deplacementsExecutes = bonsRealises.reduce((n, b) => n + (b.nombre_deplacements ?? 0), 0);

  const fournisseurIds = [...new Set((commandes ?? []).map((c) => c.fournisseur_id))];
  const { data: fournisseurs } =
    fournisseurIds.length > 0
      ? await supabase.from("fournisseurs").select("id, nom").in("id", fournisseurIds)
      : { data: [] };
  const fournisseurParId = new Map((fournisseurs ?? []).map((f) => [f.id, f.nom]));
  const livraisonPrevue = (commandes ?? [])
    .filter((c) => !c.brouillon && c.date_livraison_prevue)
    .map((c) => c.date_livraison_prevue)
    .sort()
    .pop() ?? "";
  const commandesFournisseur = (commandes ?? []).map((c) => ({
    id: c.id,
    numero: c.brouillon ? "Commande en cours" : c.numero,
    fournisseurNom: fournisseurParId.get(c.fournisseur_id) ?? "",
    montantTtc: calculerTotaux((c.lignes as unknown as LigneCommande[]) ?? [], c.taux_tva).ttc,
  }));

  return (
    <StatutDevisForm
      devis={devis as Tables<"devis">}
      livraisonPrevue={livraisonPrevue}
      dateCreneau={dateCreneau}
      site={site as Pick<Site, "nom" | "site"> | null}
      emailClient={contactSignataire?.email || devis.email_responsable_contrat || site?.courriel_responsable || ""}
      realise={realise}
      equipements={equipements ?? []}
      commandesFournisseur={commandesFournisseur}
      bonsIntervention={(bons ?? []).map((b) => ({ id: b.id, numero: b.numero, statut: b.statut }))}
      dateExecution={dateExecution}
      heuresExecutees={heuresExecutees}
      deplacementsExecutes={deplacementsExecutes}
      isAdmin={profile?.role === "admin"}
      nbCreneaux={nbCreneaux ?? 0}
      biOrigine={
        biOrigine && biOrigine.statut !== "brouillon"
          ? {
              numero: biOrigine.numero,
              date: biOrigine.date_intervention,
              depannage: String(biOrigine.pole) === String(Poles.depannage),
              techniciens: (biOrigine.techniciens as string[] | null) ?? [],
              equipement: biOrigine.equipement_nom ?? "",
              localisation: biOrigine.equipement_localisation ?? "",
              compteRendu: biOrigine.compte_rendu ?? "",
              horsService: ((biOrigine.etat_equipement as string[] | null) ?? []).includes("hors_service"),
            }
          : null
      }
      revisions={(revisions ?? []).map((r) => ({
        id: r.id,
        numero: r.numero,
        date: new Date(r.created_at).toLocaleDateString("fr-FR"),
        revisePar: r.revise_par,
      }))}
    />
  );
}
