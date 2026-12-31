"use client";

import { ListeRecherche } from "@/components/liste-recherche";
import { ChoixDestinataires, useDestinataires } from "@/components/choix-destinataires";
import type { ContactSite } from "@/lib/espace-client/contacts";
import { dateFrVersIso, formaterDate } from "@/lib/format";

import { useChampManquant, type CibleChamp } from "@/components/champ-manquant";
import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Lock, X, FileText, ExternalLink, Mail, Eye, Save, Plus } from "lucide-react";
import type { Tables } from "@/lib/types";
import { StatutBadge } from "@/components/bi/statut-badge";
import { PastilleFacture } from "@/components/pastille-facture";
import { Poles, Statuts, avecFournitureMateriel, avecPeriode, sansMontant, labelPole, PHOTO_TYPES, CHAMPS_MATERIEL_EXCLUS_BI, CLASSEMENT_LABELS, POLE_PLUSIEURS_TYPES } from "@/lib/bi/constants";
import {
  equipementLabel,
  eur,
  montantLigne,
  totalHT,
  interventionsDuBon,
  ETATS_EQUIPEMENT,
  montantMainDoeuvre,
  montantDeplacements,
  type InterventionEquipement,
  type Presta,
} from "@/lib/bi/format";
import { relancerSuitesValidation, validerBI, enregistrerCorrectionBI, urlPhotoSignee, urlArchiveSignee, envoyerBiParEmail, classerBI, type CorrectionInput, rattacherRelevesEnAttente, envoyerRapportParEmail, facturerDevisDepuisBI } from "./actions";
import { LienDocument } from "@/components/visionneuse";
import { BlocFacturationDevis } from "./facturation-devis";
import { PhotosValidation } from "./photos-validation";
import { EquipementBureau, type EquipementBi } from "./equipement-bureau";
import type { PhotoBureau } from "./actions";
import type { InfosFacturationDevis } from "@/lib/devis/facturation";
import type { ChampEnTete, ChecklistItem } from "@/lib/gmao/types";
import { suggererNumeroEquipement } from "@/lib/gmao/numero-equipement";
import { AutresSeries } from "@/components/bi/autres-series";
import { lireAutresSeries, type Serie } from "@/lib/planning/series-visite";
import { libelleVisite, type VisiteSaisie } from "@/lib/gmao/visites";
import type { HeureJourVisite } from "@/lib/planning/intervention";

function heuresJoursDuBon(bon: { heures_jours?: unknown }): HeureJourVisite[] {
  return Array.isArray(bon.heures_jours) ? (bon.heures_jours as HeureJourVisite[]) : [];
}

/// BI Entretien sous contrat : proposition de n° de visite et équipements
/// entretenus, avec ou sans relevé technique (en attente avant validation,
/// rattaché à ce BI après).
export type InfosVisite = {
  proposition: VisiteSaisie;
  /// Fréquences des équipements des groupes cochés.
  frequences: { freq: number; nb: number }[];
  equipements: { nom: string; avecReleve: boolean }[];
  /// BI validé : relevés saisis depuis, pas encore rattachés.
  relevesEnAttente: number;
  /// Rattrapage : équipements ayant déjà eu cette visite par un autre BI.
  dejaFaits: { nom: string; bi: string }[];
};

const STATUTS_AVEC_PDF = new Set<string>([Statuts.valide, Statuts.pdfGenere, Statuts.pretEnvoi, Statuts.envoye]);

type Bon = Tables<"bons_intervention">;
type TypeEquipementResume = { id: string; nom: string; champs_en_tete_supplementaires: unknown };
type ModeleResume = { champs: ChampEnTete[]; checklist: ChecklistItem[] } | null;
type TauxSiteComplet = {
  taux_horaire_regie: string;
  forfait_deplacement: string;
} | null;

