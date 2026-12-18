import { notFound } from "next/navigation";
import { AccesMonContrat, type LigneAccesContact } from "@/components/espace-client/acces-mon-contrat";
import { contactsDuSite } from "@/lib/espace-client/contacts";
import Link from "next/link";
import {
  IdCard,
  ShieldCheck,
  Users,
  Clock,
  FileText,
  Receipt,
  TrendingUp,
  Pencil,
  Wrench,
  Upload,
  Download,
  FileSignature,
  ClipboardList,
  Zap,
  Mails,
  CalendarDays,
  type LucideIcon,
} from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { getCurrentProfile } from "@/lib/profile";
import { formaterDate, telInternational } from "@/lib/format";
import { BoutonSupprimer } from "@/components/bouton-supprimer";
import { FilAjouter } from "@/components/fil-extra-context";
import { calculerLignesAuditHeures } from "@/app/(app)/planning/audit-heures/calcul";
import type { Site } from "@/lib/types";
import { supprimerSite } from "../actions";
import { BoutonContactCapture } from "@/components/contact-capture";
import { EMPLACEMENTS_CONTACT, contactDeLEmplacement, contactVide } from "@/lib/repertoire/emplacements-contact";
import { enregistrerContactSite } from "../contact-actions";
import { BoutonAnnulerDenonciation, BoutonDenonciation, type CourrierChoix } from "./denonciation";
import { calculerEcheance } from "@/lib/repertoire/echeances-contrats";
import { libellePartie } from "@/lib/repertoire/denonciation";

/// Un bloc de la fiche — jamais sa propre carte arrondie : toutes les
/// sections s'enchaînent à plat dans un seul panneau continu fourni
/// par la page (même esprit que les tableaux Olivier : une seule
/// surface, pas des tuiles empilées).
function Section({
  titre,
  icone: Icone,
  champs,
}: {
  titre: string;
  icone: LucideIcon;
  champs: [string, string][];
}) {
  return (
    <>
      <div className="flex items-center gap-2 border-t border-slate-100 px-4 py-2 first:border-t-0">
        <Icone className="h-3.5 w-3.5 text-slate-400" strokeWidth={2.25} />
        <h2 className="text-xs font-bold uppercase tracking-wide text-slate-500">{titre}</h2>
      </div>
      <dl>
        {champs.map(([label, valeur]) => (
          <div
            key={label}
            className="flex flex-col gap-0.5 border-t border-slate-50 px-4 py-2.5 sm:flex-row sm:items-baseline sm:gap-2"
          >
            <dt className="text-[13px] text-slate-500 sm:w-60 sm:shrink-0">{label}</dt>
            <dd className={valeur ? "text-sm font-medium text-slate-900" : "text-sm text-slate-300"}>{valeur || "—"}</dd>
          </div>
        ))}
      </dl>
    </>
  );
}

