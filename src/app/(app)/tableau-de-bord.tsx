import { Suspense } from "react";
import { avecHeure } from "@/lib/depannage/heure";
import Link from "next/link";
import {
  CalendarClock,
  CalendarPlus,
  ShieldCheck,
  ClipboardCheck,
  ClipboardList,
  Cog,
  Euro,
  FileClock,
  FilePen,
  FileSignature,
  Percent,
  Receipt,
  TriangleAlert,
  Wrench,
  type LucideIcon,
} from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { Statuts, labelPole } from "@/lib/bi/constants";
import { ajouterJours, formaterJourCourt, lundiDeLaSemaine } from "@/lib/planning/dates";
import { TuileTaches, type TacheAccueil } from "./tuile-taches";
import { STATUTS_BI_REALISE } from "./devis/statut";
import { motifPrincipal, transformation } from "@/lib/devis/suivi-commercial";
import { LIBELLE_SOURCE_INCIDENT, type SourceIncident } from "@/lib/incidents";
import { chargerCaFacturable } from "@/lib/facturation/ca-facturable";
import { calculerEcheance, MOIS_PREAVIS, type SiteContrat } from "@/lib/repertoire/echeances-contrats";
import { chargerSuiviDesenfumage } from "@/lib/gmao/desenfumage";
import { chargerVisitesAPlanifier } from "@/lib/planning/visites-a-planifier";
import { chargerParcCerfa, classerParc } from "./cerfa/donnees-parc";
import { interventionsSansDemande } from "@/lib/planning/sans-demande";
import { COLONNES_ENCAISSEMENT, COLONNES_FACTURE, ancienneteDe, calculerSoldes, type Encaissement, type FactureRegistre } from "@/lib/facturation/registre";
import { chargerDevisAEtablir } from "@/lib/bi/devis-a-etablir";
import { COLONNES_RELANCE, etatRelance, type RelanceFacture } from "@/lib/facturation/relances";

const JOURS_BROUILLON_OUBLIE = 3;
const MAX_LIGNES = 5;

type Ligne = { id: string; href: string; titre: string; detail: string; alerte?: boolean };

/// Date du jour à La Réunion (le serveur tourne en UTC).
function aujourdhuiReunion(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Indian/Reunion" }).format(new Date());
}

/// « 26/11/2026 » → « 2026-11-26 » ; vide si illisible.
function isoDepuisFr(d: string): string {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})/.exec((d ?? "").trim());
  return m ? `${m[3]}-${m[2]}-${m[1]}` : "";
}

function joursDepuis(iso: string, jour: string): number {
  return Math.floor((Date.parse(`${jour}T00:00:00Z`) - Date.parse(`${iso.slice(0, 10)}T00:00:00Z`)) / 86_400_000);
}

const clientSite = (client: string, site: string) => [client, site].filter(Boolean).join(" — ");