export function BiDetail({
  bon,
  techniciensDisponibles,
  typesEquipement,
  modele,
  isAdmin,
  tauxSite,
  numeroAffaireSite,
  contactsSite = [],
  numerosEquipementSite,
  equipementsBi = [],
  infosVisite,
  relevesRattaches,
  facturationDevis,
  incidents,
}: {
  equipementsBi?: EquipementBi[];
  incidents: { id: string; source: string; titre: string; detail: string; created_at: string }[];
  bon: Bon;
  facturationDevis: InfosFacturationDevis | null;
  infosVisite: InfosVisite | null;
  relevesRattaches: { nom: string; fonctionnement: string }[];
  techniciensDisponibles: string[];
  typesEquipement: TypeEquipementResume[];
  modele: ModeleResume;
  isAdmin: boolean;
  tauxSite: TauxSiteComplet;
  numeroAffaireSite: string;
  contactsSite?: ContactSite[];
  numerosEquipementSite: string[];
}) {
  const router = useRouter();
  const enCorrection = isAdmin && bon.statut === Statuts.aVerifier;
  const [archiveUrl, setArchiveUrl] = useState<string | null>(null);
  const [modaleEmailOuverte, setModaleEmailOuverte] = useState(false);
  const [modaleRapportOuverte, setModaleRapportOuverte] = useState(false);
  const [avertissement, setAvertissement] = useState<string | null>(null);

  useEffect(() => {
    if (isAdmin && bon.pdf_storage_path) urlArchiveSignee(bon.pdf_storage_path).then(setArchiveUrl);
  }, [isAdmin, bon.pdf_storage_path]);

  return (
    <div>
      <Link
        href={isAdmin ? "/bi" : "/"}
        className="mb-4 inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-semibold transition text-white shadow-sm bg-sky-600 hover:bg-sky-700"
      >
        <ArrowLeft className="h-4 w-4" strokeWidth={2.5} />
        Retour
      </Link>

      <div className="mb-4 flex items-center gap-2">
        <p className="mr-auto text-lg font-bold text-slate-900">{bon.numero || "BI (brouillon)"}</p>
        {bon.envoye_client_le ? (
          <span
            title={bon.envoye_client_a ? `Envoyé à ${bon.envoye_client_a}` : undefined}
            className="shrink-0 rounded-full bg-violet-100 px-2 py-0.5 text-[11px] font-bold text-violet-700"
          >
            Envoyé au client le{" "}
            {new Intl.DateTimeFormat("fr-FR", { timeZone: "Indian/Reunion", day: "2-digit", month: "2-digit", year: "2-digit" }).format(new Date(bon.envoye_client_le))}
          </span>
        ) : (
          <StatutBadge statut={bon.statut} />
        )}
        {isAdmin && <PastilleFacture numero={bon.facture_numero} le={bon.facture_le} />}
      </div>

      {STATUTS_AVEC_PDF.has(bon.statut) && (
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <LienDocument
            href={`/bi/${bon.id}/pdf`} titre={bon.numero || "Bon d'intervention"}
            className="inline-flex items-center gap-1.5 rounded-xl border border-violet-200 px-3 py-1.5 text-xs font-semibold text-violet-700 transition hover:bg-violet-50"
          >
            <FileText className="h-3.5 w-3.5" strokeWidth={2} />
            Voir PDF
          </LienDocument>
          {archiveUrl && (
            <LienDocument
              href={archiveUrl} titre={`${bon.numero} (archive)`}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600 transition hover:bg-slate-50"
            >
              <ExternalLink className="h-3.5 w-3.5" strokeWidth={2} />
              Ouvrir l&apos;archive
            </LienDocument>
          )}
          {isAdmin && bon.email && (
            <button
              onClick={() => setModaleEmailOuverte(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-blue-200 px-3 py-1.5 text-xs font-semibold text-blue-700 transition hover:bg-blue-50"
            >
              <Mail className="h-3.5 w-3.5" strokeWidth={2} />
              Envoyer au client
            </button>
          )}
        </div>
      )}

      {avertissement && <p className="mb-4 rounded-xl bg-amber-50 px-4 py-2 text-sm font-medium text-amber-800">{avertissement}</p>}

      {isAdmin && incidents.length > 0 && (
        <BandeauIncidents
          incidents={incidents}
          onRelance={(message) => {
            setAvertissement(message);
            router.refresh();
          }}
          biId={bon.id}
        />
      )}

      {enCorrection ? (
        <div className="space-y-4">
          <BlocClient bon={bon} />
          <PhotosValidation biId={bon.id} photosInitiales={(bon.photos as unknown as PhotoBureau[] | null) ?? []} />
          <VueCorrection
            bon={bon}
            techniciensDisponibles={techniciensDisponibles}
            tauxSite={tauxSite}
            numeroAffaireSite={numeroAffaireSite}
            contactsSite={contactsSite}
            numerosEquipementSite={numerosEquipementSite}
            equipementsBi={equipementsBi}
            typesEquipement={typesEquipement}
            infosVisite={infosVisite}
            facturationDevis={facturationDevis}
            onValide={(message) => {
              setAvertissement(message ?? null);
              router.refresh();
            }}
          />
          <BlocHistorique bon={bon} />
        </div>
      ) : (
        <div className="space-y-4">
          <BlocClient bon={bon} />
          {bon.controle_desenfumage_fait && (
            <p className="rounded-xl border border-orange-200 bg-orange-50 px-4 py-2.5 text-sm font-semibold text-orange-800">
              Contrôle désenfumage fait pendant cette intervention : la date du site sera mise à jour à la validation.
            </p>
          )}
          <VueLectureSeule bon={bon} typesEquipement={typesEquipement} modele={modele} avecPrix={isAdmin} />
          {bon.visite_numero !== null && infosVisite && STATUTS_AVEC_PDF.has(bon.statut) && (
            <Section titre={`Visite d'entretien — ${libelleVisite({ numero: bon.visite_numero, total: bon.visite_total, annee: bon.visite_annee, autres: bon.autres_series })}`}>
              <RelevesDeLaVisite equipements={infosVisite.equipements} dejaFaits={infosVisite.dejaFaits} rattaches />
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <LienDocument
                  href={`/bi/${bon.id}/rapport`} titre={`Rapport ${bon.numero}`}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-teal-300 bg-white px-3 py-1.5 text-xs font-semibold text-teal-700 transition hover:bg-teal-50"
                >
                  <FileText className="h-3.5 w-3.5" strokeWidth={2} />
                  Rapport technique (PDF)
                </LienDocument>
                {isAdmin && bon.email && (
                  <button
                    onClick={() => setModaleRapportOuverte(true)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-blue-200 px-3 py-1.5 text-xs font-semibold text-blue-700 transition hover:bg-blue-50"
                  >
                    <Mail className="h-3.5 w-3.5" strokeWidth={2} />
                    Envoyer le rapport au client
                  </button>
                )}
              </div>
              {isAdmin && infosVisite.relevesEnAttente > 0 && (
                <BoutonRattacher biId={bon.id} enAttente={infosVisite.relevesEnAttente} />
              )}
            </Section>
          )}
          {relevesRattaches.length > 0 && STATUTS_AVEC_PDF.has(bon.statut) && (
            <Section titre={`Relevés techniques (${relevesRattaches.length})`}>
              <div className="space-y-1 text-sm">
                {relevesRattaches.map((r, i) => (
                  <p key={i} className="flex justify-between gap-2">
                    <span className="font-semibold text-slate-800">{r.nom}</span>
                    <span
                      className={`font-semibold ${r.fonctionnement === "Non Fonctionnel" ? "text-red-600" : "text-brand-green-dark"}`}
                    >
                      {r.fonctionnement}
                    </span>
                  </p>
                ))}
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <LienDocument
                  href={`/bi/${bon.id}/rapport`} titre={`Rapport ${bon.numero}`}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-teal-300 bg-white px-3 py-1.5 text-xs font-semibold text-teal-700 transition hover:bg-teal-50"
                >
                  <FileText className="h-3.5 w-3.5" strokeWidth={2} />
                  Rapport technique (PDF)
                </LienDocument>
                {isAdmin && bon.email && (
                  <button
                    onClick={() => setModaleRapportOuverte(true)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-blue-200 px-3 py-1.5 text-xs font-semibold text-blue-700 transition hover:bg-blue-50"
                  >
                    <Mail className="h-3.5 w-3.5" strokeWidth={2} />
                    Envoyer le rapport au client
                  </button>
                )}
              </div>
            </Section>
          )}
          {isAdmin && (
            <>
              {!sansMontant(bon.pole, bon.devis_id) && <BlocMontantFacturation bon={bon} tauxSite={tauxSite} />}
              <BlocClassement bon={bon} tauxSite={tauxSite} avecTarifs={!sansMontant(bon.pole, bon.devis_id)} />
              {facturationDevis && STATUTS_AVEC_PDF.has(bon.statut) && <BlocFacturationDevis infos={facturationDevis} biId={bon.id} enValidation={false} />}
            </>
          )}
          <BlocHistorique bon={bon} />
        </div>
      )}

      {modaleRapportOuverte && (
        <ModaleEmail biId={bon.id} siteId={bon.site_id} destinataire={bon.email} rapport onClose={() => setModaleRapportOuverte(false)} />
      )}
      {modaleEmailOuverte && (
        <ModaleEmail biId={bon.id} siteId={bon.site_id} destinataire={bon.email} onClose={() => setModaleEmailOuverte(false)} />
      )}
    </div>
  );
}

function BlocClient({ bon }: { bon: Bon }) {
  return (
    <Section titre="Le client">
      <div className="mb-2 flex items-center gap-1.5 text-xs text-slate-500">
        <Lock className="h-3.5 w-3.5" strokeWidth={2} />
        Données client et signature verrouillées après signature.
      </div>
      <Ligne label="Client" valeur={[bon.client_nom, bon.site].filter(Boolean).join(" — ")} />
      <Ligne label="Adresse" valeur={bon.adresse || "—"} />
      {bon.hors_contrat && <Ligne label="⚑" valeur="Client hors contrat" />}
      <Ligne label="Signataire" valeur={`${bon.signataire}  ·  ${bon.date_signature}`} />
    </Section>
  );
}

function BlocHistorique({ bon }: { bon: Bon }) {
  if (!Array.isArray(bon.history) || bon.history.length === 0) return null;
  return (
    <Section titre="Historique des corrections">
      {(bon.history as { user?: string; date?: string; event?: string; changes?: { champ: string; avant: string; apres: string }[] }[]).map(
        (h, i) => (
          <div key={i} className="mb-2">
            <p className="text-xs font-bold text-slate-700">
              {h.date} · {h.user}
            </p>
            {h.event && <p className="text-sm text-slate-600">{h.event}</p>}
            {h.changes?.map((c, j) => (
              <p key={j} className="text-xs text-slate-500">
                • {c.champ} : « {c.avant} » → « {c.apres} »
              </p>
            ))}
          </div>
        ),
      )}
    </Section>
  );
}

function ModaleEmail({
  biId,
  siteId,
  destinataire,
  onClose,
  rapport,
}: {
  biId: string;
  siteId: string | null;
  destinataire: string;
  onClose: () => void;
  /// true : envoie le rapport technique de la visite au lieu du BI.
  rapport?: boolean;
}) {
  const router = useRouter();
  const [info, setInfo] = useState("");
  const [pending, startTransition] = useTransition();
  const [erreur, setErreur] = useState<string | null>(null);
  const destinataires = useDestinataires(siteId, [destinataire], undefined, Boolean(rapport));

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-slate-900/40 p-4" onClick={onClose}>
      <div className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-2xl bg-white p-5 shadow-xl" onClick={(e) => e.stopPropagation()}>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-base font-bold text-slate-900">Envoyer au client</h2>
          <button onClick={onClose} className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100">
            <X className="h-4.5 w-4.5" strokeWidth={2} />
          </button>
        </div>
        <p className="mb-3 text-xs text-slate-500">
          {rapport
            ? "Le rapport technique de la visite (PDF) sera joint à l'email."
            : "Le PDF du bon d'intervention sera joint à l'email."}
        </p>
        <div className="mb-3">
          <ChoixDestinataires etat={destinataires} />
        </div>
        <textarea
          value={info}
          onChange={(e) => setInfo(e.target.value)}
          rows={3}
          placeholder="Information complémentaire (optionnel)"
          className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-violet-600"
        />
        {erreur && <p className="mt-2 text-sm text-red-600">{erreur}</p>}
        <div className="mt-4 flex justify-end gap-2">
          <button
            onClick={onClose}
            disabled={pending}
            className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-600 transition hover:bg-slate-50"
          >
            Annuler
          </button>
          <button
            onClick={() =>
              startTransition(async () => {
                const liste = destinataires.destinataires();
                const res = rapport
                  ? await envoyerRapportParEmail(biId, info, liste)
                  : await envoyerBiParEmail(biId, info, liste);
                if (!res.ok) {
                  setErreur(res.erreur);
                  return;
                }
                onClose();
                router.refresh();
              })
            }
            disabled={pending}
            className="rounded-xl bg-blue-700 px-5 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-800 disabled:opacity-60"
          >
            {pending ? "Envoi..." : "Envoyer"}
          </button>
        </div>
      </div>
    </div>
  );
}

function VueLectureSeule({
  bon,
  typesEquipement,
  modele,
  avecPrix,
}: {
  bon: Bon;
  typesEquipement: TypeEquipementResume[];
  modele: ModeleResume;
  avecPrix: boolean;
}) {
  const interventions = interventionsDuBon(bon);
  const multiEquipement = interventions.length > 1;
  const prestas = (bon.prestas as { designation: string; quantite: string; pu?: string }[]).filter((p) => p.designation.trim());
  const total = totalHT(prestas);
  const nonDesservis = bon.entretien_non_desservis as { nom?: string; motif?: string }[];
  const photos = bon.photos as { type: string; storage_path: string; horodatage: string }[];
  const type = typesEquipement.find((t) => t.id === bon.materiel_type_equipement_id);

  return (
    <>
      <Section titre="Intervention">
        <Ligne label="Pôle" valeur={`${bon.pole} · ${labelPole(bon.pole)}`} />
        <Ligne label="Technicien(s)" valeur={bon.techniciens.join(", ")} />
        {bon.devis_numero && <Ligne label="Affaire" valeur={bon.devis_numero} />}
        {bon.devis_reference_client && <Ligne label="Réf. client" valeur={bon.devis_reference_client} />}
        {!multiEquipement && bon.equipement_nom && <Ligne label="Équipement" valeur={equipementLabel(bon)} />}
        {bon.entretien_groupes.length > 0 && <Ligne label="Groupes entretenus" valeur={bon.entretien_groupes.join(", ")} />}
        {avecPeriode(bon.pole) ? (
          <Ligne
            label="Période"
            valeur={bon.date_debut && bon.date_fin && bon.date_debut !== bon.date_fin ? `du ${bon.date_debut} au ${bon.date_fin}` : bon.date_debut || "—"}
          />
        ) : (
          <></>
        )}
        {avecPeriode(bon.pole) && heuresJoursDuBon(bon).length > 0 && (
          <Ligne
            label="Heures par jour"
            valeur={[...new Set(heuresJoursDuBon(bon).map((h) => h.date))]
              .map(
                (d) =>
                  `${formaterDate(d)} : ${heuresJoursDuBon(bon)
                    .filter((h) => h.date === d)
                    .map((h) => `${h.technicien} ${String(h.heures).replace(".", ",")} h`)
                    .join(", ")}`,
              )
              .join(" · ")}
          />
        )}
        {avecPeriode(bon.pole) ? null : (
          <>
            <Ligne label="Date d'intervention" valeur={bon.date_intervention || "—"} />
            <Ligne label="Temps passé" valeur={bon.temps_passe || "—"} />
          </>
        )}
        {!avecPeriode(bon.pole) && <Ligne label="Nombre de déplacements" valeur={String(bon.nombre_deplacements)} />}
      </Section>

      {(bon.materiel_champs_en_tete as Record<string, unknown>) &&
        Object.keys(bon.materiel_champs_en_tete as Record<string, unknown>).length > 0 && (
          <Section titre="Caractéristiques du matériel">
            {Object.entries(bon.materiel_champs_en_tete as Record<string, string>)
              .filter(([cle, v]) => !CHAMPS_MATERIEL_EXCLUS_BI.has(cle) && v && String(v).trim())
              .map(([cle, v]) => (
                <Ligne key={cle} label={labelChampMateriel(type, cle)} valeur={String(v)} />
              ))}
          </Section>
        )}

      {modele && modele.champs.length > 0 && (
        <Section titre="Champs guidés">
          {modele.champs.map((c) => {
            const v = (bon.modele_champs as Record<string, string>)[c.cle];
            return v ? <Ligne key={c.cle} label={c.label} valeur={v} /> : null;
          })}
        </Section>
      )}

      {modele && modele.checklist.length > 0 && (
        <Section titre="Checklist">
          {modele.checklist.map((item) => {
            const v = (bon.checklist_values as Record<string, boolean | string>)[item.rep];
            return (
              <Ligne
                key={item.rep}
                label={`${item.rep}. ${item.label}`}
                valeur={v === true ? "Effectué" : v === false || v === undefined ? "—" : String(v)}
              />
            );
          })}
        </Section>
      )}

      {!multiEquipement && (
        <Section titre="Compte rendu">
          {(bon.etat_equipement as string[] | null) && (bon.etat_equipement as string[]).length > 0 && (
            <div className="mb-1.5 flex flex-wrap gap-1">
              {(bon.etat_equipement as string[]).map((e) => (
                <span key={e} className="rounded-full bg-red-100 px-2 py-0.5 text-[11px] font-bold text-red-700">
                  {ETATS_EQUIPEMENT[e] ?? e}
                </span>
              ))}
            </div>
          )}
          <p className="text-sm text-slate-700">{bon.compte_rendu || "—"}</p>
        </Section>
      )}

      {nonDesservis.length > 0 && (
        <Section titre="Équipements non entretenus">
          {nonDesservis.map((e, i) => (
            <Ligne key={i} label={e.nom ?? ""} valeur={e.motif ?? ""} />
          ))}
        </Section>
      )}

      {multiEquipement &&
        interventions.map((inter, i) => {
          const totalInter = totalHT(inter.prestas);
          const prestasInter = inter.prestas.filter((p) => p.designation.trim());
          const label = equipementLabel({ pole: bon.pole, ...inter });
          return (
            <Section
              key={i}
              titre={`${bon.pole === POLE_PLUSIEURS_TYPES ? `${labelPole(inter.pole ?? "")} — ` : ""}${
                label ? `Équipement : ${label}` : `Intervention ${i + 1}`
              }`}
            >
              {inter.etat_equipement.length > 0 && (
                <div className="mb-1.5 flex flex-wrap gap-1">
                  {inter.etat_equipement.map((e) => (
                    <span key={e} className="rounded-full bg-red-100 px-2 py-0.5 text-[11px] font-bold text-red-700">
                      {ETATS_EQUIPEMENT[e] ?? e}
                    </span>
                  ))}
                </div>
              )}
              {inter.etat_equipement.includes("devis_a_etablir") && inter.devis_objet && (
                <p className="mb-1.5 text-sm text-amber-800">
                  <span className="font-semibold">Objet du devis :</span> {inter.devis_objet}
                </p>
              )}
              <p className="text-sm text-slate-700">{inter.compte_rendu || "—"}</p>
              {prestasInter.length > 0 && (
                <div className="mt-2 space-y-0.5">
                  {prestasInter.map((p, j) => (
                    <Ligne
                      key={j}
                      label={p.designation}
                      valeur={avecPrix ? `× ${p.quantite}   Montant ${montantLigne(p) !== null ? eur(montantLigne(p)!) : "—"}` : `× ${p.quantite}`}
                    />
                  ))}
                  {avecPrix && totalInter > 0 && <Ligne label="Total HT" valeur={eur(totalInter)} />}
                </div>
              )}
            </Section>
          );
        })}

      {!multiEquipement && prestas.length > 0 && (
        <Section titre="Prestations & fournitures">
          {prestas.map((p, i) => (
            <Ligne
              key={i}
              label={p.designation}
              valeur={avecPrix ? `× ${p.quantite}   Montant ${montantLigne(p) !== null ? eur(montantLigne(p)!) : "—"}` : `× ${p.quantite}`}
            />
          ))}
          {avecPrix && total > 0 && <Ligne label="Total HT" valeur={eur(total)} />}
        </Section>
      )}

      {photos.length > 0 && (
        <Section titre="Photos">
          <div className="flex flex-wrap gap-2.5">
            {photos.map((p, i) => (
              <PhotoVignette key={i} photo={p} />
            ))}
          </div>
        </Section>
      )}

      {bon.obs_tech && (
        <Section titre="Observation technicien">
          <p className="text-sm text-slate-700">{bon.obs_tech}</p>
        </Section>
      )}
      {bon.obs_client && (
        <Section titre="Observation client">
          <p className="text-sm text-slate-700">{bon.obs_client}</p>
        </Section>
      )}
      {bon.obs_bureau && (
        <Section titre="Observation du bureau (OGEC Services)">
          <p className="text-sm font-semibold text-blue-800">{bon.obs_bureau}</p>
        </Section>
      )}
    </>
  );
}

/// Une fois le BI vérifié : le bureau choisit s'il part à l'archivage
/// chantier (rien à facturer) ou à facturer — avec les taux du site
/// (Répertoire) affichés pour vérifier avant de cocher, et le mois de
/// facturation une fois "À facturer" coché (même principe que les
/// devis : mention "Facturable" dès que le mois est renseigné).
/// Montant estimé à facturer — toujours au taux horaire régie (pas le
/// taux vendu, affiché juste pour référence), + forfait déplacement et
/// matériel, pour que le bureau voie le total avant de cocher "À
/// facturer".
function BlocMontantFacturation({ bon, tauxSite }: { bon: Bon; tauxSite: TauxSiteComplet }) {
  const montantHeures = montantMainDoeuvre(bon.temps_passe, tauxSite);
  const montantDepl = montantDeplacements(bon.nombre_deplacements, tauxSite);
  const prestas = interventionsDuBon(bon).flatMap((i) => i.prestas.filter((p: Presta) => p.designation.trim()));
  const montantMateriel = totalHT(prestas);
  const total = (montantHeures ?? 0) + (montantDepl ?? 0) + montantMateriel;

  return (
    <Section titre="Montant à facturer">
      <div className="space-y-0.5">
        <Ligne label="Temps passé" valeur={bon.temps_passe || "—"} />
        {tauxSite ? (
          <>
            <Ligne label="Taux horaire régie" valeur={tauxSite.taux_horaire_regie ? `${tauxSite.taux_horaire_regie} €/h` : "—"} />
            {montantHeures !== null && <Ligne label="→ Montant main d'œuvre" valeur={eur(montantHeures)} />}
            <Ligne
              label="Forfait déplacement"
              valeur={tauxSite.forfait_deplacement ? `${tauxSite.forfait_deplacement} € × ${bon.nombre_deplacements}` : "—"}
            />
            {montantDepl !== null && <Ligne label="→ Montant déplacements" valeur={eur(montantDepl)} />}
          </>
        ) : (
          <p className="text-sm text-slate-400">Aucun taux connu pour ce client (fiche site).</p>
        )}
        {montantMateriel > 0 && <Ligne label="Matériel / fournitures" valeur={eur(montantMateriel)} />}
      </div>
      <div className="mt-3 flex items-baseline justify-between border-t border-slate-100 pt-2">
        <span className="text-sm font-bold text-slate-900">Total estimé</span>
        <span className="text-lg font-bold text-slate-900">{eur(total)}</span>
      </div>
    </Section>
  );
}

function BlocClassement({
  bon,
  tauxSite,
  avecTarifs,
  onChange,
  onMoisChange,
  onTarifsChange,
}: {
  bon: Bon;
  tauxSite: TauxSiteComplet;
  avecTarifs: boolean;
  onChange?: (classement: string) => void;
  onMoisChange?: (mois: string) => void;
  onTarifsChange?: (tarifs: { taux: string; forfait: string }) => void;
}) {
  const router = useRouter();
  const [classement, setClassement] = useState(bon.classement);
  const [moisFacturation, setMoisFacturation] = useState(bon.mois_facturation);
  const tauxInitial = tauxSite?.taux_horaire_regie ?? "";
  const forfaitInitial = tauxSite?.forfait_deplacement ?? "";
  const [taux, setTaux] = useState(tauxInitial);
  const [forfait, setForfait] = useState(forfaitInitial);
  const tarifsModifies = avecTarifs && (taux !== tauxInitial || forfait !== forfaitInitial);
  const tarifsAEnvoyer = (c: string) => (avecTarifs && c === "facturer" ? [taux, forfait] as const : [undefined, undefined] as const);
  const [pending, startTransition] = useTransition();
  const [erreur, setErreur] = useState<string | null>(null);

  function choisir(valeur: string) {
    setErreur(null);
    const nouveau = classement === valeur ? "" : valeur;
    startTransition(async () => {
      const res = await classerBI(bon.id, nouveau, nouveau === "facturer" ? moisFacturation : "", ...tarifsAEnvoyer(nouveau));
      if (!res.ok) {
        setErreur(res.erreur);
        return;
      }
      setClassement(nouveau);
      onChange?.(nouveau);
      router.refresh();
    });
  }

  function enregistrerMois() {
    setErreur(null);
    startTransition(async () => {
      const res = await classerBI(bon.id, classement, moisFacturation.trim(), ...tarifsAEnvoyer(classement));
      if (!res.ok) {
        setErreur(res.erreur);
        return;
      }
      router.refresh();
    });
  }

  return (
    <Section titre="Classement">
      <div id="bi-classement" className="flex flex-wrap gap-4">
        {Object.entries(CLASSEMENT_LABELS).map(([valeur, label]) => (
          <label key={valeur} className="flex items-center gap-2 text-sm font-medium text-slate-700">
            <input
              type="checkbox"
              checked={classement === valeur}
              onChange={() => choisir(valeur)}
              disabled={pending}
              className="h-4 w-4 accent-brand-green"
            />
            {label}
          </label>
        ))}
      </div>

      {(classement === "facturer" || classement === "maintenance") && (
        <div className="mt-3 flex flex-wrap items-end gap-2">
          {avecTarifs && classement === "facturer" && (
            <>
              <div className="w-36">
                <label className="mb-1 block text-xs font-medium text-slate-600">Taux horaire (€/h)</label>
                <input
                  id="bi-taux"
                  inputMode="decimal"
                  value={taux}
                  onChange={(e) => {
                    setTaux(e.target.value);
                    onTarifsChange?.({ taux: e.target.value, forfait });
                  }}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-violet-600"
                />
              </div>
              <div className="w-36">
                <label className="mb-1 block text-xs font-medium text-slate-600">Forfait déplacement (€)</label>
                <input
                  id="bi-forfait"
                  inputMode="decimal"
                  value={forfait}
                  onChange={(e) => {
                    setForfait(e.target.value);
                    onTarifsChange?.({ taux, forfait: e.target.value });
                  }}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-violet-600"
                />
              </div>
            </>
          )}
          <div className="min-w-40 flex-1">
            <label className="mb-1 block text-xs font-medium text-slate-600">
              {classement === "maintenance" ? "Mois de facturation du contrat (MM-AAAA)" : "Mois de facturation (MM-AAAA)"}
            </label>
            <input
              id="bi-mois"
              value={moisFacturation}
              onChange={(e) => {
                setMoisFacturation(e.target.value);
                onMoisChange?.(e.target.value);
              }}
              placeholder="10-2026"
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-violet-600"
            />
          </div>
          <button
            onClick={enregistrerMois}
            disabled={pending || (moisFacturation === bon.mois_facturation && !tarifsModifies)}
            className="shrink-0 rounded-xl bg-violet-600 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-violet-700 disabled:opacity-60"
          >
            {pending ? "..." : "Enregistrer"}
          </button>
        </div>
      )}
      {(classement === "facturer" || classement === "maintenance") && bon.mois_facturation && (bon.classement === classement) && (
        <p className="mt-2 inline-flex rounded-full bg-teal-100 px-2 py-0.5 text-[11px] font-bold text-teal-700">Facturable</p>
      )}
      {erreur && <p className="mt-2 text-xs text-red-600">{erreur}</p>}
    </Section>
  );
}

/// Main d'œuvre + déplacement estimés, affichés uniquement au bureau
/// quand le classement "À Facturer" est choisi — jamais sur le PDF
/// client (voir genererPdfBI, TablePrestas n'imprime ni PU ni montant).
function BlocMainDoeuvreDeplacement({
  tempsPasse,
  nombreDeplacements,
  tauxSite,
}: {
  tempsPasse: string;
  nombreDeplacements: number;
  tauxSite: TauxSiteComplet;
}) {
  if (!tauxSite) {
    return (
      <p className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-700">
        Aucun taux connu pour ce client (fiche site) — main d&apos;œuvre et déplacement non estimables.
      </p>
    );
  }
  const mo = montantMainDoeuvre(tempsPasse, tauxSite);
  const depl = montantDeplacements(nombreDeplacements, tauxSite);
  return (
    <div className="rounded-xl border border-slate-200 p-3">
      <p className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-500">
        Facturation (interne, jamais imprimée)
      </p>
      <div className="grid grid-cols-2 gap-y-1 text-sm">
        <span className="text-slate-500">Main d&apos;œuvre</span>
        <span className="text-right font-medium text-slate-900">
          {mo !== null ? `${eur(mo)}  (${tauxSite.taux_horaire_regie} €/h)` : "—"}
        </span>
        <span className="text-slate-500">Déplacement × {nombreDeplacements}</span>
        <span className="text-right font-medium text-slate-900">
          {depl !== null ? `${eur(depl)}  (${tauxSite.forfait_deplacement} €)` : "—"}
        </span>
      </div>
    </div>
  );
}

function labelChampMateriel(type: TypeEquipementResume | undefined, cle: string): string {
  const champs = (type?.champs_en_tete_supplementaires as { cle: string; label: string }[] | undefined) ?? [];
  return champs.find((c) => c.cle === cle)?.label ?? cle;
}

function PhotoVignette({ photo }: { photo: { type: string; storage_path: string; horodatage: string } }) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    urlPhotoSignee(photo.storage_path).then(setUrl);
  }, [photo.storage_path]);

  return (
    <LienDocument href={url ?? undefined} titre={PHOTO_TYPES[photo.type] ?? "Photo"} className="block">
      <div className="h-24 w-24 overflow-hidden rounded-xl bg-slate-100">
        {url && (
          // eslint-disable-next-line @next/next/no-img-element -- vignette servie via une URL signée temporaire, pas un asset local
          <img src={url} alt="" className="h-24 w-24 object-cover" />
        )}
      </div>
      <p className="mt-1 text-center text-[10px] text-slate-500">{PHOTO_TYPES[photo.type] ?? photo.type}</p>
    </LienDocument>
  );
}