export default async function SiteDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const supabase = await createClient();
  const profile = await getCurrentProfile();
  const isAdmin = profile?.role === "admin";

  const { data: s } = await supabase
    .from("sites_view")
    .select("*")
    .eq("id", id)
    .single();

  if (!s) notFound();
  const site = s as Site;

  // "Qté heures programmées/restantes" : jamais une valeur figée mais
  // recalculées en direct depuis Planning (créneaux + BI validés vs.
  // contrat) — même calcul que /planning/audit-heures. Non pertinent
  // pour un site hors contrat (pas de contrat, pas d'heures à suivre).
  const choixContact = EMPLACEMENTS_CONTACT.map((e) => ({
    valeur: e.valeur as string,
    libelle: e.libelle,
    actuel: contactDeLEmplacement(site, e.valeur),
  }));

  const ligneAudit = !site.hors_contrat
    ? (await calculerLignesAuditHeures(supabase)).find((l) => l.id === id)
    : undefined;

  // « Mon contrat OGEC » : état de l'accès de chaque contact de la fiche.
  let contactsAcces: LigneAccesContact[] = [];
  if (isAdmin) {
    const { data: acces } = await supabase.from("acces_clients").select("email, invite_le, derniere_connexion, revoque_le").eq("site_id", id);
    const parEmail = new Map((acces ?? []).map((a) => [a.email, a]));
    contactsAcces = contactsDuSite(site as unknown as Record<string, unknown>).map((c) => {
      const a = parEmail.get(c.email);
      return {
        ...c,
        actif: Boolean(a && !a.revoque_le),
        inviteLe: a?.invite_le ?? null,
        derniereConnexion: a?.derniere_connexion ?? null,
      };
    });
  }

  const aujourdhuiSite = new Intl.DateTimeFormat("en-CA", { timeZone: "Indian/Reunion" }).format(new Date());
  let courriersDenonciation: CourrierChoix[] = [];
  let echeanceProposee = "";
  let creneauxApresFin: { id: string; date: string }[] = [];
  if (isAdmin) {
    const { data: cr } = await supabase
      .from("courriers")
      .select("id, date_courrier, objet, correspondant")
      .eq("site_id", id)
      .eq("sens", "reception")
      .order("date_courrier", { ascending: false, nullsFirst: false });
    courriersDenonciation = (cr ?? []).map((c) => ({ id: c.id, date: c.date_courrier ?? "", objet: c.objet, correspondant: c.correspondant }));
    echeanceProposee = calculerEcheance({ ...site, denonciation_fin: null }, aujourdhuiSite).echeance ?? "";
    if (site.denonciation_fin) {
      const { data: apres } = await supabase
        .from("creneaux_planning")
        .select("id, date")
        .eq("site_id", id)
        .is("devis_id", null)
        .eq("demande_nature", "")
        .eq("annule", false)
        .gt("date", site.denonciation_fin)
        .order("date");
      creneauxApresFin = apres ?? [];
    }
  }

  return (
    <div>
      <div className="mb-4 flex items-center justify-end">
        {isAdmin && (
          <div className="flex items-center gap-2">
            <a
              href={`/repertoire/clients/${id}/export`}
              className="inline-flex items-center gap-1.5 rounded-lg bg-white px-3 py-1.5 text-sm font-semibold text-slate-600 shadow-sm transition hover:bg-slate-50"
              title="Exporter ce site"
            >
              <Download className="h-4 w-4" strokeWidth={2.25} />
            </a>
            <Link
              href="/repertoire/clients/importer"
              className="inline-flex items-center gap-1.5 rounded-lg bg-white px-3 py-1.5 text-sm font-semibold text-slate-600 shadow-sm transition hover:bg-slate-50"
              title="Importer un fichier"
            >
              <Upload className="h-4 w-4" strokeWidth={2.25} />
            </Link>
          </div>
        )}
      </div>

      <FilAjouter
        maillons={[
          { nom: site.nom, href: `/repertoire/clients/groupe/${encodeURIComponent(site.nom)}?horsContrat=${site.hors_contrat ? 1 : 0}` },
          { nom: site.site || "Site sans nom" },
        ]}
      />
      <div className="mb-5 flex items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            {site.nom}
          </h1>
          <p className="text-lg font-semibold text-blue-600">{site.site}</p>
        </div>
        {site.hors_contrat && (
          <span className="mt-1 shrink-0 rounded-full bg-orange-100 px-2.5 py-1 text-xs font-semibold text-orange-700">
            Hors contrat
          </span>
        )}
      </div>

      {isAdmin && site.denonciation_le && (
        <div className="mb-5 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-900">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-bold">
              Contrat dénoncé le {formaterDate(site.denonciation_le)} par {libellePartie(site.denonciation_par).toLowerCase()}
              {site.denonciation_fin && ` — fin le ${formaterDate(site.denonciation_fin)}`}
              {site.denonciation_motif && ` — ${site.denonciation_motif}`}
            </p>
            {(!site.denonciation_fin || site.denonciation_fin >= aujourdhuiSite) && <BoutonAnnulerDenonciation siteId={id} />}
          </div>
          {site.denonciation_observation && <p className="mt-1">{site.denonciation_observation}</p>}
          {site.denonciation_courrier_id && (
            <a href={`/repertoire/courriers/${site.denonciation_courrier_id}/pdf`} target="_blank" rel="noreferrer" className="mt-1 inline-block font-semibold underline">
              Voir le courrier
            </a>
          )}
          {creneauxApresFin.length > 0 && (
            <p className="mt-2 rounded-lg bg-white px-3 py-2 font-semibold text-red-700">
              {creneauxApresFin.length} créneau(x) d&apos;entretien posé(s) après la fin du contrat :{" "}
              {creneauxApresFin.map((c, i) => (
                <span key={c.id}>
                  {i > 0 && ", "}
                  <Link href={`/planning?semaine=${c.date}&creneau=${c.id}`} className="underline">
                    {formaterDate(c.date)}
                  </Link>
                </span>
              ))}{" "}
              — à retirer du planning.
            </p>
          )}
        </div>
      )}

      <div className="mb-5 flex flex-wrap items-center gap-2">
        <Link
          href={`/repertoire/clients/${id}/equipements`}
          className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2 text-sm font-semibold text-emerald-700 shadow-sm transition hover:bg-emerald-100"
        >
          <Wrench className="h-4 w-4" strokeWidth={2} />
          Équipements Clients
        </Link>
        {isAdmin && (
          <Link
            href={`/repertoire/clients/${id}/modifier`}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2 text-sm font-semibold text-slate-700 shadow-sm transition hover:bg-slate-100"
          >
            <Pencil className="h-4 w-4" strokeWidth={2} />
            Modifier
          </Link>
        )}
        {isAdmin && !site.denonciation_le && !site.hors_contrat && (
          <BoutonDenonciation siteId={id} echeanceProposee={echeanceProposee} courriers={courriersDenonciation} />
        )}
        {isAdmin && (
          <BoutonContactCapture
            choix={choixContact}
            parDefaut={choixContact.find((c) => c.valeur.startsWith("site") && c.actuel && contactVide(c.actuel))?.valeur ?? "site1"}
            enregistrer={enregistrerContactSite.bind(null, id)}
            classeBouton="inline-flex items-center gap-1.5 rounded-xl border border-violet-200 bg-violet-50 px-4 py-2 text-sm font-semibold text-violet-700 shadow-sm transition hover:bg-violet-100"
          />
        )}
        <Link
          href={`/repertoire/clients/${id}/devis`}
          className="inline-flex items-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 px-4 py-2 text-sm font-semibold text-blue-700 shadow-sm transition hover:bg-blue-100"
        >
          <FileSignature className="h-4 w-4" strokeWidth={2} />
          Devis
        </Link>
        <Link
          href={`/repertoire/clients/${id}/bon-intervention`}
          className="inline-flex items-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2 text-sm font-semibold text-amber-700 shadow-sm transition hover:bg-amber-100"
        >
          <ClipboardList className="h-4 w-4" strokeWidth={2} />
          Bon d&apos;intervention
        </Link>
        <Link
          href={`/repertoire/clients/${id}/depannages`}
          className="inline-flex items-center gap-1.5 rounded-xl border border-orange-200 bg-orange-50 px-4 py-2 text-sm font-semibold text-orange-700 shadow-sm transition hover:bg-orange-100"
        >
          <Zap className="h-4 w-4" strokeWidth={2} />
          Dépannages
        </Link>
        {isAdmin && (
          <Link
            href={`/repertoire/clients/${id}/interventions`}
            className="inline-flex items-center gap-1.5 rounded-xl border border-sky-200 bg-sky-50 px-4 py-2 text-sm font-semibold text-sky-700 shadow-sm transition hover:bg-sky-100"
          >
            <CalendarDays className="h-4 w-4" strokeWidth={2} />
            Interventions
          </Link>
        )}
        {isAdmin && (
          <Link
            href={`/repertoire/clients/${id}/courriers`}
            className="inline-flex items-center gap-1.5 rounded-xl border border-teal-200 bg-teal-50 px-4 py-2 text-sm font-semibold text-teal-700 shadow-sm transition hover:bg-teal-100"
          >
            <Mails className="h-4 w-4" strokeWidth={2} />
            Courrier / Échanges
          </Link>
        )}
        {isAdmin && (
          <BoutonSupprimer
            action={supprimerSite.bind(null, id)}
            confirmation={`Supprimer définitivement le site "${site.site}" de ${site.nom} ? Cette action est irréversible.`}
            redirectTo="/repertoire/clients"
          />
        )}
      </div>

      {isAdmin && <AccesMonContrat siteId={id} contacts={contactsAcces} />}

      <div>
        <Section
          titre="Identité & Site"
          icone={IdCard}
          champs={[
            ["N°Affaire", site.n_affaire],
            ["Code Postal", site.code_postal],
            ["Commune", site.commune],
            ["Adresse", site.adresse],
            ["Complément d'adresse", site.complement_adresse],
          ]}
        />
        <Section
          titre="Accès & Sécurité"
          icone={ShieldCheck}
          champs={[
            ["EPI spécifique", site.epi_specifique],
            ["Habilitation spécifique", site.habilitation_specifique],
            ["Moyen d'accès", site.moyen_acces],
            ["Jour d'accès", site.jour_acces],
            ["Heures d'accès", site.heures_acces],
            ["Délai d'intervention", site.delai_intervention],
          ]}
        />
        <Section
          titre="Contacts & Suivi"
          icone={Users}
          champs={[
            ["Interlocuteur site 1", site.interlocuteur_site],
            ["Qualité interlocuteur site 1", site.qualite_interlocuteur_site],
            ["Tel Fixe interlocuteur site 1", telInternational(site.tel_fixe_interlocuteur_site)],
            ["Portable interlocuteur site 1", telInternational(site.portable_interlocuteur_site)],
            ["Courriel interlocuteur site 1", site.courriel_interlocuteur_site],
            ["Interlocuteur site 2", site.interlocuteur_site_2],
            ["Qualité interlocuteur site 2", site.qualite_interlocuteur_site_2],
            ["Tel Fixe interlocuteur site 2", telInternational(site.tel_fixe_interlocuteur_site_2)],
            ["Portable interlocuteur site 2", telInternational(site.portable_interlocuteur_site_2)],
            ["Courriel interlocuteur site 2", site.courriel_interlocuteur_site_2],
            ["Interlocuteur site 3", site.interlocuteur_site_3],
            ["Qualité interlocuteur site 3", site.qualite_interlocuteur_site_3],
            ["Tel Fixe interlocuteur site 3", telInternational(site.tel_fixe_interlocuteur_site_3)],
            ["Portable interlocuteur site 3", telInternational(site.portable_interlocuteur_site_3)],
            ["Courriel interlocuteur site 3", site.courriel_interlocuteur_site_3],
            ["Interlocuteur site 4", site.interlocuteur_site_4],
            ["Qualité interlocuteur site 4", site.qualite_interlocuteur_site_4],
            ["Tel Fixe interlocuteur site 4", telInternational(site.tel_fixe_interlocuteur_site_4)],
            ["Portable interlocuteur site 4", telInternational(site.portable_interlocuteur_site_4)],
            ["Courriel interlocuteur site 4", site.courriel_interlocuteur_site_4],
            ...(site.hors_contrat ? [] : ([["Fréq. entretien / an", site.freq_entretien_an]] as [string, string][])),
            ["Interlocuteur Tiers 1", site.interlocuteur_tiers],
            ["Rôle Tiers 1", site.qualite_tiers],
            ["Tel Fixe Tiers 1", telInternational(site.tel_fixe_tiers)],
            ["Portable Tiers 1", telInternational(site.portable_tiers)],
            ["Courriel Tiers 1", site.courriel_tiers],
            ...((site.interlocuteur_tiers_2 || site.qualite_tiers_2 || site.tel_fixe_tiers_2 || site.portable_tiers_2 || site.courriel_tiers_2)
              ? ([
                ["Interlocuteur Tiers 2", site.interlocuteur_tiers_2],
                ["Rôle Tiers 2", site.qualite_tiers_2],
                ["Tel Fixe Tiers 2", telInternational(site.tel_fixe_tiers_2)],
                ["Portable Tiers 2", telInternational(site.portable_tiers_2)],
                ["Courriel Tiers 2", site.courriel_tiers_2],
                ] as [string, string][])
              : []),
            ...((site.interlocuteur_tiers_3 || site.qualite_tiers_3 || site.tel_fixe_tiers_3 || site.portable_tiers_3 || site.courriel_tiers_3)
              ? ([
                ["Interlocuteur Tiers 3", site.interlocuteur_tiers_3],
                ["Rôle Tiers 3", site.qualite_tiers_3],
                ["Tel Fixe Tiers 3", telInternational(site.tel_fixe_tiers_3)],
                ["Portable Tiers 3", telInternational(site.portable_tiers_3)],
                ["Courriel Tiers 3", site.courriel_tiers_3],
                ] as [string, string][])
              : []),
            ...((site.interlocuteur_tiers_4 || site.qualite_tiers_4 || site.tel_fixe_tiers_4 || site.portable_tiers_4 || site.courriel_tiers_4)
              ? ([
                ["Interlocuteur Tiers 4", site.interlocuteur_tiers_4],
                ["Rôle Tiers 4", site.qualite_tiers_4],
                ["Tel Fixe Tiers 4", telInternational(site.tel_fixe_tiers_4)],
                ["Portable Tiers 4", telInternational(site.portable_tiers_4)],
                ["Courriel Tiers 4", site.courriel_tiers_4],
                ] as [string, string][])
              : []),
            ...((site.interlocuteur_tiers_5 || site.qualite_tiers_5 || site.tel_fixe_tiers_5 || site.portable_tiers_5 || site.courriel_tiers_5)
              ? ([
                ["Interlocuteur Tiers 5", site.interlocuteur_tiers_5],
                ["Rôle Tiers 5", site.qualite_tiers_5],
                ["Tel Fixe Tiers 5", telInternational(site.tel_fixe_tiers_5)],
                ["Portable Tiers 5", telInternational(site.portable_tiers_5)],
                ["Courriel Tiers 5", site.courriel_tiers_5],
                ] as [string, string][])
              : []),
            ["Remarques libres", site.remarques_libres],
          ]}
        />

        {isAdmin && (
          <>
            <Section
              titre="Heures & Tarifs"
              icone={Clock}
              champs={[
                ...(site.hors_contrat
                  ? []
                  : ([
                      ["Nb Heures vendues", site.nb_heures_vendues],
                      ["Nb Heures vendues assistant", site.nb_heures_vendues_assistant],
                      ["Qté heures programmées", ligneAudit ? String(ligneAudit.programmeesTech) : site.qte_heures_programmees],
                      ["Qté heures restantes à planifier", ligneAudit ? String(ligneAudit.progTech) : site.qte_heures_restantes],
                    ] as [string, string][])),
                ["Taux horaire régie", site.taux_horaire_regie],
                ...(site.hors_contrat ? [] : ([["Taux horaire vendu", site.taux_horaire_vendu]] as [string, string][])),
                ["Forfait déplacement", site.forfait_deplacement],
              ]}
            />
            <Section
              titre={site.hors_contrat ? "Responsable" : "Contrat"}
              icone={FileText}
              champs={[
                ...(site.hors_contrat
                  ? []
                  : ([
                      ["Date de l'offre", formaterDate(site.date_offre)],
                      ["Date de prise d'effet", formaterDate(site.date_prise_effet_contrat)],
                      ["Date de fin de contrat", formaterDate(site.date_fin_contrat)],
                      ["Durée", site.duree_contrat],
                      ["Montant Contrat + AV", site.montant_contrat_av],
                      ["Référence offre OGS", site.reference_offre_ogs],
                    ] as [string, string][])),
                ["Responsable contrat", site.responsable_contrat],
                ["Tel Fixe responsable", telInternational(site.tel_fixe_responsable)],
                ["Portable responsable", telInternational(site.portable_responsable)],
                ["Courriel responsable", site.courriel_responsable],
              ]}
            />
            <Section
              titre="Facturation"
              icone={Receipt}
              champs={[
                ["Adresse facturation", site.adresse_facturation],
                ["Code Postal facturation", site.code_postal_facturation],
                ["Commune facturation", site.commune_facturation],
                ["Complément d'adresse facturation", site.complement_adresse_facturation],
                ["Interlocuteur facturation", site.interlocuteur_facturation],
                ["Tel Fixe interlocuteur facturation", telInternational(site.tel_fixe_interlocuteur_facturation)],
                ["Portable interlocuteur facturation", telInternational(site.portable_interlocuteur_facturation)],
                ["Courriel interlocuteur facturation", site.courriel_interlocuteur_facturation],
                ...(site.hors_contrat ? [] : ([["Fréq. facturation annuelle", site.freq_factu_annuelle]] as [string, string][])),
                ["SIRET", site.siret],
                ["N° TVA intracommunautaire", site.tva_intracom],
                ["Conditions de paiement", site.conditions_paiement],
              ]}
            />
            {!site.hors_contrat && <Section
              titre="Révision & Indices"
              icone={TrendingUp}
              champs={[
                ["Date de révision", formaterDate(site.date_revision)],
                ["Formule révision entretien", site.formule_revision_entretien],
                ["Formule révision dépannage", site.formule_revision_depannage],
                ["Date Indice S", formaterDate(site.date_indice_s)],
                ["Valeur indice S", site.valeur_indice_s],
                ["Date Indice CH", formaterDate(site.date_indice_ch)],
                ["Valeur indice CH", site.valeur_indice_ch],
                ["Date Indice S°", formaterDate(site.date_indice_s_prime)],
                ["Valeur indice S°", site.valeur_indice_s_prime],
                ["Date Indice CH°", formaterDate(site.date_indice_ch_prime)],
                ["Valeur indice CH°", site.valeur_indice_ch_prime],
                ["Montant Contrat+AV révisé", site.montant_contrat_av_revise],
                ["Taux horaire révisé", site.taux_horaire_revise],
                ["Forfait déplacement révisé", site.forfait_deplacement_revise],
                ["Modif RI ou BG", site.modif_ri_ou_bg],
              ]}
            />}
          </>
        )}
      </div>
    </div>
  );
}