/// Accueil des administrateurs : ce qui attend une action du bureau.
export async function TableauDeBord({ prenom }: { prenom: string }) {
  const jour = aujourdhuiReunion();
  const supabase = await createClient();

  const [
    { data: biAVerifier },
    { data: depannages },
    { data: devis },
    { data: bonsDevis },
    { data: equipements },
    { data: demandesRdv },
    { data: brouillons },
  ] = await Promise.all([
    supabase
      .from("bons_intervention")
      .select("id, numero, pole, client_nom, site, created_by, date_signature, updated_at")
      .in("statut", [Statuts.aVerifier, Statuts.erreurSync])
      .order("updated_at", { ascending: true }),
    supabase
      .from("demandes_depannage")
      .select("id, numero, client_nom, client_site, equipement_nom, date_creation, date_intervention_prevue, heure_intervention_prevue, intervenant_id, bon_intervention_id")
      .eq("statut", "nouvelle")
      .order("date_creation", { ascending: true }),
    supabase
      .from("devis")
      .select("id, numero, site_id, libelle, montant, date_devis, created_at, date_commande_client, mois_facturation, annule, bi_reference_historique, rappel_relance, prochaine_relance, perdu_le, motif_perte"),
    supabase.from("bons_intervention").select("devis_id, statut").not("devis_id", "is", null),
    supabase
      .from("equipements")
      .select("id, nom, site_id, created_at")
      .eq("a_valider", true)
      .order("created_at", { ascending: true }),
    supabase
      .from("demandes_validation_client")
      .select("id, client_nom, site, statut, traite_le, jours, envoye_le, motif_remplacement")
      .in("statut", ["attente", "autre_date", "remplacee"]),
    supabase
      .from("bons_intervention")
      .select("id, pole, client_nom, site, created_by, updated_at")
      .eq("statut", Statuts.brouillon)
      .order("updated_at", { ascending: true }),
  ]);

  const [suiviDesenfumage, parcCerfa, devisAEtablir] = await Promise.all([chargerSuiviDesenfumage(supabase, jour), chargerParcCerfa(), chargerDevisAEtablir()]);
  const lignesAEtablir: Ligne[] = devisAEtablir.map((d) => ({
    id: d.biId,
    href: "/devis/a-etablir",
    titre: [d.clientNom, d.site].filter(Boolean).join(" — "),
    detail: [d.equipementNom, d.biNumero].filter(Boolean).join(" · "),
  }));
  const cerfa = classerParc(parcCerfa);
  const controles = {
    desenfumageRetard: suiviDesenfumage.filter((d) => d.etat === "retard").length,
    desenfumageMois: suiviDesenfumage.filter((d) => d.etat === "bientot").length,
    desenfumageASaisir: suiviDesenfumage.filter((d) => d.etat === "a_completer").length,
    cerfaRetard: cerfa.enRetard.length,
    cerfaMois: cerfa.dansLeMois.length,
  };

  const encaissement = await chargerResumeEncaissement(supabase, jour);
  const moisFacturation = `${jour.slice(5, 7)}-${jour.slice(0, 4)}`;
  const caDuMois = (await chargerCaFacturable(supabase)).filter((l) => l.mois === moisFacturation);

  const [{ data: profils }, { data: sites }, { data: incidents }, { data: sitesContrat }] = await Promise.all([
    supabase.from("profiles").select("id, name"),
    supabase.from("sites").select("id, nom, site"),
    supabase.from("incidents").select("id, titre, source, created_at").is("resolu_le", null).order("created_at", { ascending: false }),
    supabase
      .from("sites_view")
      .select("id, nom, site, n_affaire, date_prise_effet_contrat, date_fin_contrat, duree_contrat, montant_contrat_av, denonciation_fin")
      .eq("hors_contrat", false),
  ]);
  const nomProfil = new Map((profils ?? []).map((p) => [p.id, p.name]));

  const { data: creneauxTaches } = await supabase
    .from("creneaux_planning")
    .select("id, date, tache_type, tache_description, client_nom, tache_faite_le, tache_faite_par, tache_commentaire, creneau_techniciens(technicien_id)")
    .neq("tache_type", "")
    .eq("annule", false)
    .or(`and(tache_faite_le.is.null,date.lte.${ajouterJours(jour, 7)}),tache_faite_le.gte.${ajouterJours(jour, -7)}`);
  const taches: TacheAccueil[] = (creneauxTaches ?? [])
    .map((c) => ({
      id: c.id,
      date: c.date,
      titre: [c.tache_type, c.client_nom || c.tache_description].filter(Boolean).join(" — "),
      techniciens: (c.creneau_techniciens ?? []).map((t) => ({ id: t.technicien_id, name: nomProfil.get(t.technicien_id) ?? "?" })),
      faiteLe: c.tache_faite_le,
      faitePar: c.tache_faite_par,
      commentaire: c.tache_commentaire,
      lien: `/planning?semaine=${lundiDeLaSemaine(c.date)}&creneau=${c.id}`,
    }))
    .sort((a, b) => (a.faiteLe ? 1 : 0) - (b.faiteLe ? 1 : 0) || (a.faiteLe && b.faiteLe ? b.faiteLe.localeCompare(a.faiteLe) : a.date.localeCompare(b.date)));
  const siteParId = new Map((sites ?? []).map((s) => [s.id, s]));

  // ---------- BI à vérifier ----------
  const lignesBi: Ligne[] = (biAVerifier ?? []).map((b) => ({
    id: b.id,
    href: `/bi/${b.id}`,
    titre: `${b.numero || "BI"} — ${clientSite(b.client_nom, b.site)}`,
    detail: [labelPole(b.pole), b.created_by].filter(Boolean).join(" · "),
  }));

  // ---------- Dépannages ----------
  const idsBi = [...new Set((depannages ?? []).map((d) => d.bon_intervention_id).filter((x): x is string => Boolean(x)))];
  const { data: biDepannages } = idsBi.length
    ? await supabase.from("bons_intervention").select("id, statut").in("id", idsBi)
    : { data: [] as { id: string; statut: string }[] };
  const biTransmis = new Set((biDepannages ?? []).filter((b) => b.statut !== Statuts.brouillon).map((b) => b.id));
  const ouverts = (depannages ?? []).filter((d) => !(d.bon_intervention_id && biTransmis.has(d.bon_intervention_id)));
  const nonAffectes: Ligne[] = ouverts
    .filter((d) => !d.intervenant_id)
    .map((d) => ({
      id: d.id,
      href: `/depannages/${d.id}`,
      titre: `N°${d.numero} — ${clientSite(d.client_nom, d.client_site)}`,
      detail: `Non affecté · demandé le ${new Date(d.date_creation).toLocaleDateString("fr-FR", { timeZone: "Indian/Reunion" })}`,
      alerte: true,
    }));
  const nonFaits: Ligne[] = ouverts
    .filter((d) => d.intervenant_id && d.date_intervention_prevue && d.date_intervention_prevue < jour)
    .map((d) => ({
      id: d.id,
      href: `/depannages/${d.id}`,
      titre: `N°${d.numero} — ${clientSite(d.client_nom, d.client_site)}`,
      detail: `Prévu le ${formaterJourCourt(d.date_intervention_prevue as string)} · ${nomProfil.get(d.intervenant_id as string) ?? "?"} · pas de BI`,
      alerte: true,
    }));

  const enCours: Ligne[] = ouverts
    .filter((d) => d.intervenant_id && !(d.date_intervention_prevue && d.date_intervention_prevue < jour))
    .sort((a, b) => (a.date_intervention_prevue ?? "9999").localeCompare(b.date_intervention_prevue ?? "9999"))
    .map((d) => ({
      id: d.id,
      href: `/depannages/${d.id}`,
      titre: `N°${d.numero} — ${clientSite(d.client_nom, d.client_site)}`,
      detail: `${d.date_intervention_prevue ? `Prévu le ${avecHeure(formaterJourCourt(d.date_intervention_prevue), d.heure_intervention_prevue)}` : "Sans date"} · ${nomProfil.get(d.intervenant_id as string) ?? "?"}`,
    }));

  // ---------- Devis ----------
  const devisRealises = new Set(
    (bonsDevis ?? []).filter((b) => b.devis_id && STATUTS_BI_REALISE.has(b.statut)).map((b) => b.devis_id as string),
  );
  const devisValides = (devis ?? []).filter((d) => d.numero && !d.annule);
  const libelleDevis = (d: (typeof devisValides)[number]) => {
    const s = siteParId.get(d.site_id);
    return `${d.numero} — ${clientSite(s?.nom ?? "", s?.site ?? "")}`;
  };
  const montant = (m: number | null) =>
    m === null ? "" : `${m.toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} € HT`;

  // Seuls les devis dont le bureau a demandé un rappel, une fois la date
  // arrivée.
  const aRelancer: Ligne[] = devisValides
    .filter(
      (d) =>
        d.rappel_relance &&
        d.prochaine_relance &&
        d.prochaine_relance <= jour &&
        !d.perdu_le &&
        !d.date_commande_client &&
        !d.mois_facturation &&
        !devisRealises.has(d.id) &&
        !d.bi_reference_historique,
    )
    .sort((a, b) => (a.prochaine_relance ?? "").localeCompare(b.prochaine_relance ?? ""))
    .map((d) => ({
      id: d.id,
      href: `/devis/${d.id}/statut`,
      titre: libelleDevis(d),
      detail: [`Relance prévue le ${formaterJourCourt(d.prochaine_relance as string)}`, montant(d.montant), d.libelle]
        .filter(Boolean)
        .join(" · "),
      alerte: joursDepuis(d.prochaine_relance as string, jour) > 7,
    }));

  const anneeEnCours = jour.slice(0, 4);
  const taux = transformation(
    devisValides.map((d) => ({
      annee: (isoDepuisFr(d.date_devis) || d.created_at).slice(0, 4),
      montant: d.montant,
      gagne: Boolean(d.date_commande_client || d.mois_facturation || devisRealises.has(d.id) || d.bi_reference_historique),
      perdu: Boolean(d.perdu_le),
      motifPerte: motifPrincipal(d.motif_perte),
    })),
    anneeEnCours,
  );

  const aFacturer: Ligne[] = devisValides
    .filter((d) => !d.mois_facturation && (devisRealises.has(d.id) || Boolean(d.bi_reference_historique)))
    .map((d) => ({
      id: d.id,
      href: `/devis/${d.id}/statut`,
      titre: libelleDevis(d),
      detail: [montant(d.montant), d.libelle].filter(Boolean).join(" · "),
    }));
  const totalAFacturer = devisValides
    .filter((d) => !d.mois_facturation && (devisRealises.has(d.id) || Boolean(d.bi_reference_historique)))
    .reduce((t, d) => t + (d.montant ?? 0), 0);

  // ---------- Équipements à valider ----------
  const lignesEquipements: Ligne[] = (equipements ?? []).map((e) => {
    const s = siteParId.get(e.site_id);
    return {
      id: e.id,
      href: `/gmao/clients/${e.site_id}/equipements/${e.id}`,
      titre: e.nom,
      detail: clientSite(s?.nom ?? "", s?.site ?? ""),
    };
  });

  // ---------- Créneaux non validés par le client ----------
  const ordreRdv = (d: { statut: string }) => (d.statut === "autre_date" ? 0 : d.statut === "remplacee" ? 1 : 2);
  const lignesDemandesRdv: Ligne[] = (demandesRdv ?? [])
    .filter((d) => d.statut !== "remplacee" || ["modification", "replanification"].includes(d.motif_remplacement))
    .map((d) => {
      const jours = (d.jours as { date: string }[] | null) ?? [];
      const premier = jours[0]?.date ?? "";
      const derniere = jours[jours.length - 1]?.date ?? "";
      return { d, premier, derniere };
    })
    .filter(({ d, derniere }) => (d.statut === "autre_date" ? !d.traite_le : !derniere || derniere >= jour))
    .sort((a, b) => ordreRdv(a.d) - ordreRdv(b.d) || a.premier.localeCompare(b.premier))
    .map(({ d, premier }) => ({
      id: d.id,
      href: "/planning/point-rdv-client",
      titre: clientSite(d.client_nom, d.site),
      detail:
        d.statut === "autre_date"
          ? "Le client propose une autre date : à traiter"
          : d.statut === "remplacee"
            ? `Date modifiée : à re-proposer au client${premier ? ` · intervention le ${formaterJourCourt(premier)}` : ""}`
            : `En attente de réponse du client${premier ? ` · intervention le ${formaterJourCourt(premier)}` : ""}`,
      alerte: d.statut !== "attente",
    }));
  const lignesSansDemande: Ligne[] = (await interventionsSansDemande(supabase, jour)).map((i) => ({
    id: i.cle,
    href: "/planning/point-rdv-client",
    titre: clientSite(i.client_nom, i.site),
    detail: `Pas encore demandé au client${i.jours[0] ? ` · intervention le ${formaterJourCourt(i.jours[0].date)}` : ""}`,
    alerte: true,
  }));
  const lignesRdv: Ligne[] = [...lignesDemandesRdv.filter((l) => l.alerte), ...lignesSansDemande, ...lignesDemandesRdv.filter((l) => !l.alerte)];

  // ---------- Échéances de contrat ----------
  const lignesEcheances: Ligne[] = ((sitesContrat ?? []) as SiteContrat[])
    .map((sc) => calculerEcheance(sc, jour))
    .filter((e) => e.etat === "echu" || e.etat === "a_traiter" || (e.etat === "denonce" && (e.echeance ?? "") >= jour))
    .sort((a, b) => (a.echeance ?? "").localeCompare(b.echeance ?? ""))
    .map((e) => ({
      id: e.siteId,
      href: `/repertoire/clients/${e.siteId}`,
      titre: clientSite(e.client, e.site),
      detail:
        e.etat === "denonce"
          ? `Contrat dénoncé · fin le ${formaterJourCourt(e.echeance as string)}`
          : `${e.etat === "echu" ? "Échu le" : "Échéance le"} ${formaterJourCourt(e.echeance as string)}${e.duree ? ` · ${e.duree}` : ""}`,
      alerte: e.etat === "echu",
    }));

  // ---------- BI oubliés en brouillon ----------
  const lignesBrouillons: Ligne[] = (brouillons ?? [])
    .map((b) => ({ b, age: joursDepuis(b.updated_at, jour) }))
    .filter(({ age }) => age > JOURS_BROUILLON_OUBLIE)
    .map(({ b, age }) => ({
      id: b.id,
      href: `/bi/${b.id}`,
      titre: clientSite(b.client_nom, b.site) || "Sans client",
      detail: [labelPole(b.pole), b.created_by, `dernière modification il y a ${age} jours`].filter(Boolean).join(" · "),
    }));

  const lignesIncidents: Ligne[] = (incidents ?? []).map((i) => ({
    id: i.id,
    href: "/erreurs",
    titre: i.titre,
    detail: `${LIBELLE_SOURCE_INCIDENT[i.source as SourceIncident] ?? i.source} · ${new Date(i.created_at).toLocaleString("fr-FR", { timeZone: "Indian/Reunion", dateStyle: "short", timeStyle: "short" })}`,
    alerte: true,
  }));

  const rien =
    lignesIncidents.length +
    lignesEcheances.length +
    lignesBi.length + nonAffectes.length + nonFaits.length + aRelancer.length + lignesAEtablir.length + aFacturer.length + lignesEquipements.length + lignesRdv.length + lignesBrouillons.length ===
    0;

  return (
    <div className="space-y-5 py-2">
      <div className="flex flex-wrap items-center gap-x-8 gap-y-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">{prenom ? `Bonjour ${prenom}` : "Bonjour"}</h1>
          <p className="text-sm font-semibold text-brand-green-dark">
            {rien ? "Rien en attente : tout est à jour." : "Ce qui attend le bureau"}
          </p>
        </div>
        <Link
          href="/planning"
          className="inline-flex items-center gap-2 rounded-xl bg-brand-green px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-brand-green-dark"
        >
          <CalendarPlus className="h-4 w-4" strokeWidth={2.25} />
          Planification
        </Link>
      </div>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        {lignesIncidents.length > 0 && (
          <Tuile icone={TriangleAlert} couleur="red" titre="Erreurs à traiter" lignes={lignesIncidents} lienTout="/erreurs" vide="" />
        )}
        <Tuile icone={ClipboardCheck} couleur="violet" titre="BI à vérifier" lignes={lignesBi} lienTout="/bi" vide="Aucun BI à vérifier." />
        <TuileTaches taches={taches} jour={jour} />
        <div className="flex flex-col gap-4">
          <Tuile
            icone={Wrench}
            couleur="red"
            titre="Dépannages non affectés"
            lignes={nonAffectes}
            lienTout="/depannages"
            vide="Tous les dépannages ont un technicien."
          />
          <Tuile
            icone={Wrench}
            couleur="orange"
            titre="Dépannages non effectués"
            sousTitre="Date prévue passée, sans BI"
            lignes={nonFaits}
            lienTout="/depannages"
            vide="Aucun dépannage en retard."
          />
        </div>
        <Tuile
          icone={Wrench}
          couleur="green"
          titre="Dépannages en cours"
          sousTitre="Affectés, à faire"
          lignes={enCours}
          lienTout="/depannages"
          vide="Aucun dépannage en cours."
        />
        <Tuile
          icone={CalendarClock}
          couleur="purple"
          titre="Créneaux non validés par le client"
          lignes={lignesRdv}
          lienTout="/planning/point-rdv-client"
          vide="Aucun créneau en attente du client."
        />
        <div className="flex flex-col gap-4">
          <Tuile
            icone={FileClock}
            couleur="amber"
            titre="Devis à relancer"
            sousTitre="Rappels arrivés à échéance"
            lignes={aRelancer}
            lienTout="/devis"
            vide="Aucun devis à relancer."
            maxLignes={2}
            toujoursLien
            className="flex-1"
          />
          <Tuile
            icone={FilePen}
            couleur="amber"
            titre="Devis à établir"
            sousTitre="Signalés par un technicien, sans devis"
            lignes={lignesAEtablir}
            lienTout="/devis/a-etablir"
            vide="Aucun devis à établir."
            maxLignes={2}
            toujoursLien
            className="flex-1"
          />
        </div>
        <Tuile
          icone={Receipt}
          couleur="green"
          titre="Devis à facturer"
          sousTitre={
            totalAFacturer > 0
              ? `Réalisés, pas encore facturables · ${totalAFacturer.toLocaleString("fr-FR", { maximumFractionDigits: 0 })} € HT`
              : "Réalisés, pas encore facturables"
          }
          lignes={aFacturer}
          lienTout="/devis"
          vide="Aucun devis réalisé en attente de facturation."
        />
        <Tuile
          icone={Cog}
          couleur="teal"
          titre="Équipements à valider"
          lignes={lignesEquipements}
          lienTout="/gmao/clients"
          vide="Aucun équipement à valider."
        />
        <Tuile
          icone={FileSignature}
          couleur="amber"
          titre="Contrats à échéance"
          sousTitre={`Dans les ${MOIS_PREAVIS} mois`}
          lignes={lignesEcheances}
          lienTout="/repertoire/echeances-contrats"
          vide="Aucune échéance dans les 3 mois."
          maxLignes={2}
        />
        <Suspense fallback={<TuileVisitesChargement />}>
          <TuileVisites jour={jour} />
        </Suspense>
        <TuileControles {...controles} />
        <TuileTransformation taux={taux} />
        <TuileCaMois lignes={caDuMois} mois={moisFacturation} />
        <TuileEncaissement {...encaissement} />
        <Tuile
          icone={ClipboardList}
          couleur="slate"
          titre="BI oubliés en brouillon"
          sousTitre={`Pas touchés depuis plus de ${JOURS_BROUILLON_OUBLIE} jours`}
          lignes={lignesBrouillons}
          vide="Aucun BI oublié."
        />
      </div>
    </div>
  );
}

