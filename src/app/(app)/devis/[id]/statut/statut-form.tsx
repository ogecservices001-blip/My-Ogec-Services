"use client";

import { ListeRecherche } from "@/components/liste-recherche";
import { useChampManquant } from "@/components/champ-manquant";
import { ModaleEnvoiDevis } from "./modale-envoi";
import type { BiPourMessage } from "@/lib/devis/message-envoi";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Plus, FileText, Pencil, Send, History, Trash2, CalendarPlus } from "lucide-react";
import type { Tables } from "@/lib/types";
import { labelNatureDevis } from "@/lib/devis/constants";
import { pavesDuDevis } from "@/lib/devis/paves";
import {
  changerStatutDevis,
  lierEquipementsPaves,
  majSuiviFournitures,
  marquerDevisEnvoye,
  modifierMoisFacturation,
  type StatutDevisInput,
} from "../../actions";
import { calculerStatutDevis, LABEL_STATUT_DEVIS } from "../../statut";
import { etatCommandeFournisseur, etatPlanification } from "@/lib/devis/suivi-execution";
import { PastilleCommandeFournisseur, PastillePlanification } from "@/components/devis/pastilles-execution";
import { eur } from "../../registre-liste";
import { formaterDate, dateFrVersIso } from "@/lib/format";
import { StatutBadge } from "@/components/bi/statut-badge";
import { ModaleSuppressionDevis } from "./modale-devis";
import { SuiviCommercial } from "./suivi-commercial";
import { BlocCommandeClient, ChoixFichiersCommande, champsRetenus, ecartCommande, envoyerFichiersCommande } from "./commande-client";
import { appliquerLectureCommande, confirmerEcartCommande, type LectureCommande } from "../../commande-client-actions";
import { fichiersCommandeClient } from "@/lib/devis/commande-client";
import { fichiersDevisFournisseurs } from "@/lib/devis/devis-fournisseurs";
import { BlocDevisFournisseurs } from "../../devis-fournisseurs";
import { BlocBiPapier } from "../../bi-papier";
import { BlocFacturationPartielle } from "./facturation-partielle";
import { remiseActive, remiseDuDevis } from "@/lib/devis/pricing";

type Devis = Tables<"devis">;
type Mode = "choix" | "commander";

