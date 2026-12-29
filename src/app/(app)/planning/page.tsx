import { interventionsSansDemande } from "@/lib/planning/sans-demande";
import Link from "next/link";
import { ArrowLeft, CalendarCheck, Download, Upload } from "lucide-react";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { chargerCreneauxSemaine, chargerTechniciens, chargerPostesHorsClient } from "./actions";
import { estTechnicien } from "@/lib/gmao/realisation";
import { groupesTechnicienRequis, sitesTechnicienRequis } from "@/lib/gmao/sites-technicien";
import { chargerDevisARealiser } from "@/app/(app)/bi/nouveau/actions";
import { cookies } from "next/headers";
import { GrilleSemaine } from "./grille-semaine";
import { COOKIE_FILTRE, filtreValide } from "@/lib/planning/filtre-equipe";
import { ajouterJours, lundiDeLaSemaine } from "@/lib/planning/dates";
import { biDesInterventions, cleBi, creneauxDesInterventions } from "@/lib/planning/intervention";
import { chargerDepannagesPlanning } from "@/lib/planning/depannages";
import { chargerEtatsValidation } from "@/lib/planning/validation";

export default async function PlanificationPage({
  searchParams,
}: {
  searchParams: Promise<{ semaine?: string; creneau?: string; devis?: string; site?: string; visite?: string; total?: string; annee?: string }>;
}) {
  await requireAdmin();
  const { semaine, creneau, devis, site: siteVisite, visite, total, annee } = await searchParams;
  const lundi = lundiDeLaSemaine(semaine);
  const vendredi = ajouterJours(lundi, 4);

  const supabase = await createClient();
  const [{ data: sites }, techniciens, postesHorsClient, devisARealiser, creneaux, { data: joursFeries }, { data: parametresRh }] = await Promise.all([
    supabase.from("sites_view").select("id, nom, site, n_affaire, hors_contrat").order("nom"),
    chargerTechniciens(),
    chargerPostesHorsClient(),
    chargerDevisARealiser(),
    chargerCreneauxSemaine(lundi, vendredi),
    supabase.from("jours_feries").select("date").gte("date", ajouterJours(lundi, -400)).lte("date", ajouterJours(lundi, 1200)),
    supabase.from("rh_parametres").select("horaire_lundi, horaire_mardi, horaire_mercredi, horaire_jeudi, horaire_vendredi").eq("id", 1).maybeSingle(),
  ]);
  const horaires = parametresRh
    ? [parametresRh.horaire_lundi, parametresRh.horaire_mardi, parametresRh.horaire_mercredi, parametresRh.horaire_jeudi, parametresRh.horaire_vendredi].map(Number)
    : null;

  const requis = await sitesTechnicienRequis(supabase);
  const requisGroupes = await groupesTechnicienRequis(supabase, [...new Set(creneaux.filter((c) => c.groupes.length > 0 && c.site_id).map((c) => c.site_id as string))]);
  const qualiteParId = new Map(techniciens.map((t) => [t.id, t.qualite]));
  const avecSite = creneaux.filter((c) => c.site_id);
  const bis = await biDesInterventions(supabase, await creneauxDesInterventions(supabase, avecSite));
  const validations = await chargerEtatsValidation(supabase, creneaux.map((c) => c.id));
  const creneauxAvecBi = creneaux.map((c) => ({
    ...c,
    bi: c.site_id ? (bis.get(cleBi(c)) ?? null) : null,
    validation: validations.get(c.id) ?? null,
    technicienRequis: Boolean(
      c.site_id &&
        c.visite_numero &&
        !c.devis_id &&
        !c.demande_nature &&
        (c.groupes.length > 0 ? c.groupes.some((g) => requisGroupes.has(`${c.site_id}|${g}`)) : requis.has(c.site_id)) &&
        !(c.techniciens ?? []).some((t) => estTechnicien(qualiteParId.get(t.id))),
    ),
  }));
  const [{ count: nbATraiter }, { count: nbAReproposer }, { data: enAttente }] = await Promise.all([
    supabase.from("demandes_validation_client").select("id", { count: "exact", head: true }).eq("statut", "autre_date").is("traite_le", null),
    supabase
      .from("demandes_validation_client")
      .select("id", { count: "exact", head: true })
      .eq("statut", "remplacee")
      .in("motif_remplacement", ["modification", "replanification"]),
    supabase.from("demandes_validation_client").select("jours").eq("statut", "attente"),
  ]);
  const aujourdhuiRdv = new Date().toISOString().slice(0, 10);
  const nbEnAttente = (enAttente ?? []).filter((d) => {
    const jours = (d.jours as { date: string }[] | null) ?? [];
    return (jours[jours.length - 1]?.date ?? "") >= aujourdhuiRdv;
  }).length;
  const nbSansDemande = (await interventionsSansDemande(supabase, aujourdhuiRdv)).length;
  const aFaire = (nbATraiter ?? 0) + (nbAReproposer ?? 0) + nbEnAttente + nbSansDemande;
  const depannages = await chargerDepannagesPlanning(supabase, lundi, vendredi);

  return (
    <div>
      <Link
        href="/"
        className="mb-4 inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-semibold text-white shadow-sm bg-sky-600 hover:bg-sky-700"
      >
        <ArrowLeft className="h-4 w-4" strokeWidth={2.5} />
        Retour
      </Link>
      <div className="mb-4 flex flex-col gap-3 md:flex-row md:items-start md:justify-between md:gap-2">
        <div>
          <h1 className="mb-1 text-2xl font-bold tracking-tight text-slate-900">Planification</h1>
          <p className="text-sm text-slate-500">Pose les créneaux de la semaine pour chaque technicien</p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <Link
            href="/planning/point-rdv-client"
            className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-semibold text-slate-800 shadow-sm bg-slate-200 hover:bg-slate-300"
            title="Validation des dates par les clients"
          >
            <CalendarCheck className="h-4 w-4" strokeWidth={2.25} />
            Point RDV Client
            {aFaire > 0 && (
              <span className="rounded-full bg-sky-300 px-1.5 py-0.5 text-[11px] font-extrabold text-indigo-950">{aFaire}</span>
            )}
          </Link>
          <a
            href="/planning/export"
            className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-semibold text-white shadow-sm bg-emerald-600 hover:bg-emerald-700"
            title="Exporter en Excel"
          >
            <Download className="h-4 w-4" strokeWidth={2.25} />
          </a>
          <Link
            href="/planning/importer"
            className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-semibold text-white shadow-sm bg-cyan-600 hover:bg-cyan-700"
            title="Importer depuis Excel"
          >
            <Upload className="h-4 w-4" strokeWidth={2.25} />
          </Link>
        </div>
      </div>
      <GrilleSemaine
        key={`${lundi}-${creneau ?? ""}-${devis ?? ""}-${siteVisite ?? ""}-${visite ?? ""}`}
        lundiSemaine={lundi}
        sites={(sites ?? []).map((s) => ({ ...s, technicien_requis: requis.has(s.id) }))}
        techniciens={techniciens}
        postesHorsClient={postesHorsClient}
        devisARealiser={devisARealiser}
        joursFeries={(joursFeries ?? []).map((j) => j.date)}
        creneaux={creneauxAvecBi}
        creneauOuvertId={creneau}
        depannages={depannages}
        horaires={horaires}
        avecFiltres
        filtreInitial={filtreValide((await cookies()).get(COOKIE_FILTRE)?.value)}
        devisAPlanifier={(devisARealiser ?? []).find((d) => d.id === devis) ?? null}
        devisDemandeIntrouvable={Boolean(devis) && !(devisARealiser ?? []).some((d) => d.id === devis)}
        prefixeLien={
          devis
            ? `/planning?devis=${devis}&semaine=`
            : siteVisite && visite
              ? `/planning?site=${siteVisite}&visite=${visite}&total=${total ?? ""}&annee=${annee ?? ""}&semaine=`
              : undefined
        }
        visiteAPlanifier={
          siteVisite && Number(visite) >= 1 && Number(annee) >= 2000
            ? { siteId: siteVisite, numero: Number(visite), total: Number(total) || Number(visite), annee: Number(annee) }
            : null
        }
      />
    </div>
  );
}