const COULEURS: Record<string, { pastille: string; icone: string }> = {
  violet: { pastille: "bg-violet-600", icone: "text-violet-600" },
  red: { pastille: "bg-red-600", icone: "text-red-600" },
  orange: { pastille: "bg-orange-500", icone: "text-orange-500" },
  purple: { pastille: "bg-purple-600", icone: "text-purple-600" },
  amber: { pastille: "bg-amber-500", icone: "text-amber-600" },
  green: { pastille: "bg-brand-green", icone: "text-brand-green" },
  teal: { pastille: "bg-teal-600", icone: "text-teal-600" },
  slate: { pastille: "bg-slate-500", icone: "text-slate-500" },
};

function Tuile({
  icone: Icone,
  couleur,
  titre,
  sousTitre,
  lignes,
  lienTout,
  vide,
  maxLignes = MAX_LIGNES,
  toujoursLien = false,
  className = "",
}: {
  icone: LucideIcon;
  couleur: keyof typeof COULEURS;
  titre: string;
  sousTitre?: string;
  lignes: Ligne[];
  lienTout?: string;
  vide: string;
  maxLignes?: number;
  toujoursLien?: boolean;
  className?: string;
}) {
  const c = COULEURS[couleur];
  const n = lignes.length;
  return (
    <section className={`flex flex-col rounded-2xl border bg-white p-4 shadow-sm ${n ? "border-slate-200/80" : "border-slate-100 opacity-75"} ${className}`}>
      <div className="mb-2 flex items-start justify-between gap-3">
        <div className="min-w-0">
          {lienTout ? (
            <Link href={lienTout} className="flex items-center gap-2 text-sm font-bold text-slate-900 hover:underline">
              <Icone className={`h-4 w-4 shrink-0 ${c.icone}`} strokeWidth={2.25} />
              {titre}
            </Link>
          ) : (
            <p className="flex items-center gap-2 text-sm font-bold text-slate-900">
              <Icone className={`h-4 w-4 shrink-0 ${c.icone}`} strokeWidth={2.25} />
              {titre}
            </p>
          )}
          {sousTitre && <p className="mt-0.5 text-xs text-slate-500">{sousTitre}</p>}
        </div>
        {lienTout ? (
          <Link
            href={lienTout}
            className={`flex h-9 min-w-9 shrink-0 items-center justify-center rounded-xl px-2 text-lg font-bold ${
              n ? `${c.pastille} text-white` : "bg-slate-100 text-slate-400"
            }`}
          >
            {n}
          </Link>
        ) : (
          <span
            className={`flex h-9 min-w-9 shrink-0 items-center justify-center rounded-xl px-2 text-lg font-bold ${
              n ? `${c.pastille} text-white` : "bg-slate-100 text-slate-400"
            }`}
          >
            {n}
          </span>
        )}
      </div>

      {n === 0 ? (
        <p className="py-2 text-sm text-slate-400">{vide}</p>
      ) : (
        <div className="divide-y divide-slate-100">
          {lignes.slice(0, maxLignes).map((l) => (
            <Link key={l.id} href={l.href} className="block py-2 hover:bg-slate-50">
              <p className="truncate text-sm font-semibold text-slate-800">{l.titre}</p>
              <p className={`truncate text-xs ${l.alerte ? "text-red-600" : "text-slate-500"}`}>{l.detail}</p>
            </Link>
          ))}
        </div>
      )}

      {lienTout && (n > 0 || toujoursLien) && (
        <Link href={lienTout} className="mt-auto pt-2 text-sm font-semibold text-brand-green-dark hover:underline">
          {n > maxLignes ? `Voir les ${n}` : "Ouvrir la liste"}
        </Link>
      )}
      {!lienTout && n > maxLignes && <p className="mt-auto pt-2 text-xs text-slate-500">… et {n - maxLignes} autres</p>}
    </section>
  );
}

