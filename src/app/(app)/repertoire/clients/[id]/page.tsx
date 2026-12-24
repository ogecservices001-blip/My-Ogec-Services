import { notFound } from "next/navigation";
import type { LigneAccesContact } from "@/components/espace-client/acces-mon-contrat";
import { contactsDuSite, emailValide, normaliserEmail } from "@/lib/espace-client/contacts";
import Link from "next/link";
import {
  MapPin,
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
  MoreHorizontal,
  StickyNote,
  Eye,
  EyeOff,
} from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { chargerFacturesSites, resumeFactures } from "@/lib/facturation/factures-sites";
import { aujourdhuiReunion as jourReunionFactures } from "@/lib/devis/suivi-commercial";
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
import { BarreHeures, Carte, ListeChamps, Tuile, type Champ } from "./fiche-cartes";
import { ContactsSite, type ContactFiche } from "./contacts-site";

export default async function SiteDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ tous?: string }>;
}) {
  const { id } = await params;
  const tous = (await searchParams).tous === "1";
  const supabase = await createClient();
  const profile = await getCurrentProfile();
  const isAdmin = profile?.role === "admin";
  const resumeFact = isAdmin ? resumeFactures(await chargerFacturesSites(supabase, [id], jourReunionFactures())) : null;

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

  const val = (cle: string) => String((site as unknown as Record<string, unknown>)[cle] ?? "").trim();
  const emailsDe = (brut: string) => [...new Set(brut.split(/[;,\s]+/).map(normaliserEmail).filter(emailValide))];
  const contact = (cle: string, role: string, nom: string, qualite: string, fixe: string, portable: string, courriel: string): ContactFiche => ({
    cle,
    role,
    nom: val(nom),
    qualite: qualite ? val(qualite) : "",
    fixe: telInternational(val(fixe)),
    portable: telInternational(val(portable)),
    emails: emailsDe(val(courriel)),
  });
  const contacts: ContactFiche[] = [
    contact("site1", "Site", "interlocuteur_site", "qualite_interlocuteur_site", "tel_fixe_interlocuteur_site", "portable_interlocuteur_site", "courriel_interlocuteur_site"),
    ...[2, 3, 4].map((n) =>
      contact(`site${n}`, "Site", `interlocuteur_site_${n}`, `qualite_interlocuteur_site_${n}`, `tel_fixe_interlocuteur_site_${n}`, `portable_interlocuteur_site_${n}`, `courriel_interlocuteur_site_${n}`),
    ),
    ...(isAdmin
      ? [
          contact("responsable", "Responsable contrat", "responsable_contrat", "", "tel_fixe_responsable", "portable_responsable", "courriel_responsable"),
          contact("facturation", "Facturation", "interlocuteur_facturation", "", "tel_fixe_interlocuteur_facturation", "portable_interlocuteur_facturation", "courriel_interlocuteur_facturation"),
        ]
      : []),
    contact("tiers1", "Tiers", "interlocuteur_tiers", "qualite_tiers", "tel_fixe_tiers", "portable_tiers", "courriel_tiers"),
    ...[2, 3, 4, 5].map((n) => contact(`tiers${n}`, "Tiers", `interlocuteur_tiers_${n}`, `qualite_tiers_${n}`, `tel_fixe_tiers_${n}`, `portable_tiers_${n}`, `courriel_tiers_${n}`)),
  ];

  const { data: prochain } = await supabase
    .from("creneaux_planning")
    .select("id, date, heure_debut, devis_id, demande_nature, visite_numero, visite_total, creneau_techniciens(profiles(name))")
    .eq("site_id", id)
    .eq("annule", false)
    .gte("date", aujourdhuiSite)
    .order("date")
    .order("heure_debut", { nullsFirst: false })
    .limit(1)
    .maybeSingle();
  const techsProchain = ((prochain?.creneau_techniciens ?? []) as unknown as { profiles: { name: string } | null }[])
    .map((t) => t.profiles?.name ?? "")
    .filter(Boolean);
  const natureProchain = !prochain
    ? ""
    : prochain.devis_id
      ? "Travaux sur devis"
      : prochain.demande_nature
        ? "Demande client"
        : prochain.visite_numero && prochain.visite_total
          ? `Visite d'entretien ${prochain.visite_numero}/${prochain.visite_total}`
          : "Visite d'entretien";

  const echeance = !site.hors_contrat ? calculerEcheance(site, aujourdhuiSite) : null;
  const etatContrat = site.hors_contrat
    ? { texte: "Hors contrat", classe: "bg-orange-100 text-orange-700" }
    : site.denonciation_le
      ? { texte: "Contrat dénoncé", classe: "bg-red-100 text-red-700" }
      : { texte: "Sous contrat", classe: "bg-green-100 text-brand-green-dark" };
  const adresseLigne = [val("adresse"), val("complement_adresse"), [val("code_postal"), val("commune")].filter(Boolean).join(" ")].filter(Boolean).join(", ");
  const eur = (v: string) => {
    const n = parseFloat(v.replace(/\s/g, "").replace(",", "."));
    return Number.isFinite(n) ? `${n.toLocaleString("fr-FR", { maximumFractionDigits: 2 })} €` : v;
  };
  const heures = (v: number) => `${v.toLocaleString("fr-FR", { maximumFractionDigits: 1 })} h`;
  const indices: [string, string, string][] = [
    ["S", formaterDate(site.date_indice_s), site.valeur_indice_s],
    ["CH", formaterDate(site.date_indice_ch), site.valeur_indice_ch],
    ["S°", formaterDate(site.date_indice_s_prime), site.valeur_indice_s_prime],
    ["CH°", formaterDate(site.date_indice_ch_prime), site.valeur_indice_ch_prime],
  ];
  const indicesVisibles = tous ? indices : indices.filter(([, d, v]) => d || v);
  const champsRevision: Champ[] = [
    ["Date de révision", formaterDate(site.date_revision)],
    ["Formule révision entretien", site.formule_revision_entretien],
    ["Formule révision dépannage", site.formule_revision_depannage],
    ["Montant contrat + AV révisé", site.montant_contrat_av_revise ? eur(site.montant_contrat_av_revise) : ""],
    ["Taux horaire révisé", site.taux_horaire_revise ? eur(site.taux_horaire_revise) : ""],
    ["Forfait déplacement révisé", site.forfait_deplacement_revise ? eur(site.forfait_deplacement_revise) : ""],
    ["Modif RI ou BG", site.modif_ri_ou_bg],
  ];
  const onglet = "inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-sm font-semibold shadow-sm transition";

  return (
    <div>
      <FilAjouter
        maillons={[
          { nom: site.nom, href: `/repertoire/clients/groupe/${encodeURIComponent(site.nom)}?horsContrat=${site.hors_contrat ? 1 : 0}` },
          { nom: site.site || "Site sans nom" },
        ]}
      />

      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">{site.nom}</h1>
            <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${etatContrat.classe}`}>{etatContrat.texte}</span>
            {site.n_affaire && <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-bold text-slate-600">{site.n_affaire}</span>}
          </div>
          <p className="text-lg font-semibold text-blue-600">{site.site}</p>
          <p className="mt-0.5 flex flex-wrap items-center gap-x-3 text-sm text-slate-600">
            {adresseLigne && (
              <a
                href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(adresseLigne)}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 hover:text-blue-700 hover:underline"
              >
                <MapPin className="h-3.5 w-3.5" strokeWidth={2} />
                {adresseLigne}
              </a>
            )}
            {site.delai_intervention && <span className="font-semibold text-slate-700">Délai d&apos;intervention : {site.delai_intervention}</span>}
          </p>
        </div>
        {isAdmin && (
          <div className="flex flex-col items-end gap-2">
            <div className="flex items-center gap-2">
              <Link
                href={`/repertoire/clients/${id}/modifier`}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50"
              >
                <Pencil className="h-4 w-4" strokeWidth={2} />
                Modifier
              </Link>
              <details className="relative">
                <summary className="flex cursor-pointer list-none items-center rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-slate-600 shadow-sm hover:bg-slate-50 [&::-webkit-details-marker]:hidden" title="Autres actions">
                  <MoreHorizontal className="h-5 w-5" strokeWidth={2} />
                </summary>
                <div className="absolute right-0 z-20 mt-2 flex w-64 flex-col items-stretch gap-2 rounded-2xl border border-slate-200 bg-white p-3 shadow-lg">
                  <BoutonSupprimer
                    action={supprimerSite.bind(null, id)}
                    confirmation={`Supprimer définitivement le site "${site.site}" de ${site.nom} ? Cette action est irréversible.`}
                    redirectTo="/repertoire/clients"
                  />
                </div>
              </details>
            </div>
            <div className="flex items-center gap-2">
              <a
                href={`/repertoire/clients/${id}/export`}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 shadow-sm hover:bg-slate-50"
              >
                <Download className="h-3.5 w-3.5" strokeWidth={2} />
                Exporter
              </a>
              <Link
                href="/repertoire/clients/importer"
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 shadow-sm hover:bg-slate-50"
              >
                <Upload className="h-3.5 w-3.5" strokeWidth={2} />
                Importer
              </Link>
            </div>
          </div>
        )}
      </div>

      {isAdmin && site.denonciation_le && (
        <div className="mb-4 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-900">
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

      <nav className="mb-4 flex flex-wrap items-center gap-2">
        <Link href={`/repertoire/clients/${id}/equipements`} className={`${onglet} border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100`}>
          <Wrench className="h-4 w-4" strokeWidth={2} />
          Équipements
        </Link>
        <Link href={`/repertoire/clients/${id}/devis`} className={`${onglet} border-blue-200 bg-blue-50 text-blue-700 hover:bg-blue-100`}>
          <FileSignature className="h-4 w-4" strokeWidth={2} />
          Devis
        </Link>
        <Link href={`/repertoire/clients/${id}/bon-intervention`} className={`${onglet} border-amber-200 bg-amber-50 text-amber-700 hover:bg-amber-100`}>
          <ClipboardList className="h-4 w-4" strokeWidth={2} />
          Bons d&apos;intervention
        </Link>
        <Link href={`/repertoire/clients/${id}/depannages`} className={`${onglet} border-orange-200 bg-orange-50 text-orange-700 hover:bg-orange-100`}>
          <Zap className="h-4 w-4" strokeWidth={2} />
          Dépannages
        </Link>
        {isAdmin && (
          <Link href={`/repertoire/clients/${id}/interventions`} className={`${onglet} border-sky-200 bg-sky-50 text-sky-700 hover:bg-sky-100`}>
            <CalendarDays className="h-4 w-4" strokeWidth={2} />
            Interventions
          </Link>
        )}
        {isAdmin && (
          <Link href={`/repertoire/clients/${id}/courriers`} className={`${onglet} border-teal-200 bg-teal-50 text-teal-700 hover:bg-teal-100`}>
            <Mails className="h-4 w-4" strokeWidth={2} />
            Courrier / Échanges
          </Link>
        )}
        {isAdmin && (
          <Link href={`/repertoire/clients/${id}/factures`} className={`${onglet} border-lime-200 bg-lime-50 text-lime-800 hover:bg-lime-100`}>
            <Receipt className="h-4 w-4" strokeWidth={2} />
            Factures
          {resumeFact && resumeFact.reste > 0.005 && (
            <span className={`rounded-full px-1.5 py-0.5 text-[11px] font-bold ${resumeFact.enRetard > 0.005 ? "bg-red-600 text-white" : "bg-white text-slate-700"}`}>
              {resumeFact.reste.toLocaleString("fr-FR", { maximumFractionDigits: 0 })} €
            </span>
          )}
          </Link>
        )}
        {isAdmin && (
          <BoutonContactCapture
            choix={choixContact}
            parDefaut={choixContact.find((c) => c.valeur.startsWith("site") && c.actuel && contactVide(c.actuel))?.valeur ?? "site1"}
            enregistrer={enregistrerContactSite.bind(null, id)}
            classeBouton={`${onglet} border-violet-200 bg-violet-50 text-violet-700 hover:bg-violet-100`}
          />
        )}
        {isAdmin && !site.denonciation_le && !site.hors_contrat && (
          <BoutonDenonciation siteId={id} echeanceProposee={echeanceProposee} courriers={courriersDenonciation} />
        )}
      </nav>

      {site.remarques_libres && (
        <div className="mb-4 flex gap-2 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          <StickyNote className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={2} />
          <p className="whitespace-pre-line">{site.remarques_libres}</p>
        </div>
      )}

      <div className="mb-4 grid gap-4 md:grid-cols-3">
        {isAdmin && !site.hors_contrat && ligneAudit && (
          <Tuile titre={`Heures ${aujourdhuiSite.slice(0, 4)}`} icone={Clock}>
            <p className="text-sm text-slate-700">
              <span className="text-lg font-bold text-slate-900">{heures(ligneAudit.realTech + ligneAudit.programmeesTech)}</span> posées sur{" "}
              {heures(ligneAudit.contratTech)} vendues
            </p>
            <BarreHeures vendues={ligneAudit.contratTech} realisees={ligneAudit.realTech} programmees={ligneAudit.programmeesTech} />
            <p className="mt-1.5 text-xs text-slate-500">
              {heures(ligneAudit.realTech)} réalisées · {heures(ligneAudit.programmeesTech)} programmées ·{" "}
              <span className="font-semibold text-slate-700">{heures(ligneAudit.progTech)} à planifier</span>
            </p>
          </Tuile>
        )}
        {isAdmin && !site.hors_contrat && (
          <Tuile titre="Contrat" icone={FileText}>
            <p className="text-lg font-bold text-slate-900">{site.montant_contrat_av ? eur(site.montant_contrat_av) : "Montant non renseigné"}</p>
            <p className="text-sm text-slate-600">
              {[site.freq_entretien_an && `${site.freq_entretien_an} visites / an`, site.duree_contrat].filter(Boolean).join(" · ") || "—"}
            </p>
            {echeance && (
              <p className="mt-1 text-xs text-slate-500">
                {echeance.echeance
                  ? `Échéance le ${formaterDate(echeance.echeance)}${echeance.etat === "a_traiter" ? " — à traiter" : ""}`
                  : `Échéance à compléter : ${echeance.manque}`}
              </p>
            )}
          </Tuile>
        )}
        {isAdmin && site.hors_contrat && (
          <Tuile titre="Tarifs régie" icone={FileText}>
            <p className="text-sm text-slate-700">Taux horaire : <span className="font-bold text-slate-900">{site.taux_horaire_regie ? eur(site.taux_horaire_regie) : "—"}</span></p>
            <p className="text-sm text-slate-700">Forfait déplacement : <span className="font-bold text-slate-900">{site.forfait_deplacement ? eur(site.forfait_deplacement) : "—"}</span></p>
          </Tuile>
        )}
        <Tuile titre="Prochaine intervention" icone={CalendarDays}>
          {prochain ? (
            <>
              <Link href={`/planning?semaine=${prochain.date}&creneau=${prochain.id}`} className="text-lg font-bold text-blue-700 hover:underline">
                {formaterDate(prochain.date)}
                {prochain.heure_debut ? ` à ${prochain.heure_debut.slice(0, 5)}` : ""}
              </Link>
              <p className="text-sm text-slate-600">{natureProchain}</p>
              {techsProchain.length > 0 && <p className="text-xs text-slate-500">{techsProchain.join(", ")}</p>}
            </>
          ) : (
            <p className="text-sm text-slate-400">Aucune intervention planifiée</p>
          )}
        </Tuile>
      </div>

      <div className="mb-3 flex justify-end">
        <Link
          href={tous ? `/repertoire/clients/${id}` : `/repertoire/clients/${id}?tous=1`}
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-500 hover:text-slate-800"
        >
          {tous ? <EyeOff className="h-4 w-4" strokeWidth={2} /> : <Eye className="h-4 w-4" strokeWidth={2} />}
          {tous ? "Masquer les champs vides" : "Afficher tous les champs"}
        </Link>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Carte titre="Contacts" icone={Users}>
          <ContactsSite siteId={id} contacts={contacts} acces={isAdmin ? contactsAcces : null} tous={tous} />
        </Carte>

        <Carte titre="Site & accès" icone={MapPin}>
          <ListeChamps
            tous={tous}
            champs={[
              ["N° d'affaire", site.n_affaire],
              ["Adresse", site.adresse],
              ["Complément d'adresse", site.complement_adresse],
              ["Code postal", site.code_postal],
              ["Commune", site.commune],
              ...(site.hors_contrat ? [] : ([["Visites d'entretien / an", site.freq_entretien_an]] as Champ[])),
              ["Délai d'intervention", site.delai_intervention],
              ["EPI spécifique", site.epi_specifique],
              ["Habilitation spécifique", site.habilitation_specifique],
              ["Moyen d'accès", site.moyen_acces],
              ["Jour d'accès", site.jour_acces],
              ["Heures d'accès", site.heures_acces],
            ]}
          />
        </Carte>

        {isAdmin && (
          <Carte titre="Facturation" icone={Receipt}>
            {(site.complement_adresse_facturation || site.adresse_facturation || site.commune_facturation) && (
              <address className="mb-3 rounded-xl bg-slate-50 px-3 py-2 text-sm not-italic leading-snug text-slate-800">
                {site.complement_adresse_facturation && <span className="block font-semibold">{site.complement_adresse_facturation}</span>}
                {site.adresse_facturation && <span className="block">{site.adresse_facturation}</span>}
                <span className="block">{[site.code_postal_facturation, site.commune_facturation].filter(Boolean).join(" ")}</span>
              </address>
            )}
            <ListeChamps
              tous={tous}
              champs={[
                ...(tous
                  ? ([
                      ["Complément d'adresse facturation", site.complement_adresse_facturation],
                      ["Adresse facturation", site.adresse_facturation],
                      ["Code postal facturation", site.code_postal_facturation],
                      ["Commune facturation", site.commune_facturation],
                    ] as Champ[])
                  : []),
                ...(site.hors_contrat ? [] : ([["Factures / an", site.freq_factu_annuelle]] as Champ[])),
                ["SIRET", site.siret],
                ["N° TVA intracommunautaire", site.tva_intracom],
                ["Conditions de paiement", site.conditions_paiement],
              ]}
            />
          </Carte>
        )}

        {isAdmin && (
          <Carte titre={site.hors_contrat ? "Heures & tarifs" : "Contrat, heures & tarifs"} icone={Clock}>
            <ListeChamps
              tous={tous}
              champs={[
                ...(site.hors_contrat
                  ? []
                  : ([
                      ["Date de l'offre", formaterDate(site.date_offre)],
                      ["Référence offre OGS", site.reference_offre_ogs],
                      ["Prise d'effet", formaterDate(site.date_prise_effet_contrat)],
                      ["Fin de contrat", formaterDate(site.date_fin_contrat)],
                      ["Durée", site.duree_contrat],
                      ["Montant contrat + AV", site.montant_contrat_av ? eur(site.montant_contrat_av) : ""],
                      ["Heures vendues", site.nb_heures_vendues],
                      ["Heures vendues assistant", site.nb_heures_vendues_assistant],
                      ["Heures programmées", ligneAudit ? String(ligneAudit.programmeesTech) : site.qte_heures_programmees],
                      ["Heures restantes à planifier", ligneAudit ? String(ligneAudit.progTech) : site.qte_heures_restantes],
                      ["Taux horaire vendu", site.taux_horaire_vendu ? eur(site.taux_horaire_vendu) : ""],
                    ] as Champ[])),
                ["Taux horaire régie", site.taux_horaire_regie ? eur(site.taux_horaire_regie) : ""],
                ["Forfait déplacement", site.forfait_deplacement ? eur(site.forfait_deplacement) : ""],
              ]}
            />
          </Carte>
        )}

        {isAdmin && !site.hors_contrat && (
          <Carte titre="Révision & indices" icone={TrendingUp}>
            {indicesVisibles.length > 0 && (
              <table className="mb-3 w-full text-sm">
                <thead>
                  <tr className="text-left text-xs text-slate-500">
                    <th className="py-1 font-medium">Indice</th>
                    <th className="py-1 font-medium">Date</th>
                    <th className="py-1 font-medium">Valeur</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-50">
                  {indicesVisibles.map(([nom, date, valeur]) => (
                    <tr key={nom}>
                      <td className="py-1.5 font-semibold text-slate-700">{nom}</td>
                      <td className={date ? "py-1.5 text-slate-900" : "py-1.5 text-slate-300"}>{date || "—"}</td>
                      <td className={valeur ? "py-1.5 text-slate-900" : "py-1.5 text-slate-300"}>{valeur || "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            {(tous || indicesVisibles.length === 0 || champsRevision.some(([, v]) => v)) && <ListeChamps tous={tous} champs={champsRevision} />}
          </Carte>
        )}
      </div>
    </div>
  );
}