export function StatutDevisForm({
  devis,
  site,
  emailClient,
  realise,
  equipements,
  commandesFournisseur,
  bonsIntervention,
  dateExecution,
  heuresExecutees,
  deplacementsExecutes,
  isAdmin,
  nbCreneaux,
  revisions,
  biOrigine,
  livraisonPrevue,
  dateCreneau,
}: {
  devis: Devis;
  livraisonPrevue: string;
  dateCreneau: string;
  site: { nom: string; site: string } | null;
  emailClient: string;
  realise: boolean;
  equipements: { id: string; nom: string; numero_equipement: string; localisation: string }[];
  commandesFournisseur: { id: string; numero: string; fournisseurNom: string; montantTtc: number }[];
  bonsIntervention: { id: string; numero: string; statut: string }[];
  dateExecution: string;
  heuresExecutees: string;
  deplacementsExecutes: number;
  isAdmin: boolean;
  nbCreneaux: number;
  revisions: { id: string; numero: string; date: string; revisePar: string }[];
  biOrigine: BiPourMessage | null;
}) {
  const router = useRouter();
  const [modification, setModification] = useState(false);
  const [mode, setMode] = useState<Mode>("choix");
  const [messageCommande, setMessageCommande] = useState<string | null>(null);
  const [dateCommande, setDateCommande] = useState(devis.date_commande_client);
  const [reference, setReference] = useState(devis.reference_client || "BPA par mail");
  const [fichiersCommande, setFichiersCommande] = useState<File[]>([]);
  const [lectureCommande, setLectureCommande] = useState<LectureCommande | null>(null);
  const [confirmationEcart, startConfirmationEcart] = useTransition();
  const ecart = ecartCommande(devis.montant_commande, devis.montant);
  const ecartAConfirmer = ecart !== null && !devis.ecart_commande_confirme;

  function recevoirLecture(lecture: LectureCommande | null) {
    setLectureCommande(lecture);
    if (!lecture) return;
    if (lecture.extraction.date_commande) setDateCommande(lecture.extraction.date_commande);
    if (lecture.reference) setReference(lecture.reference);
  }

  function confirmerEcart() {
    startConfirmationEcart(async () => {
      const res = await confirmerEcartCommande(devis.id);
      if (!res.ok) {
        setErreurFacturation(res.erreur);
        return;
      }
      router.refresh();
    });
  }
  const equipementsEnregistres = [devis.equipement_id, ...devis.equipements_supplementaires].filter(
    (id): id is string => Boolean(id),
  );
  const paves = pavesDuDevis(devis);
  const choixEnregistres = paves.map((p) => p.equipementId ?? "");
  const [equipementIds, setEquipementIds] = useState(choixEnregistres);
  const [moisFacturation, setMoisFacturation] = useState(devis.mois_facturation);
  const [pending, startTransition] = useTransition();
  const [facturationPending, startFacturation] = useTransition();
  const [modaleEnvoi, setModaleEnvoi] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const [dateEnvoi, setDateEnvoi] = useState<string | null>(null);
  const [erreurFacturation, setErreurFacturation] = useState<string | null>(null);

  const { signaler, fenetre } = useChampManquant();


  function enregistrerFacturation() {
    setErreurFacturation(null);
    if (moisFacturation.trim() && !/^\d{2}-\d{4}$/.test(moisFacturation.trim())) {
      signaler("Saisis le mois de facturation au format MM-AAAA (ex : 10-2026)", "devis-mois-facturation");
      return;
    }
    if (ecartAConfirmer && moisFacturation.trim()) {
      signaler("Le montant de la commande diffère du devis", "devis-confirmer-ecart", {
        detail: "Confirme l'écart avant de passer le devis en facturable.",
      });
      return;
    }
    startFacturation(async () => {
      const res = await modifierMoisFacturation(devis.id, moisFacturation.trim());
      if (!res.ok) {
        setErreurFacturation(res.erreur);
        return;
      }
      router.refresh();
    });
  }

  function enregistrerEquipement() {
    setErreur(null);
    startTransition(async () => {
      const res = await lierEquipementsPaves(devis.id, equipementIds);
      if (!res.ok) {
        setErreur(res.erreur);
        return;
      }
      router.refresh();
    });
  }

  const statutActuel = LABEL_STATUT_DEVIS[
    calculerStatutDevis({
      numero: devis.numero,
      annule: devis.annule,
      commande: Boolean(devis.date_commande_client),
      realise,
      facturable: Boolean(devis.mois_facturation),
      facture: Boolean(devis.facture_numero),
      perdu: Boolean(devis.perdu_le),
      envoye: Boolean(devis.envoyee_le),
    })
  ];

  const etatPlanif = etatPlanification(devis, Boolean(dateCreneau));
  const etatFournitures = etatCommandeFournisseur(devis);

  function majFournitures(valeurs: { fourniture_stock_comptoir?: boolean; commande_fournisseur_terminee?: boolean; date_mise_a_disposition_fourniture?: string }) {
    setErreur(null);
    startTransition(async () => {
      const res = await majSuiviFournitures(devis.id, valeurs);
      if (!res.ok) {
        setErreur(res.erreur);
        return;
      }
      router.refresh();
    });
  }

  const equipementsLies = equipementsEnregistres
    .map((id) => equipements.find((e) => e.id === id))
    .filter((e) => e !== undefined);

  const infosDevis: [string, string][] = [
    ["Item", devis.item],
    ["Rédacteur", devis.redacteur],
    ["Nature", devis.nature ? labelNatureDevis(devis.nature) : ""],
    ["Date devis", devis.date_devis],
    ["Montant", devis.montant !== null ? eur(devis.montant) : ""],
    [
      "Remise exceptionnelle",
      !remiseActive(remiseDuDevis(devis))
        ? ""
        : devis.remise_type === "pct"
          ? `${String(devis.remise_valeur).replace(".", ",")} %`
          : eur(devis.remise_valeur ?? 0),
    ],
    ["Heures prévues", devis.heures_prevues !== null ? `${(Math.round(Number(devis.heures_prevues) * 10) / 10).toLocaleString("fr-FR")} h` : ""],
    ["Débours matériel prévu", devis.debours_materiel_prevu !== null ? eur(devis.debours_materiel_prevu) : ""],
    ["Date commande client", formaterDate(devis.date_commande_client)],
    ["Référence client", devis.reference_client],
    ["Date mise à disposition fourniture", formaterDate(devis.date_mise_a_disposition_fourniture)],
    ["Mois de facturation", devis.mois_facturation],
    ["Email responsable contrat", emailClient],
    [
      equipementsLies.length > 1 ? "Équipements liés" : "Équipement lié",
      equipementsLies
        .map((e) =>
          [e.nom, e.localisation]
            .filter(Boolean)
            .join(" — "),
        )
        .join(" / "),
    ],
    ["N° BI historique", devis.bi_reference_historique],
    ["Remarques", devis.remarques],
    ["Créé le", new Date(devis.created_at).toLocaleDateString("fr-FR")],
    ["Dernière modification", new Date(devis.updated_at).toLocaleDateString("fr-FR")],
  ];

  function appliquer(input: StatutDevisInput) {
    setErreur(null);
    startTransition(async () => {
      const res = await changerStatutDevis(devis.id, input);
      if (!res.ok) {
        setErreur(res.erreur);
        return;
      }
      router.push("/devis");
      router.refresh();
    });
  }

  // La commande du client est envoyée d'abord : si l'envoi échoue, le devis
  // ne passe pas en commandé et rien n'est perdu.
  function validerCommande() {
    setErreur(null);
    if (!dateCommande.trim()) {
      signaler("Renseigne la date de commande du client", "devis-date-commande");
      return;
    }
    startTransition(async () => {
      if (fichiersCommande.length > 0) {
        const envoi = await envoyerFichiersCommande(devis.id, fichiersCommande);
        if (!envoi.ok) {
          setErreur(envoi.erreur);
          return;
        }
      }
      const res = await changerStatutDevis(devis.id, { date_commande_client: dateCommande, reference_client: reference, annule: false });
      if (!res.ok) {
        setErreur(res.erreur);
        return;
      }
      if (lectureCommande) {
        const enrichissement = await appliquerLectureCommande(devis.id, {
          champs: champsRetenus(lectureCommande, new Set(lectureCommande.propositions.map((p) => p.cle))),
          montantCommande: lectureCommande.extraction.montant_ht,
        });
        if (!enrichissement.ok) {
          setErreur(`Commande enregistrée, mais la fiche client n'a pas pu être complétée : ${enrichissement.erreur}`);
          router.refresh();
          return;
        }
      }
      const n = fichiersCommande.length;
      setMessageCommande(n === 0 ? "Commande validée." : `Commande validée, ${n} fichier${n > 1 ? "s" : ""} enregistré${n > 1 ? "s" : ""}.`);
      setFichiersCommande([]);
      setLectureCommande(null);
      setMode("choix");
      router.refresh();
    });
  }

  return (
    <div>
      {fenetre}
      {modification && (
        <ModaleSuppressionDevis
          devis={devis}
          liens={{
            nbCommandes: commandesFournisseur.length,
            nbBons: bonsIntervention.length,
            nbCreneaux,
          }}
          onClose={() => setModification(false)}
        />
      )}
      <Link
        href="/devis"
        className="mb-4 inline-flex items-center gap-1.5 rounded-lg bg-white px-3 py-1.5 text-sm font-semibold text-slate-600 shadow-sm transition hover:bg-slate-50 hover:text-slate-900"
      >
        <ArrowLeft className="h-4 w-4" strokeWidth={2.5} />
        Retour
      </Link>

      <div className="mb-5 rounded-2xl bg-white p-4 shadow-sm">
        <p className="font-bold text-slate-900">{devis.numero || "(sans référence)"}</p>
        <p className="mt-0.5 text-sm font-semibold text-slate-700">
          {[site?.nom, site?.site].filter(Boolean).join(" — ")}
        </p>
        {devis.libelle && <p className="text-base font-medium text-blue-900">{devis.libelle}</p>}
        <p className="mt-2 text-sm font-medium text-blue-900">
          Statut actuel : {statutActuel}
          {devis.envoyee_le && dateEnvoi === null && (
            <>
              {" "}— envoyé le {devis.envoyee_le}
              {isAdmin && (
                <button
                  type="button"
                  onClick={() => setDateEnvoi(dateFrVersIso(devis.envoyee_le))}
                  className="ml-2 font-semibold text-blue-900 underline hover:text-blue-700"
                >
                  modifier la date
                </button>
              )}
            </>
          )}
        </p>
        {etatPlanif && etatFournitures && (
          <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm font-medium text-blue-900">
            <span className="flex items-center gap-1.5">
              Planification : <PastillePlanification etat={etatPlanif} dateCreneau={dateCreneau} grande />
            </span>
            <span className="flex items-center gap-1.5">
              Commande fournisseur : <PastilleCommandeFournisseur etat={etatFournitures} miseADisposition={devis.date_mise_a_disposition_fourniture} grande />
            </span>
            {isAdmin && (
              <label className="flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={devis.fourniture_stock_comptoir}
                  disabled={pending}
                  onChange={(e) => majFournitures({ fourniture_stock_comptoir: e.target.checked })}
                  className="h-4 w-4 accent-brand-green"
                />
                Fournitures sur stock / achetées au comptoir
              </label>
            )}
            {isAdmin && !devis.fourniture_stock_comptoir && (devis.debours_materiel_prevu ?? 0) > 0 && (
              <label className="flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={devis.commande_fournisseur_terminee}
                  disabled={pending}
                  onChange={(e) =>
                    majFournitures(
                      e.target.checked && !devis.date_mise_a_disposition_fourniture && livraisonPrevue
                        ? { commande_fournisseur_terminee: true, date_mise_a_disposition_fourniture: formaterDate(livraisonPrevue) }
                        : { commande_fournisseur_terminee: e.target.checked },
                    )
                  }
                  className="h-4 w-4 accent-brand-green"
                />
                Toutes les fournitures sont commandées
              </label>
            )}
            {isAdmin && !devis.fourniture_stock_comptoir && devis.commande_fournisseur_terminee && (devis.debours_materiel_prevu ?? 0) > 0 && (
              <label className="flex items-center gap-1.5">
                Mise à disposition le
                <input
                  type="date"
                  value={dateFrVersIso(devis.date_mise_a_disposition_fourniture)}
                  disabled={pending}
                  onChange={(e) => majFournitures({ date_mise_a_disposition_fourniture: formaterDate(e.target.value) })}
                  className="rounded-lg border border-slate-200 bg-white px-2 py-0.5 text-sm text-slate-800"
                />
              </label>
            )}
          </div>
        )}

        <div className="mt-3 flex flex-wrap items-center gap-2">
          <a
            href={`/devis/${devis.id}/pdf`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-sm font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50"
          >
            <FileText className="h-4 w-4" strokeWidth={2} />
            Imprimer
          </a>
          <button
            onClick={() => setModaleEnvoi(true)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-brand-green px-3 py-1.5 text-sm font-semibold text-white shadow-sm transition hover:bg-brand-green-dark disabled:opacity-60"
          >
            <Send className="h-4 w-4" strokeWidth={2} />
            {devis.envoyee_le ? "Renvoyer au client" : "Envoyer au client"}
          </button>
          {isAdmin && devis.numero && !devis.envoyee_le && !devis.annule && dateEnvoi === null && (
            <button
              onClick={() => setDateEnvoi(new Intl.DateTimeFormat("en-CA", { timeZone: "Indian/Reunion" }).format(new Date()))}
              title="Devis envoyé en dehors de l'appli (mail perso, remis en main propre…)"
              className="inline-flex items-center gap-1.5 rounded-xl border border-sky-200 bg-white px-3 py-1.5 text-sm font-semibold text-sky-700 shadow-sm transition hover:bg-sky-50"
            >
              <Send className="h-4 w-4" strokeWidth={2} />
              Marquer comme envoyé
            </button>
          )}
          {isAdmin && !devis.numero && (
            <Link
              href={`/devis/nouveau?brouillonId=${devis.id}`}
              className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-3 py-1.5 text-sm font-semibold text-white shadow-sm transition hover:bg-amber-600"
            >
              <Pencil className="h-4 w-4" strokeWidth={2} />
              Reprendre et créer le devis
            </Link>
          )}
          {isAdmin && devis.numero && !devis.date_commande_client && !devis.annule && (
            <Link
              href={`/devis/nouveau?reviserId=${devis.id}`}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-sm font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50"
            >
              <History className="h-4 w-4" strokeWidth={2} />
              Réviser
            </Link>
          )}
          {isAdmin && (
            <button
              onClick={() => setModification(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 bg-white px-3 py-1.5 text-sm font-semibold text-red-600 shadow-sm transition hover:bg-red-50"
            >
              <Trash2 className="h-4 w-4" strokeWidth={2} />
              Supprimer
            </button>
          )}
        </div>
        {dateEnvoi !== null && (
          <div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl bg-sky-50 px-3 py-2">
            <label htmlFor="devis-date-envoi" className="text-sm font-semibold text-slate-700">
              Envoyé au client le
            </label>
            <input
              id="devis-date-envoi"
              type="date"
              value={dateEnvoi}
              onChange={(e) => setDateEnvoi(e.target.value)}
              className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-sm"
            />
            <button
              type="button"
              disabled={pending}
              onClick={() => {
                if (!dateEnvoi) {
                  signaler("Indique la date d'envoi", "devis-date-envoi");
                  return;
                }
                startTransition(async () => {
                  const res = await marquerDevisEnvoye(devis.id, dateEnvoi);
                  if (!res.ok) {
                    setErreur(res.erreur);
                    return;
                  }
                  setDateEnvoi(null);
                  router.refresh();
                });
              }}
              className="rounded-lg bg-sky-600 px-3 py-1 text-sm font-semibold text-white transition hover:bg-sky-700 disabled:opacity-60"
            >
              Valider
            </button>
            <button
              type="button"
              onClick={() => setDateEnvoi(null)}
              className="rounded-lg border border-slate-200 bg-white px-3 py-1 text-sm font-semibold text-slate-600 hover:bg-slate-50"
            >
              Annuler
            </button>
          </div>
        )}
        {modaleEnvoi && (
          <ModaleEnvoiDevis
            devisId={devis.id}
            siteId={devis.site_id}
            emailParDefaut={emailClient}
            biOrigine={biOrigine}
            devisNumero={devis.numero}
            devisLibelle={devis.libelle ?? ""}
            redacteur={devis.redacteur ?? ""}
            site={site}
            onClose={() => setModaleEnvoi(false)}
          />
        )}
        {revisions.length > 0 && (
          <div className="mt-3 border-t border-slate-100 pt-2">
            <p className="mb-1 text-xs font-bold uppercase tracking-wide text-slate-400">Versions précédentes</p>
            <ul className="space-y-0.5 text-sm">
              {revisions.map((r) => (
                <li key={r.id} className="flex flex-wrap items-baseline gap-x-2">
                  <a
                    href={`/devis/${devis.id}/revisions/${r.id}/pdf`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-semibold text-slate-700 hover:underline"
                  >
                    <FileText className="h-3.5 w-3.5" strokeWidth={2} />
                    {r.numero}
                  </a>
                  <span className="text-xs text-slate-400">
                    remplacée le {r.date}
                    {r.revisePar ? ` par ${r.revisePar}` : ""}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      <div className="mb-5 overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm">
        <p className="border-b border-slate-100 px-4 py-2.5 text-xs font-bold uppercase tracking-wide text-slate-400">
          Informations du devis
        </p>
        <dl className="grid gap-x-6 gap-y-0.5 px-4 py-3 sm:grid-cols-2 xl:grid-cols-3">
          {infosDevis.map(([label, valeur]) => (
            <div key={label} className="flex items-baseline gap-1.5 py-1 text-sm">
              <dt className="shrink-0 text-slate-400">{label} :</dt>
              <dd className={`min-w-0 truncate font-medium ${valeur ? "text-slate-800" : "text-slate-300"}`}>
                {valeur || "—"}
              </dd>
            </div>
          ))}
        </dl>
      </div>

      {erreur && <p className="mb-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{erreur}</p>}

      <div className="grid gap-5 lg:grid-cols-2 xl:grid-cols-3">
      {isAdmin && devis.numero && !devis.annule && !devis.date_commande_client && !realise && !devis.mois_facturation && (
        <SuiviCommercial devis={devis} />
      )}
      <BlocCommandeClient
        devisId={devis.id}
        fichiers={fichiersCommandeClient(devis.commande_client)}
        commandeEnregistree={Boolean(devis.date_commande_client)}
        formulaireOuvert={mode === "commander"}
        message={messageCommande}
        actions={
          realise ? (
            <p className="rounded-xl bg-blue-50 px-4 py-3 text-sm text-blue-800">
              Ce devis est réalisé (le technicien a transmis son bon d&apos;intervention) — il ne peut plus être
              annulé ni remis en attente.
            </p>
          ) : mode === "choix" ? (
            <div className="space-y-2">
              <button
                onClick={() => setMode("commander")}
                disabled={pending}
                className="w-full rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-left text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-60"
              >
                Marquer commandé
              </button>
              <button
                onClick={() =>
                  appliquer({
                    date_commande_client: devis.date_commande_client,
                    reference_client: devis.reference_client,
                    annule: true,
                  })
                }
                disabled={pending}
                className="w-full rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-left text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-60"
              >
                Marquer annulé
              </button>
              <button
                onClick={() =>
                  appliquer({
                    date_commande_client: "",
                    reference_client: devis.reference_client,
                    annule: false,
                  })
                }
                disabled={pending}
                className="w-full rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-left text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-60"
              >
                Remettre en attente
              </button>
              {isAdmin && devis.date_commande_client && !devis.annule && (
                <Link
                  href={`/planning?devis=${devis.id}`}
                  className="flex w-full items-center gap-2 rounded-xl bg-brand-green px-4 py-3 text-left text-sm font-semibold text-white shadow-sm transition hover:bg-brand-green-dark"
                >
                  <CalendarPlus className="h-4 w-4" strokeWidth={2.25} />
                  Planifier
                </Link>
              )}
            </div>
          ) : (
            <div>
              <div className="mb-3">
                <label className="mb-1 block text-xs font-medium text-slate-600">Date de commande client</label>
                <input
                  id="devis-date-commande"
                  type="date"
                  value={dateFrVersIso(dateCommande)}
                  onChange={(e) => setDateCommande(formaterDate(e.target.value))}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-brand-green focus:ring-2 focus:ring-brand-green/20"
                />
              </div>
              <div className="mb-4">
                <label className="mb-1 block text-xs font-medium text-slate-600">Référence de commande client</label>
                <input
                  value={reference}
                  onChange={(e) => setReference(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-brand-green focus:ring-2 focus:ring-brand-green/20"
                />
              </div>
              <ChoixFichiersCommande devisId={devis.id} onChange={setFichiersCommande} onLecture={recevoirLecture} />
              <div className="flex gap-2">
                <button
                  onClick={() => setMode("choix")}
                  disabled={pending}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-600 transition hover:bg-slate-50 disabled:opacity-60"
                >
                  Retour
                </button>
                <button
                  onClick={validerCommande}
                  disabled={pending}
                  className="flex-1 rounded-xl bg-brand-green px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-brand-green-dark disabled:opacity-60"
                >
                  {pending ? "Enregistrement..." : "Valider la commande"}
                </button>
              </div>
            </div>
          )
        }
      />
      {isAdmin && <BlocDevisFournisseurs devisId={devis.id} fichiersInitiaux={fichiersDevisFournisseurs(devis.devis_fournisseurs)} />}

      <div className="rounded-2xl bg-white p-4 shadow-sm">
        {paves.map((pave, i) => (
          <div key={i} className="mb-3">
            <label className="mb-1 block text-xs font-medium text-slate-600">
              Équipement concerné (facultatif){pave.chapitre?.trim() ? ` — Chapitre ${i + 1} : ${pave.chapitre.trim()}` : paves.length > 1 && pave.libelle ? ` — ${pave.libelle.slice(0, 50)}` : ""}
            </label>
            <ListeRecherche
              valeur={equipementIds[i]}
              onChange={(v) => setEquipementIds((ids) => ids.map((id, j) => (j === i ? v : id)))}
              disabled={pending}
              placeholder="Tape pour chercher (facultatif)"
              vide="Aucun équipement trouvé"
              options={equipements
                .filter((e) => e.id === equipementIds[i] || !equipementIds.includes(e.id))
                .map((e) => ({
                  valeur: e.id,
                  label: e.nom,
                  detail: e.localisation || undefined,
                }))}
            />
          </div>
        ))}
        <button
          onClick={enregistrerEquipement}
          disabled={pending || equipementIds.join() === choixEnregistres.join()}
          className="w-full rounded-xl bg-brand-green px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-brand-green-dark disabled:opacity-60"
        >
          Enregistrer l&apos;équipement
        </button>
      </div>

      <div className="rounded-2xl bg-white p-4 shadow-sm">
        <div className="mb-2 flex items-center justify-between">
          <h2 className="text-sm font-bold text-slate-900">Commande fournisseur</h2>
          {commandesFournisseur.length > 0 && (
            <span className="text-sm font-bold text-slate-900">
              {eur(commandesFournisseur.reduce((s, c) => s + c.montantTtc, 0))} TTC
            </span>
          )}
        </div>
        {commandesFournisseur.length > 0 ? (
          <ul className="mb-2 space-y-1.5">
            {commandesFournisseur.map((c) => (
              <li key={c.id}>
                <Link
                  href={`/commandes-fournisseur/${c.id}`}
                  className="flex items-center justify-between gap-2 rounded-lg bg-slate-50 px-3 py-2 text-sm hover:bg-slate-100"
                >
                  <span className="font-semibold text-slate-900">{c.numero}</span>
                  <span className="truncate text-slate-500">{c.fournisseurNom}</span>
                  <span className="shrink-0 font-medium text-slate-700">{eur(c.montantTtc)}</span>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mb-2 text-sm text-slate-400">Aucune commande fournisseur liée à ce devis.</p>
        )}
        <Link
          href={`/commandes-fournisseur/nouveau?devisId=${devis.id}`}
          className="inline-flex items-center gap-1.5 rounded-lg bg-slate-100 px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-200"
        >
          <Plus className="h-3.5 w-3.5" strokeWidth={2.5} />
          Commande fournisseur
        </Link>
      </div>

      {realise && (
        <div className="rounded-2xl bg-white p-4 shadow-sm">
          <h2 className="mb-2 text-sm font-bold text-slate-900">Exécution</h2>
          <dl className="space-y-0.5 text-sm text-slate-600">
            <p>Date d&apos;exécution : {dateExecution || "—"}</p>
            <p>Heures exécutées : {heuresExecutees || "—"}</p>
            <p>Déplacements : {deplacementsExecutes || "—"}</p>
          </dl>
        </div>
      )}

      <div className="rounded-2xl bg-white p-4 shadow-sm">
        <h2 className="mb-2 text-sm font-bold text-slate-900">Mise en facturation</h2>
        {ecart !== null && (
          <div className={`mb-3 rounded-lg px-3 py-2 text-sm ${ecartAConfirmer ? "bg-amber-100 text-amber-900" : "bg-slate-50 text-slate-600"}`}>
            <p className="font-semibold">
              Commande du client : {eur(devis.montant_commande ?? 0)} HT — devis : {eur(devis.montant ?? 0)} HT (écart{" "}
              {ecart > 0 ? "+" : ""}
              {eur(ecart)})
            </p>
            {ecartAConfirmer ? (
              <button
                id="devis-confirmer-ecart"
                onClick={confirmerEcart}
                disabled={confirmationEcart}
                className="mt-2 rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-700 disabled:opacity-60"
              >
                {confirmationEcart ? "..." : "Je confirme l'écart"}
              </button>
            ) : (
              <p className="mt-1 text-xs">Écart confirmé.</p>
            )}
          </div>
        )}
        <label className="mb-1 block text-xs font-medium text-slate-600">Mois de facturation (MM-AAAA)</label>
        <div className="flex gap-2">
          <input
            id="devis-mois-facturation"
            value={moisFacturation}
            onChange={(e) => setMoisFacturation(e.target.value)}
            placeholder="10-2026"
            className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-brand-green focus:ring-2 focus:ring-brand-green/20"
          />
          <button
            onClick={enregistrerFacturation}
            disabled={facturationPending || moisFacturation === devis.mois_facturation}
            className="shrink-0 rounded-xl bg-brand-green px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-brand-green-dark disabled:opacity-60"
          >
            {facturationPending ? "..." : "Enregistrer"}
          </button>
        </div>
        {devis.mois_facturation && devis.facturable_par_bi && (
          <p className="mt-2 text-xs text-slate-500">Passé Facturable depuis le BI {devis.facturable_par_bi}.</p>
        )}
        {erreurFacturation && <p className="mt-2 text-xs text-red-600">{erreurFacturation}</p>}
        {isAdmin && <BlocFacturationPartielle devis={devis} />}
      </div>

      <div className="rounded-2xl bg-white p-4 shadow-sm">
        <h2 className="mb-2 text-sm font-bold text-slate-900">Bon d&apos;intervention</h2>
        {bonsIntervention.length > 0 ? (
          <ul className="space-y-1.5">
            {bonsIntervention.map((b) => (
              <li key={b.id}>
                <Link
                  href={`/bi/${b.id}`}
                  className="flex items-center justify-between gap-2 rounded-lg bg-slate-50 px-3 py-2 text-sm hover:bg-slate-100"
                >
                  <span className="font-semibold text-slate-900">{b.numero || "BI (brouillon)"}</span>
                  <StatutBadge statut={b.statut} />
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-slate-400">Aucun bon d&apos;intervention lié à ce devis.</p>
        )}
        {isAdmin && <BlocBiPapier devisId={devis.id} fichiersInitiaux={fichiersDevisFournisseurs(devis.bi_papier)} />}
      </div>
      </div>
    </div>
  );
}