function TuileTransformation({ taux }: { taux: ReturnType<typeof transformation> }) {
  return (
    <section className="flex flex-col rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm">
      <div className="mb-2 flex items-start justify-between gap-3">
        <div>
          <p className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <Percent className="h-4 w-4 text-brand-green" strokeWidth={2.25} />
            Taux de transformation {taux.annee}
          </p>
          <p className="mt-0.5 text-xs text-slate-500">Devis émis cette année et commandés</p>
        </div>
        <span className="flex h-9 min-w-9 shrink-0 items-center justify-center rounded-xl bg-brand-green px-2 text-lg font-bold text-white">
          {taux.tauxNombre === null ? "—" : `${taux.tauxNombre} %`}
        </span>
      </div>
      <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-sm">
        <p className="text-slate-500">Émis : <span className="font-semibold text-slate-800">{taux.envoyes}</span></p>
        <p className="text-slate-500">Commandés : <span className="font-semibold text-brand-green-dark">{taux.gagnes}</span></p>
        <p className="text-slate-500">Perdus : <span className="font-semibold text-rose-600">{taux.perdus}</span></p>
        <p className="text-slate-500">En attente : <span className="font-semibold text-amber-600">{taux.enAttente}</span></p>
      </div>
      {taux.tauxMontant !== null && (
        <p className="mt-2 text-xs text-slate-500">
          En montant : {taux.tauxMontant} % ({taux.montantGagne.toLocaleString("fr-FR", { maximumFractionDigits: 0 })} € sur{" "}
          {taux.montantEnvoye.toLocaleString("fr-FR", { maximumFractionDigits: 0 })} € HT)
        </p>
      )}
      <Link href="/devis" className="mt-auto pt-2 text-sm font-semibold text-brand-green-dark hover:underline">
        Détail dans Suivi Devis
      </Link>
    </section>
  );
}