/// Suggère le prochain numéro libre (3ème partie, ex: "405-02-13")
/// pour un équipement installé via BI — Numéro Client-Numéro Site
/// toujours dérivé du site, jamais saisi.
function VueCorrection({
  bon,
  techniciensDisponibles,
  tauxSite,
  numeroAffaireSite,
  contactsSite = [],
  numerosEquipementSite,
  equipementsBi,
  typesEquipement,
  infosVisite,
  facturationDevis,
  onValide,
}: {
  equipementsBi: EquipementBi[];
  typesEquipement: TypeEquipementResume[];
  bon: Bon;
  techniciensDisponibles: string[];
  tauxSite: TauxSiteComplet;
  numeroAffaireSite: string;
  contactsSite?: ContactSite[];
  numerosEquipementSite: string[];
  infosVisite: InfosVisite | null;
  facturationDevis: InfosFacturationDevis | null;
  onValide: (avertissement?: string) => void;
}) {
  const devisAFacturer = Boolean(facturationDevis && !facturationDevis.moisFacturation && !facturationDevis.blocage);
  const [devisTermine, setDevisTermine] = useState(devisAFacturer);
  const [moisDevis, setMoisDevis] = useState(facturationDevis?.moisPropose ?? "");
  const [pole, setPole] = useState(bon.pole);
  const [visiteNumero, setVisiteNumero] = useState(String(bon.visite_numero ?? infosVisite?.proposition.numero ?? ""));
  const [visiteTotal, setVisiteTotal] = useState(String(bon.visite_total ?? infosVisite?.proposition.total ?? ""));
  const [visiteAnnee, setVisiteAnnee] = useState(String(bon.visite_annee ?? infosVisite?.proposition.annee ?? ""));
  const [autresSeries, setAutresSeries] = useState<Serie[]>(lireAutresSeries(bon.autres_series));
  const avecVisite = pole === Poles.entretienSousContrat;
  const [techniciens, setTechniciens] = useState<string[]>(bon.techniciens);
  const [dateDebut, setDateDebut] = useState(bon.date_debut);
  const [dateFin, setDateFin] = useState(bon.date_fin);
  const [dateIntervention, setDateIntervention] = useState(bon.date_intervention);
  const [tempsPasse, setTempsPasse] = useState(bon.temps_passe);
  const [nombreDeplacements, setNombreDeplacements] = useState(bon.nombre_deplacements);
  const [obsTech, setObsTech] = useState(bon.obs_tech);
  const [classementActuel, setClassementActuel] = useState(bon.classement);
  const [moisActuel, setMoisActuel] = useState(bon.mois_facturation);
  const [tarifs, setTarifs] = useState({ taux: tauxSite?.taux_horaire_regie ?? "", forfait: tauxSite?.forfait_deplacement ?? "" });
  const [equipementNom, setEquipementNom] = useState(bon.equipement_nom);
  const [equipementNumero, setEquipementNumero] = useState(
    () => bon.equipement_numero || suggererNumeroEquipement(numeroAffaireSite, numerosEquipementSite),
  );
  const [interventions, setInterventions] = useState<InterventionEquipement[]>(() => {
    // Installation neuve à plusieurs équipements : un numéro libre suggéré
    // pour chacun, sans jamais proposer deux fois le même.
    const numerosPris = [...numerosEquipementSite, equipementNumero];
    return interventionsDuBon(bon).map((inter, i) => {
      const nettoyee = { ...inter, prestas: inter.prestas.filter((p) => p.designation.trim()) };
      if (i === 0 || (inter.pole ?? bon.pole) !== Poles.installationNeuve) return nettoyee;
      const numero = inter.equipement_numero || suggererNumeroEquipement(numeroAffaireSite, numerosPris);
      numerosPris.push(numero);
      return { ...nettoyee, equipement_numero: numero };
    });
  });
  const [noteInterne, setNoteInterne] = useState(bon.note_interne);
  const [obsBureau, setObsBureau] = useState(bon.obs_bureau);
  const [email, setEmail] = useState(bon.email);
  const [erreur, setErreur] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [apercuEnCours, setApercuEnCours] = useState(false);
  const [enregistrement, startEnregistrement] = useTransition();
  const [enregistreA, setEnregistreA] = useState<string | null>(null);
  const router = useRouter();

  const emailValide = /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim());
  // Sur un BI à plusieurs pages, chaque page a son propre type.
  const poleDe = (i: number) => (pole === POLE_PLUSIEURS_TYPES ? (interventions[i]?.pole ?? "") : pole);
  const posesSupplementaires = interventions.slice(1).filter((_, j) => poleDe(j + 1) === Poles.installationNeuve);
  const numerosPoses = [
    ...(poleDe(0) === Poles.installationNeuve ? [equipementNumero] : []),
    ...posesSupplementaires.map((p) => p.equipement_numero ?? ""),
  ].map((n) => n.trim());
  const numeroEnDouble = (numero: string) =>
    numerosEquipementSite.includes(numero.trim()) || numerosPoses.filter((n) => n === numero.trim()).length > 1;
  const classementFinal = classementActuel;
  const moisRenseigne = classementFinal !== "facturer" || /^\d{2}-\d{4}$/.test(moisActuel.trim());
  const { signaler, fenetre } = useChampManquant();

  function manquePourValider(): [string, CibleChamp] | null {
    if (avecVisite) {
      const total = Number(visiteTotal);
      if (!Number.isInteger(total) || total < 1 || total > 12) return ["Indique le nombre de visites par an (1 à 12)", "bi-visite-total"];
      const numero = Number(visiteNumero);
      if (!Number.isInteger(numero) || numero < 1 || numero > total) return [`Indique le n° de la visite (1 à ${total})`, "bi-visite-numero"];
      const annee = Number(visiteAnnee);
      if (!Number.isInteger(annee) || annee < 2020 || annee > 2100) return ["Indique l'année du contrat (ex : 2026)", "bi-visite-annee"];
    }
    if (poleDe(0) === Poles.installationNeuve) {
      if (bon.materiel_type_equipement_id === null) return ["Le type d'équipement posé n'est pas renseigné sur ce BI", null];
      if (!equipementNom.trim()) return ["Renseigne le nom de l'équipement", "bi-eq-nom"];
      if (!equipementNumero.trim()) return ["Renseigne le numéro d'équipement", "bi-eq-numero"];
      if (numeroEnDouble(equipementNumero)) return ["Ce numéro d'équipement est déjà utilisé : choisis-en un autre", "bi-eq-numero"];
    }
    for (const [j, p] of interventions.entries()) {
      if (j === 0 || poleDe(j) !== Poles.installationNeuve) continue;
      if (!p.equipement_nom.trim()) return ["Renseigne le nom de l'équipement posé", `bi-eq-nom-${j}`];
      if (!(p.equipement_numero ?? "").trim()) return ["Renseigne le numéro de l'équipement posé", `bi-eq-numero-${j}`];
      if (numeroEnDouble(p.equipement_numero ?? "")) return ["Ce numéro d'équipement est déjà utilisé : choisis-en un autre", `bi-eq-numero-${j}`];
    }
    if (classementFinal === "") return ["Choisis un classement", "bi-classement"];
    if (!moisRenseigne) return ["Saisis le mois de facturation au format MM-AAAA (ex : 10-2026)", "bi-mois"];
    if (devisAFacturer && devisTermine) {
      if (!/^\d{2}-\d{4}$/.test(moisDevis.trim())) return ["Saisis le mois de facturation du devis au format MM-AAAA (ex : 10-2026)", "bi-devis-mois"];
      if (facturationDevis?.ecartAConfirmer)
        return ["Le montant de la commande diffère du devis : confirme l'écart, ou décoche « Ce BI termine le devis »", "bi-devis-ecart"];
    }
    if (!emailValide) return [email.trim() ? "L'email du client n'est pas valide" : "Renseigne l'email du client", "bi-email"];
    return null;
  }

  function valider() {
    setErreur(null);
    const manque = manquePourValider();
    if (manque) {
      signaler(manque[0], manque[1]);
      return;
    }
    const input = construireInput();
    startTransition(async () => {
      const res = await validerBI(bon.id, bon, input);
      if (!res.ok) {
        setErreur(res.erreur);
        return;
      }
      const avertissementValidation = res.avertissement;
      if (devisAFacturer && devisTermine) {
        const fact = await facturerDevisDepuisBI(bon.id, moisDevis);
        if (!fact.ok) {
          return onValide(
            [avertissementValidation, `Le devis n'est pas passé Facturable : ${fact.erreur}`].filter(Boolean).join(" "),
          );
        }
      }
      onValide(avertissementValidation);
    });
  }

  function enregistrer() {
    setErreur(null);
    setEnregistreA(null);
    const input = construireInput();
    startEnregistrement(async () => {
      const res = await enregistrerCorrectionBI(bon.id, bon, input);
      if (!res.ok) {
        setErreur(res.erreur);
        return;
      }
      setEnregistreA(new Date().toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" }));
      router.refresh();
    });
  }

  function construireInput(): CorrectionInput {
    return {
      pole,
      techniciens,
      date_debut: dateDebut,
      date_fin: dateFin,
      date_intervention: dateIntervention,
      temps_passe: tempsPasse,
      nombre_deplacements: nombreDeplacements,
      compte_rendu: interventions[0]?.compte_rendu ?? "",
      obs_tech: obsTech,
      obs_bureau: obsBureau,
      note_interne: noteInterne,
      email,
      prestas: (interventions[0]?.prestas ?? []).filter((p) => p.designation.trim()),
      devis_objet: (interventions[0]?.etat_equipement ?? []).includes("devis_a_etablir") ? (interventions[0]?.devis_objet ?? "").trim() : "",
      etat_equipement: interventions[0]?.etat_equipement ?? [],
      interventions_supplementaires: interventions.slice(1).map((inter) => ({
        ...inter,
        prestas: inter.prestas.filter((p) => p.designation.trim()),
        devis_objet: inter.etat_equipement.includes("devis_a_etablir") ? (inter.devis_objet ?? "").trim() : "",
      })),
      equipement_nom: poleDe(0) === Poles.installationNeuve ? equipementNom.trim() : bon.equipement_nom,
      equipement_numero: poleDe(0) === Poles.installationNeuve ? equipementNumero.trim() : bon.equipement_numero,
      mois_facturation: classementFinal === "facturer" || classementFinal === "maintenance" ? moisActuel.trim() : "",
      ...(classementFinal === "facturer" && !sansMontant(pole, bon.devis_id)
        ? { taux_horaire_facture: tarifs.taux, forfait_deplacement_facture: tarifs.forfait }
        : {}),
      visite: avecVisite
        ? { numero: Number(visiteNumero), total: Number(visiteTotal), annee: Number(visiteAnnee), autres: autresSeries.filter((s) => s.total !== Number(visiteTotal)) }
        : null,
    };
  }

  // L'onglet s'ouvre avant l'appel réseau, sinon les navigateurs le bloquent.
  async function ouvrirApercu() {
    setErreur(null);
    setApercuEnCours(true);
    const onglet = /android/i.test(navigator.userAgent) ? null : window.open("", "_blank");
    try {
      const reponse = await fetch(`/bi/${bon.id}/apercu`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(construireInput()),
      });
      if (!reponse.ok || !reponse.headers.get("Content-Type")?.includes("application/pdf")) throw new Error("apercu");
      const url = URL.createObjectURL(await reponse.blob());
      if (onglet) {
        onglet.location.href = url;
      } else {
        const lien = document.createElement("a");
        lien.href = url;
        lien.download = `Apercu-${bon.numero || "BI"}.pdf`;
        lien.click();
      }
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch {
      onglet?.close();
      setErreur("L'aperçu n'a pas pu être préparé. Réessaie dans un instant.");
    } finally {
      setApercuEnCours(false);
    }
  }

  return (
    <Section titre="Vérification & correction (bureau)">
      <div className="space-y-3">
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-600">Pôle</label>
          {pole === POLE_PLUSIEURS_TYPES ? (
            <p className="rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-700">
              Plusieurs types — une page par type :{" "}
              {interventions.map((inter) => labelPole(inter.pole ?? "")).join(", ")}
            </p>
          ) : (
            <select
              value={pole}
              onChange={(e) => setPole(e.target.value)}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-violet-600"
            >
              {Object.values(Poles).map((code) => (
                <option key={code} value={code}>
                  Pôle {code} · {labelPole(code)}
                </option>
              ))}
            </select>
          )}
        </div>

        <div>
          <p className="mb-1 text-xs font-medium text-slate-600">Techniciens</p>
          <div className="mb-2 flex flex-wrap gap-1.5">
            {techniciens.map((t) => (
              <span key={t} className="inline-flex items-center gap-1 rounded-full bg-violet-100 px-2.5 py-1 text-xs font-semibold text-violet-700">
                {t}
                <button onClick={() => setTechniciens((prev) => prev.filter((x) => x !== t))}>
                  <X className="h-3 w-3" strokeWidth={2.5} />
                </button>
              </span>
            ))}
          </div>
          {(
            <ListeRecherche
              valeur=""
              placeholder="+ Ajouter un intervenant"
              vide="Aucun technicien trouvé"
              options={techniciensDisponibles.filter((t) => !techniciens.includes(t)).map((t) => ({ valeur: t, label: t }))}
              onChange={(t) => t && setTechniciens((prev) => [...prev, t])}
            />
          )}
        </div>

        {avecPeriode(pole) ? (
          <div className="grid grid-cols-2 gap-2">
            <ChampDate label="Date de début" valeur={dateDebut} onChange={setDateDebut} />
            <ChampDate label="Date de fin" valeur={dateFin} onChange={setDateFin} />
          </div>
        ) : (
          <ChampDate label="Date d'intervention" valeur={dateIntervention} onChange={setDateIntervention} />
        )}

        <div className="grid grid-cols-2 gap-2">
          <Champ label="Temps passé" valeur={tempsPasse} onChange={setTempsPasse} />
          <Champ
            label="Nombre de déplacements"
            valeur={String(nombreDeplacements)}
            onChange={(v) => {
              const n = parseInt(v, 10);
              setNombreDeplacements(Number.isNaN(n) ? 0 : Math.max(0, n));
            }}
          />
        </div>

        {poleDe(0) === Poles.installationNeuve && (
          <>
            <Champ id="bi-eq-nom" label="Nom de l'équipement" valeur={equipementNom} onChange={setEquipementNom} />
            <div>
              <Champ id="bi-eq-numero" label="Numéro d'équipement" valeur={equipementNumero} onChange={setEquipementNumero} />
              {numeroEnDouble(equipementNumero) && (
                <p className="mt-1 text-xs font-semibold text-red-600">
                  Ce numéro existe déjà sur ce site — choisis-en un autre.
                </p>
              )}
              {numerosEquipementSite.length > 0 && (
                <p className="mt-1 text-xs text-slate-400">
                  Déjà utilisés sur ce site : {numerosEquipementSite.slice().sort().join(", ")}
                </p>
              )}
            </div>
          </>
        )}

        {interventions.map((inter, i) => {
          const label = equipementLabel({ pole, ...inter });
          function majIntervention(champs: Partial<InterventionEquipement>) {
            setInterventions((prev) => prev.map((ligne, j) => (j === i ? { ...ligne, ...champs } : ligne)));
          }
          return (
            <div key={i} className="rounded-xl border border-slate-200 p-3">
              <p className="mb-2 text-sm font-bold uppercase tracking-wide text-blue-700">
                {label ? `Équipement : ${label}` : interventions.length > 1 ? `Intervention ${i + 1}` : "Compte rendu"}
              </p>
              {(() => {
                const eq = equipementsBi.find((e) => e.id === inter.equipement_id);
                if (!eq) return null;
                const famille = typesEquipement.find((t) => t.id === eq.type_equipement_id);
                return (
                  <EquipementBureau
                    equipement={eq}
                    familleId={eq.type_equipement_id}
                    champsFamille={(famille?.champs_en_tete_supplementaires as ChampEnTete[] | undefined) ?? []}
                    photos={(bon.photos as unknown as PhotoBureau[] | null) ?? []}
                  />
                );
              })()}
              {i > 0 && poleDe(i) === Poles.installationNeuve && (
                <div className="mb-3 space-y-2">
                  <Champ
                    id={`bi-eq-nom-${i}`}
                    label="Nom de l'équipement"
                    valeur={inter.equipement_nom}
                    onChange={(v) => majIntervention({ equipement_nom: v })}
                  />
                  <Champ
                    id={`bi-eq-numero-${i}`}
                    label="Numéro d'équipement"
                    valeur={inter.equipement_numero ?? ""}
                    onChange={(v) => majIntervention({ equipement_numero: v })}
                  />
                  {numeroEnDouble(inter.equipement_numero ?? "") && (
                    <p className="text-xs font-semibold text-red-600">Ce numéro est déjà utilisé — choisis-en un autre.</p>
                  )}
                </div>
              )}
              {poleDe(i) === Poles.depannage ? (
                <EtatsEquipementModifiables
                  etats={inter.etat_equipement}
                  objet={inter.devis_objet ?? ""}
                  onChange={(etat_equipement) => majIntervention({ etat_equipement })}
                  onObjetChange={(devis_objet) => majIntervention({ devis_objet })}
                />
              ) : (
                inter.etat_equipement.length > 0 && (
                  <div className="mb-2 flex flex-wrap gap-1">
                    {inter.etat_equipement.map((e) => (
                      <span key={e} className="rounded-full bg-red-100 px-2 py-0.5 text-[11px] font-bold text-red-700">
                        {ETATS_EQUIPEMENT[e] ?? e}
                      </span>
                    ))}
                  </div>
                )
              )}
              <textarea
                value={inter.compte_rendu}
                onChange={(e) => majIntervention({ compte_rendu: e.target.value })}
                rows={4}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-violet-600"
              />
              {(inter.prestas.length > 0 || avecFournitureMateriel(poleDe(i))) && (
                <div className="mt-3 overflow-hidden rounded-xl border border-slate-200">
                  <div className="bg-slate-50 px-3 py-2">
                    <p className="text-xs font-bold uppercase tracking-wide text-slate-500">Fourniture de matériel</p>
                    <p className="text-[11px] text-slate-400">Prix à saisir par le bureau</p>
                  </div>
                  <div className="divide-y divide-slate-100">
                    {inter.prestas.map((p, j) => (
                      <div key={j} className="flex items-center gap-3 px-3 py-2">
                        <div className="min-w-0 flex-1">
                          <input
                            value={p.designation}
                            placeholder="Désignation"
                            onChange={(e) =>
                              majIntervention({
                                prestas: inter.prestas.map((ligne, k) => (k === j ? { ...ligne, designation: e.target.value } : ligne)),
                              })
                            }
                            title="Désignation (modifiable)"
                            className="w-full rounded-lg border border-slate-200 px-2 py-1.5 text-sm font-medium text-slate-800 outline-none focus:border-violet-600"
                          />
                        </div>
                        <div className="flex shrink-0 items-center gap-1">
                          <span className="text-xs text-slate-400">×</span>
                          <input
                            value={p.quantite}
                            onChange={(e) =>
                              majIntervention({
                                prestas: inter.prestas.map((ligne, k) => (k === j ? { ...ligne, quantite: e.target.value } : ligne)),
                              })
                            }
                            inputMode="decimal"
                            placeholder="0"
                            title="Quantité (modifiable)"
                            className="w-14 rounded-lg border border-slate-200 px-2 py-1.5 text-right text-sm outline-none focus:border-violet-600"
                          />
                        </div>
                        <div className="flex shrink-0 items-center gap-1">
                          <input
                            value={p.pu ?? ""}
                            onChange={(e) =>
                              majIntervention({
                                prestas: inter.prestas.map((ligne, k) => (k === j ? { ...ligne, pu: e.target.value } : ligne)),
                              })
                            }
                            placeholder="0,00"
                            className="w-20 rounded-lg border border-slate-200 px-2 py-1.5 text-right text-sm outline-none focus:border-violet-600"
                          />
                          <span className="text-xs text-slate-400">€</span>
                        </div>
                        <span className="w-20 shrink-0 text-right text-sm font-semibold text-slate-700">
                          {montantLigne(p) !== null ? eur(montantLigne(p)!) : "—"}
                        </span>
                        <button
                          type="button"
                          onClick={() => majIntervention({ prestas: inter.prestas.filter((_, k) => k !== j) })}
                          title="Retirer cet article"
                          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-red-500 hover:bg-red-50"
                        >
                          <X className="h-4 w-4" strokeWidth={2} />
                        </button>
                      </div>
                    ))}
                  </div>
                  <div className="border-t border-slate-100 px-3 py-2">
                    <button
                      type="button"
                      onClick={() => majIntervention({ prestas: [...inter.prestas, { designation: "", quantite: "1", pu: "" }] })}
                      className="inline-flex items-center gap-1 text-sm font-semibold text-violet-700 hover:text-violet-900"
                    >
                      <Plus className="h-4 w-4" strokeWidth={2} />
                      Ajouter un article
                    </button>
                  </div>
                  {totalHT(inter.prestas) > 0 && (
                    <div className="flex items-center justify-between border-t border-slate-200 bg-slate-50 px-3 py-2">
                      <span className="text-sm font-bold text-slate-900">Total HT</span>
                      <span className="text-sm font-bold text-slate-900">{eur(totalHT(inter.prestas))}</span>
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}

        {avecVisite && (
          <div className="rounded-xl border border-teal-200 bg-teal-50/50 p-3">
            <p className="mb-2 text-xs font-bold uppercase tracking-wide text-teal-700">Visite d&apos;entretien</p>
            <div className="flex flex-wrap items-end gap-2 text-sm">
              <span className="pb-2 text-slate-600">Visite n°</span>
              <input
                id="bi-visite-numero"
                value={visiteNumero}
                onChange={(e) => setVisiteNumero(e.target.value)}
                inputMode="numeric"
                className="w-14 rounded-lg border border-slate-200 px-2 py-1.5 text-center text-sm outline-none focus:border-violet-600"
              />
              <span className="pb-2 text-slate-600">de</span>
              <input
                id="bi-visite-total"
                value={visiteTotal}
                onChange={(e) => setVisiteTotal(e.target.value)}
                inputMode="numeric"
                className="w-14 rounded-lg border border-slate-200 px-2 py-1.5 text-center text-sm outline-none focus:border-violet-600"
              />
              <span className="pb-2 text-slate-600">— année</span>
              <input
                id="bi-visite-annee"
                value={visiteAnnee}
                onChange={(e) => setVisiteAnnee(e.target.value)}
                inputMode="numeric"
                className="w-20 rounded-lg border border-slate-200 px-2 py-1.5 text-center text-sm outline-none focus:border-violet-600"
              />
            </div>
            <p className="mt-1.5 text-[11px] text-slate-500">
              Pré-rempli d&apos;après les visites déjà validées. Une visite faite en janvier peut être rattachée à
              l&apos;année précédente.
            </p>
            {infosVisite && (
              <AutresSeries
                frequences={infosVisite.frequences}
                totalPrincipal={Number(visiteTotal)}
                autres={autresSeries.filter((s) => s.total !== Number(visiteTotal))}
                onChange={setAutresSeries}
              />
            )}
            {infosVisite && <RelevesDeLaVisite equipements={infosVisite.equipements} dejaFaits={infosVisite.dejaFaits} />}
          </div>
        )}

        <BlocClassement
          bon={bon}
          tauxSite={tauxSite}
          avecTarifs={!sansMontant(pole, bon.devis_id)}
          onChange={setClassementActuel}
          onMoisChange={setMoisActuel}
          onTarifsChange={setTarifs}
        />
        {facturationDevis && (
          <BlocFacturationDevis
            infos={facturationDevis}
            biId={bon.id}
            enValidation
            termine={devisTermine}
            onTermine={setDevisTermine}
            mois={moisDevis}
            onMois={setMoisDevis}
          />
        )}
        {classementFinal === "facturer" && !sansMontant(pole, bon.devis_id) && (
          <BlocMainDoeuvreDeplacement
            tempsPasse={tempsPasse}
            nombreDeplacements={nombreDeplacements}
            tauxSite={{ taux_horaire_regie: tarifs.taux, forfait_deplacement: tarifs.forfait }}
          />
        )}
        {classementFinal === "" && (
          <p className="text-xs font-medium text-amber-600">Choisis un classement ci-dessus avant de valider.</p>
        )}
        {!moisRenseigne && (
          <p className="text-xs font-medium text-amber-600">
            Saisis le mois de facturation au format MM-AAAA (ex : 10-2026) avant de valider.
          </p>
        )}

        <div>
          <label className="mb-1 block text-xs font-medium text-slate-600">Observations technicien</label>
          <textarea
            value={obsTech}
            onChange={(e) => setObsTech(e.target.value)}
            rows={2}
            className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-violet-600"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-600">Observation du bureau (imprimée sur le BI « OGEC Services : »)</label>
          <textarea
            value={obsBureau}
            onChange={(e) => setObsBureau(e.target.value)}
            rows={2}
            className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-violet-600"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-600">Remarque interne (non imprimée)</label>
          <textarea
            value={noteInterne}
            onChange={(e) => setNoteInterne(e.target.value)}
            rows={2}
            className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-violet-600"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-600">Email du client</label>
          {contactsSite.length > 0 && (
            <select
              value={contactsSite.some((c) => c.email === email.trim().toLowerCase()) ? email.trim().toLowerCase() : "autre"}
              onChange={(e) => {
                if (e.target.value === "autre") {
                  setEmail("");
                  document.getElementById("bi-email")?.focus();
                } else setEmail(e.target.value);
              }}
              className="mb-2 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-violet-600"
            >
              {contactsSite.map((c) => (
                <option key={c.email} value={c.email}>
                  {[c.nom, c.role, c.email].filter(Boolean).join(" – ")}
                </option>
              ))}
              <option value="autre">Autre adresse…</option>
            </select>
          )}
          <input
            id="bi-email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-violet-600"
          />
        </div>
      </div>

      {erreur && <p className="mt-3 text-sm text-red-600">{erreur}</p>}

      <button
        type="button"
        onClick={ouvrirApercu}
        disabled={apercuEnCours || pending}
        className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-fuchsia-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-fuchsia-700 disabled:opacity-60"
      >
        <Eye className="h-4 w-4" strokeWidth={2} />
        {apercuEnCours ? "Préparation de l'aperçu..." : "Aperçu PDF avant validation"}
      </button>
      <button
        type="button"
        onClick={enregistrer}
        disabled={enregistrement || pending}
        className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition disabled:opacity-60 text-white shadow-sm bg-sky-600 hover:bg-sky-700"
      >
        <Save className="h-4 w-4" strokeWidth={2} />
        {enregistrement ? "Enregistrement..." : "Enregistrer sans valider"}
      </button>
      {enregistreA && <p className="mt-1 text-center text-xs font-medium text-brand-green-dark">Modifications enregistrées à {enregistreA}. Le BI reste à vérifier.</p>}
      <button
        onClick={valider}
        disabled={pending || enregistrement}
        className="mt-2 w-full rounded-xl bg-violet-600 px-4 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-violet-700 disabled:opacity-50"
      >
        {pending ? "Validation..." : "✓ Valider"}
      </button>
      {fenetre}
    </Section>
  );
}

function EtatsEquipementModifiables({
  etats,
  objet,
  onChange,
  onObjetChange,
}: {
  etats: string[];
  objet: string;
  onChange: (etats: string[]) => void;
  onObjetChange: (objet: string) => void;
}) {
  const devis = etats.includes("devis_a_etablir");
  const etat = etats.includes("hors_service") ? "hors_service" : etats.includes("operationnel") ? "operationnel" : "";
  const autres = etats.filter((e) => !["devis_a_etablir", "hors_service", "operationnel"].includes(e));
  const composer = (d: boolean, e: string) => [...(d ? ["devis_a_etablir"] : []), ...(e ? [e] : []), ...autres];
  const puce = (actif: boolean, plein: string, clair: string) =>
    `rounded-full border px-3 py-1 text-xs font-bold shadow-sm transition ${actif ? plein : clair}`;
  return (
    <div className="mb-2">
      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={() => onChange(composer(!devis, etat))}
          className={puce(devis, "border-amber-500 bg-amber-500 text-white", "border-amber-300 bg-amber-50 text-amber-700 hover:bg-amber-100")}
        >
          {devis ? "✓ " : ""}Devis à établir
        </button>
        <span className="mx-1 h-4 w-px bg-slate-200" />
        <button
          type="button"
          onClick={() => onChange(composer(devis, etat === "hors_service" ? "" : "hors_service"))}
          className={puce(etat === "hors_service", "border-red-600 bg-red-600 text-white", "border-red-300 bg-red-50 text-red-700 hover:bg-red-100")}
        >
          {etat === "hors_service" ? "✓ " : ""}Hors service
        </button>
        <button
          type="button"
          onClick={() => onChange(composer(devis, etat === "operationnel" ? "" : "operationnel"))}
          className={puce(etat === "operationnel", "border-green-600 bg-green-600 text-white", "border-green-300 bg-green-50 text-green-700 hover:bg-green-100")}
        >
          {etat === "operationnel" ? "✓ " : ""}En service
        </button>
      </div>
      {devis && (
        <div className="mt-2">
          <label className="mb-1 block text-xs font-semibold text-amber-800">Objet du devis</label>
          <input
            value={objet}
            onChange={(ev) => onObjetChange(ev.target.value)}
            placeholder="Ex : remplacement flow-switch"
            className="w-full rounded-lg border border-amber-300 bg-amber-50/50 px-3 py-2 text-sm outline-none focus:border-amber-500"
          />
        </div>
      )}
    </div>
  );
}

function BoutonRattacher({ biId, enAttente }: { biId: string; enAttente: number }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState<string | null>(null);
  return (
    <div className="mt-3 flex flex-wrap items-center gap-2">
      <button
        type="button"
        disabled={pending}
        onClick={() =>
          startTransition(async () => {
            const res = await rattacherRelevesEnAttente(biId);
            setMessage(res.ok ? `${res.nombre ?? 0} relevé(s) rattaché(s).` : res.erreur);
            router.refresh();
          })
        }
        className="rounded-lg border border-teal-300 bg-white px-3 py-1.5 text-xs font-semibold text-teal-700 transition hover:bg-teal-50 disabled:opacity-60"
      >
        {pending ? "Rattachement..." : `Rattacher les relevés en attente (${enAttente})`}
      </button>
      {message && <span className="text-xs text-slate-600">{message}</span>}
    </div>
  );
}

/// Équipements entretenus avec ou sans relevé technique — la visite compte
/// pour tous, l'alerte n'est qu'une information.
function RelevesDeLaVisite({
  equipements,
  dejaFaits,
  rattaches,
}: {
  equipements: { nom: string; avecReleve: boolean }[];
  dejaFaits: { nom: string; bi: string }[];
  rattaches?: boolean;
}) {
  const deja = dejaFaits.length > 0 && (
    <p className="mt-2 rounded-lg bg-slate-100 px-2.5 py-1.5 text-xs text-slate-600">
      Déjà entretenus ({dejaFaits.length}) {[...new Set(dejaFaits.map((d) => d.bi))].join(" ; ")} — ni recomptés
      ni re-annotés.
    </p>
  );
  if (equipements.length === 0) {
    return deja || <p className="mt-2 text-xs text-slate-500">Aucun équipement dans les groupes cochés.</p>;
  }
  const sansReleve = equipements.filter((e) => !e.avecReleve);
  const nbAvec = equipements.length - sansReleve.length;
  return (
    <div className="mt-2 space-y-1.5 text-xs">
      <p className="font-semibold text-slate-700">
        {nbAvec} / {equipements.length} équipement(s) avec relevé technique{" "}
        {rattaches ? "rattaché à cette visite" : "en attente (rattachés à la validation)"}
      </p>
      {sansReleve.length > 0 && (
        <p className="rounded-lg bg-amber-50 px-2.5 py-1.5 text-amber-800">
          Sans relevé technique ({sansReleve.length}) : {sansReleve.map((e) => e.nom).join(", ")} — la visite compte
          quand même pour eux.
        </p>
      )}
      {deja}
    </div>
  );
}

function Section({ titre, children }: { titre: string; children: React.ReactNode }) {
  return (
    <div className="mb-3 rounded-2xl bg-white p-4 shadow-sm">
      <p className="mb-2 text-sm font-bold text-slate-900">{titre}</p>
      {children}
    </div>
  );
}

function Ligne({ label, valeur }: { label: string; valeur: string }) {
  return (
    <div className="flex gap-2 py-0.5 text-sm">
      <span className="w-36 shrink-0 font-semibold text-slate-500">{label}</span>
      <span className="text-slate-800">{valeur}</span>
    </div>
  );
}

/// Date stockée "jj/mm/aaaa", saisie avec le calendrier du navigateur.
function ChampDate({ label, valeur, onChange }: { label: string; valeur: string; onChange: (v: string) => void }) {
  return (
    <div>
      <label className="mb-1 block text-xs font-medium text-slate-600">{label}</label>
      <input
        type="date"
        value={dateFrVersIso(valeur)}
        onChange={(e) => onChange(formaterDate(e.target.value))}
        className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-violet-600"
      />
    </div>
  );
}

function Champ({ id, label, valeur, onChange }: { id?: string; label: string; valeur: string; onChange: (v: string) => void }) {
  return (
    <div>
      <label className="mb-1 block text-xs font-medium text-slate-600">{label}</label>
      <input
        id={id}
        value={valeur}
        onChange={(e) => onChange(e.target.value)}
        className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-violet-600"
      />
    </div>
  );
}

/// Suites de la validation en échec (mise à jour GMAO, archivage du PDF) :
/// détail et relance, sans risque de doublon.
function BandeauIncidents({
  incidents,
  biId,
  onRelance,
}: {
  incidents: { id: string; source: string; titre: string; detail: string; created_at: string }[];
  biId: string;
  onRelance: (message: string) => void;
}) {
  const [enCours, startRelance] = useTransition();
  const [erreur, setErreur] = useState<string | null>(null);
  return (
    <div className="mb-4 rounded-2xl border border-red-200 bg-red-50 p-4">
      {incidents.map((i) => (
        <div key={i.id} className="mb-2">
          <p className="text-sm font-bold text-red-800">{i.titre}</p>
          <p className="whitespace-pre-line text-xs text-red-700">{i.detail}</p>
          <p className="text-[11px] text-red-500">
            {new Date(i.created_at).toLocaleString("fr-FR", { timeZone: "Indian/Reunion", dateStyle: "short", timeStyle: "short" })}
          </p>
        </div>
      ))}
      <button
        type="button"
        disabled={enCours}
        onClick={() =>
          startRelance(async () => {
            setErreur(null);
            const r = await relancerSuitesValidation(biId);
            if (!r.ok) return setErreur(r.erreur);
            onRelance(r.avertissement ?? "Relance réussie : mise à jour GMAO et archivage du PDF sont faits.");
          })
        }
        className="mt-1 rounded-xl bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-60"
      >
        {enCours ? "Relance..." : "Relancer la mise à jour"}
      </button>
      {erreur && <p className="mt-2 text-sm text-red-700">{erreur}</p>}
    </div>
  );
}