async function chargerResumeEncaissement(supabase: Awaited<ReturnType<typeof createClient>>, jour: string) {
  const [{ data: f }, { data: e }, { data: r }] = await Promise.all([
    supabase.from("factures").select(COLONNES_FACTURE),
    supabase.from("encaissements").select(COLONNES_ENCAISSEMENT),
    supabase.from("relances_factures").select(COLONNES_RELANCE),
  ]);
  const factures = (f ?? []) as unknown as FactureRegistre[];
  const relances = (r ?? []) as unknown as RelanceFacture[];
  const soldes = calculerSoldes(factures, (e ?? []) as unknown as Encaissement[]);
  let reste = 0;
  let retard60 = 0;
  let enRetard = 0;
  let aRelancer = 0;
  for (const x of factures) {
    const s = soldes.get(x.id)!;
    if (s.solde) continue;
    reste += s.reste;
    if (s.reste <= 0) continue;
    const a = ancienneteDe(x.echeance, jour);
    if (a.retard > 0) enRetard += s.reste;
    if (a.retard >= 60) retard60 += s.reste;
    if (etatRelance(x, s.reste, relances.filter((y) => y.facture_id === x.id), jour).aRelancer) aRelancer += 1;
  }
  return { reste, retard60, enRetard, aRelancer, nbFactures: factures.length };
}

function TuileEncaissement({
  reste,
  retard60,
  enRetard,
  aRelancer,
  nbFactures,
}: {
  reste: number;
  retard60: number;
  enRetard: number;
  aRelancer: number;
  nbFactures: number;
}) {
  const eur0 = (v: number) => `${v.toLocaleString("fr-FR", { maximumFractionDigits: 0 })} €`;
  return (
    <section className={`flex flex-col rounded-2xl border bg-white p-4 shadow-sm ${nbFactures ? "border-slate-200/80" : "border-slate-100 opacity-75"}`}>
      <div className="mb-2 flex items-start justify-between gap-3">
        <div>
          <Link href="/facturation/encaissements" className="flex items-center gap-2 text-sm font-bold text-slate-900 hover:underline">
            <Receipt className="h-4 w-4 text-brand-green" strokeWidth={2.25} />
            Reste à encaisser
          </Link>
          <p className="mt-0.5 text-xs text-slate-500">Factures du registre (depuis le 01/01/2027) · TTC</p>
        </div>
        <Link
          href="/facturation/encaissements"
          className={`flex h-9 shrink-0 items-center justify-center rounded-xl px-3 text-lg font-bold ${reste > 0.005 ? "bg-slate-900 text-white" : "bg-slate-100 text-slate-400"}`}
        >
          {eur0(reste)}
        </Link>
      </div>
      {nbFactures === 0 ? (
        <p className="py-2 text-sm text-slate-400">Le registre démarre le 01/01/2027.</p>
      ) : (
        <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-sm">
          <p className="text-slate-500">
            En retard : <span className={`font-semibold ${enRetard > 0 ? "text-red-700" : "text-slate-800"}`}>{eur0(enRetard)}</span>
          </p>
          <p className="text-slate-500">
            Plus de 60 j : <span className={`font-semibold ${retard60 > 0 ? "text-red-700" : "text-slate-800"}`}>{eur0(retard60)}</span>
          </p>
          <p className="text-slate-500">
            À relancer : <span className={`font-semibold ${aRelancer > 0 ? "text-orange-600" : "text-slate-800"}`}>{aRelancer}</span>
          </p>
        </div>
      )}
      <Link href="/facturation/encaissements" className="mt-auto pt-2 text-sm font-semibold text-brand-green-dark hover:underline">
        Suivi Encaissement
      </Link>
    </section>
  );
}

function TuileCaMois({ lignes, mois }: { lignes: Awaited<ReturnType<typeof chargerCaFacturable>>; mois: string }) {
  const somme = (type: "devis" | "bi" | "contrat") =>
    lignes.filter((l) => (type === "contrat" ? l.contrat : l.type === type && !l.contrat)).reduce((t, l) => t + l.montant, 0);
  const total = somme("devis") + somme("bi") + somme("contrat");
  const eur0 = (v: number) => `${v.toLocaleString("fr-FR", { maximumFractionDigits: 0 })} €`;
  return (
    <section className="flex flex-col rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm">
      <div className="mb-2 flex items-start justify-between gap-3">
        <div>
          <p className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <Euro className="h-4 w-4 text-brand-green" strokeWidth={2.25} />
            CA facturable du mois
          </p>
          <p className="mt-0.5 text-xs text-slate-500">Mois de facturation {mois.replace("-", "/")} · HT</p>
        </div>
        <span className="flex h-9 shrink-0 items-center justify-center rounded-xl bg-brand-green px-3 text-lg font-bold text-white">
          {eur0(total)}
        </span>
      </div>
      <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-sm">
        <p className="text-slate-500">
          Devis : <span className="font-semibold text-slate-800">{eur0(somme("devis"))}</span>
        </p>
        <p className="text-slate-500">
          BI hors devis : <span className="font-semibold text-slate-800">{eur0(somme("bi"))}</span>
        </p>
        <p className="text-slate-500">
          Contrat : <span className="font-semibold text-slate-800">{eur0(somme("contrat"))}</span>
        </p>
      </div>
      <Link href="/facturation/ca-facturable" className="mt-auto pt-2 text-sm font-semibold text-brand-green-dark hover:underline">
        Détail par mois
      </Link>
    </section>
  );
}

function TuileControles(c: {
  desenfumageRetard: number;
  desenfumageMois: number;
  desenfumageASaisir: number;
  cerfaRetard: number;
  cerfaMois: number;
}) {
  const ligne = (titre: string, href: string, retard: number, mois: number, extra?: string) => (
    <Link href={href} className="flex items-center justify-between gap-2 rounded-lg px-1 py-1.5 text-sm hover:bg-slate-50">
      <span className="font-semibold text-slate-800">{titre}</span>
      <span className="flex flex-wrap justify-end gap-1.5 text-xs font-bold">
        <span className={`rounded-full px-2 py-0.5 ${retard ? "bg-red-100 text-red-700" : "bg-slate-100 text-slate-400"}`}>{retard} en retard</span>
        <span className={`rounded-full px-2 py-0.5 ${mois ? "bg-amber-100 text-amber-800" : "bg-slate-100 text-slate-400"}`}>{mois} dans le mois</span>
        {extra && <span className="rounded-full bg-slate-100 px-2 py-0.5 text-slate-500">{extra}</span>}
      </span>
    </Link>
  );
  return (
    <section className="flex flex-col rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm">
      <p className="mb-1 flex items-center gap-2 text-sm font-bold text-slate-900">
        <ShieldCheck className="h-4 w-4 text-orange-600" strokeWidth={2.25} />
        Contrôles réglementaires
      </p>
      <div className="divide-y divide-slate-100">
        {ligne("Désenfumage", "/gmao/desenfumage", c.desenfumageRetard, c.desenfumageMois, c.desenfumageASaisir ? `${c.desenfumageASaisir} à saisir` : undefined)}
        {ligne("CERFA étanchéité", "/cerfa/point", c.cerfaRetard, c.cerfaMois)}
      </div>
      <Link href="/planning" className="mt-auto inline-flex items-center gap-1.5 pt-2 text-sm font-semibold text-brand-green-dark hover:underline">
        <CalendarPlus className="h-4 w-4" /> Planifier
      </Link>
    </section>
  );
}

function TuileVisitesChargement() {
  return (
    <section className="rounded-2xl border border-slate-200/80 bg-white p-4 text-sm text-slate-400 shadow-sm">
      Visites d&apos;entretien à placer : calcul en cours…
    </section>
  );
}

/// Même année que l'écran « Visites à planifier » : l'an prochain dès décembre.
async function TuileVisites({ jour }: { jour: string }) {
  const anneeCourante = Number(jour.slice(0, 4));
  const mois = Number(jour.slice(5, 7));
  const annee = mois === 12 ? anneeCourante + 1 : anneeCourante;
  const visites = await chargerVisitesAPlanifier(await createClient(), annee, mois, anneeCourante);
  const urgentes = visites.filter((v) => v.etat === "retard" || v.etat === "ce_mois").length;
  const heures = visites.reduce((t, v) => t + Math.max(0, v.heures - v.heuresProgrammees), 0);
  return (
    <section className="flex flex-col rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm">
      <div className="mb-1 flex items-start justify-between gap-3">
        <p className="flex items-center gap-2 text-sm font-bold text-slate-900">
          <CalendarClock className="h-4 w-4 text-teal-600" strokeWidth={2.25} />
          Visites d&apos;entretien à placer {annee}
        </p>
        <span className="flex h-9 min-w-9 shrink-0 items-center justify-center rounded-xl bg-teal-600 px-2 text-lg font-bold text-white">
          {visites.length}
        </span>
      </div>
      <p className="text-xs text-slate-500">
        {heures.toLocaleString("fr-FR", { maximumFractionDigits: 0 })} h à poser
        {urgentes > 0 && <span className="font-semibold text-red-600"> · {urgentes} en retard ou à placer maintenant</span>}
      </p>
      <Link href="/planning/visites-a-planifier" className="mt-auto pt-2 text-sm font-semibold text-brand-green-dark hover:underline">
        Ouvrir la liste
      </Link>
    </section>
  );
}
