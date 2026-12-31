"use client";

import { DESTINATION_CONSOMMABLES, enStockFournisseur, libelleDateLivraison } from "@/lib/commandes-fournisseur/constants";
import { useChampManquant } from "@/components/champ-manquant";
import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, FileText, Send, X } from "lucide-react";
import { ChoixDestinataires, useDestinataires } from "@/components/choix-destinataires";
import type { ContactCourriel } from "@/lib/repertoire/contacts-courriel";
import { BoutonSupprimer } from "@/components/bouton-supprimer";
import type { Tables } from "@/lib/types";
import type { Interlocuteur } from "@/lib/validation/fournisseur";
import { calculerTotaux, montantLigne, eur, libelleLigneTva, type LigneCommande } from "@/lib/commandes-fournisseur/format";
import { telInternational, indicatifTel, formaterDate } from "@/lib/format";
import { modifierSuiviCommande, supprimerCommandeFournisseur, envoyerCommandeParEmail } from "../actions";
import { AccuseReception } from "./accuse-reception";
import type { FichierAr } from "../ar-actions";

type Commande = Tables<"commandes_fournisseur">;
type Devis = Tables<"devis"> | null;
type Fournisseur = Tables<"fournisseurs"> | null;

const CHAMP = "w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-brand-green focus:ring-2 focus:ring-brand-green/20";
const ETIQUETTE = "mb-1 block text-xs font-medium text-slate-600";

export function CommandeDetail({
  commande,
  devis,
  site,
  fournisseur,
}: {
  commande: Commande;
  devis: Devis;
  site: { nom: string; site: string } | null;
  fournisseur: Fournisseur;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [erreur, setErreur] = useState<string | null>(null);

  const interlocuteur = commande.interlocuteur as unknown as Interlocuteur;
  const lignes = (commande.lignes as unknown as LigneCommande[]) ?? [];
  const totaux = calculerTotaux(lignes, commande.taux_tva);
  const metropole = fournisseur?.localisation === "Métropole";

  const [dateLivraisonPrevue, setDateLivraisonPrevue] = useState(commande.date_livraison_prevue);
  const [livre, setLivre] = useState(commande.livre);
  const [arFournisseur, setArFournisseur] = useState(commande.ar_fournisseur);
  const [relance, setRelance] = useState(commande.relance);
  const [observations, setObservations] = useState(commande.observations);

  function enregistrerSuivi() {
    setErreur(null);
    startTransition(async () => {
      const res = await modifierSuiviCommande(commande.id, {
        date_livraison_prevue: dateLivraisonPrevue,
        livre,
        ar_fournisseur: arFournisseur,
        relance,
        observations,
      });
      if (!res.ok) {
        setErreur(res.erreur);
        return;
      }
      router.refresh();
    });
  }

  const { fenetre } = useChampManquant();

  const [modaleEnvoi, setModaleEnvoi] = useState(false);
  const contactsFournisseur: ContactCourriel[] = [];
  for (const [i, it] of ((fournisseur?.interlocuteurs as unknown as Interlocuteur[] | null) ?? []).entries()) {
    const email = (it.email ?? "").trim();
    if (!email || contactsFournisseur.some((c) => c.email.toLowerCase() === email.toLowerCase())) continue;
    contactsFournisseur.push({ role: `Interlocuteur ${i + 1}`, nom: it.nom ?? "", email });
  }

  return (
    <div>
      <Link
        href="/commandes-fournisseur"
        className="mb-4 inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-semibold transition text-white shadow-sm bg-sky-600 hover:bg-sky-700"
      >
        <ArrowLeft className="h-4 w-4" strokeWidth={2.5} />
        Retour
      </Link>
      <h1 className="mb-1 text-2xl font-bold tracking-tight text-slate-900">{commande.numero}</h1>
      <p className="mb-4 text-base font-bold text-blue-700">
        {fournisseur?.nom} —{" "}
        {commande.type_commande === "consommables"
          ? `Consommables d'entretien — ${DESTINATION_CONSOMMABLES}`
          : [devis?.numero, site?.nom, site?.site].filter(Boolean).join(" — ")}
      </p>

      <div className="mb-5 flex flex-wrap items-center gap-2">
        <a
          href={`/commandes-fournisseur/${commande.id}/pdf`}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-sm font-semibold transition text-white shadow-sm bg-violet-600 hover:bg-violet-700"
        >
          <FileText className="h-4 w-4" strokeWidth={2} />
          Voir le PDF
        </a>
        <button
          onClick={() => setModaleEnvoi(true)}
          className="inline-flex items-center gap-1.5 rounded-xl bg-brand-green px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-brand-green-dark disabled:opacity-60"
        >
          <Send className="h-4 w-4" strokeWidth={2} />
          {commande.envoyee_le ? "Renvoyer au fournisseur" : "Envoyer au fournisseur"}
        </button>
        <BoutonSupprimer
          action={supprimerCommandeFournisseur.bind(null, commande.id)}
          confirmation={`Supprimer définitivement la commande "${commande.numero}" ? Cette action est irréversible.`}
          redirectTo="/commandes-fournisseur"
        />
      </div>

      {fenetre}
      {modaleEnvoi && (
        <ModaleEnvoiCommande
          commandeId={commande.id}
          contacts={contactsFournisseur}
          emailParDefaut={interlocuteur?.email ?? ""}
          onClose={() => setModaleEnvoi(false)}
        />
      )}
      {commande.envoyee_le && (
        <p className="mb-4 rounded-lg bg-green-50 px-3 py-2 text-sm text-brand-green-dark">
          Envoyée au fournisseur le {commande.envoyee_le}
        </p>
      )}
      {erreur && <p className="mb-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{erreur}</p>}

      <div className="mb-4 grid items-start gap-4 lg:grid-cols-2">
      <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm">
        <p className="border-b border-slate-100 px-4 py-2.5 text-xs font-bold uppercase tracking-wide text-slate-400">
          Fournisseur
        </p>
        <div className="space-y-0.5 px-4 py-3 text-sm">
          <p className="font-semibold text-slate-900">{interlocuteur?.nom || "—"}</p>
          <p className="text-slate-600">
            {telInternational(interlocuteur?.portable || interlocuteur?.tel || "", indicatifTel(fournisseur?.localisation ?? ""))}
          </p>
          <p className="text-slate-600">{interlocuteur?.email}</p>
          {commande.devis_fournisseur_numero && (
            <p className="pt-1 text-slate-500">
              Devis fournisseur {commande.devis_fournisseur_numero}
              {commande.devis_fournisseur_date ? ` du ${formaterDate(commande.devis_fournisseur_date)}` : ""}
            </p>
          )}
          {commande.validite_offre && <p className="text-slate-500">Validité de l&apos;offre : {commande.validite_offre}</p>}
          {commande.conditions_paiement && <p className="text-slate-500">Conditions de paiement : {commande.conditions_paiement}</p>}
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm">
        <h2 className="mb-3 text-sm font-bold text-slate-900">Suivi</h2>
        <AccuseReception
          commandeId={commande.id}
          fichiers={Array.isArray(commande.ar_fichiers) ? (commande.ar_fichiers as unknown as FichierAr[]) : []}
          onApplique={(ar, date) => {
            if (ar) setArFournisseur(ar);
            if (date) setDateLivraisonPrevue(date);
          }}
        />
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className={ETIQUETTE}>{libelleDateLivraison(commande.adresse_livraison)}</label>
            <input
              type="date"
              value={dateLivraisonPrevue}
              onChange={(e) => setDateLivraisonPrevue(e.target.value)}
              className={CHAMP}
            />
            {enStockFournisseur(commande.adresse_livraison) && !dateLivraisonPrevue && (
              <p className="mt-1 text-xs text-sky-700">Stock fournisseur — sur appel. Mets la date le jour où tu appelles le matériel.</p>
            )}
          </div>
          <div className="flex items-end pb-2.5">
            <label className="flex items-center gap-2 text-sm font-medium text-slate-700">
              <input type="checkbox" checked={livre} onChange={(e) => setLivre(e.target.checked)} className="h-4 w-4 accent-brand-green" />
              Livré
            </label>
          </div>
          <div>
            <label className={ETIQUETTE}>AR fournisseur</label>
            <input value={arFournisseur} onChange={(e) => setArFournisseur(e.target.value)} className={CHAMP} />
          </div>
          <div>
            <label className={ETIQUETTE}>Relance</label>
            <input value={relance} onChange={(e) => setRelance(e.target.value)} className={CHAMP} />
          </div>
          <div className="sm:col-span-2">
            <label className={ETIQUETTE}>Observations</label>
            <textarea
              value={observations}
              onChange={(e) => setObservations(e.target.value)}
              rows={3}
              className={CHAMP}
            />
          </div>
        </div>
        {metropole && (
          <p className="mt-2 text-xs text-slate-400">
            Port : {commande.port || "—"} · Incoterm : {commande.incoterm || "—"}
          </p>
        )}
        <div className="mt-4 flex justify-end">
          <button
            onClick={enregistrerSuivi}
            disabled={pending}
            className="rounded-xl bg-brand-green px-5 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-brand-green-dark disabled:opacity-60"
          >
            {pending ? "Enregistrement..." : "Enregistrer le suivi"}
          </button>
        </div>
      </div>
      </div>

      <div className="mb-4 overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm">
        <p className="border-b border-slate-100 px-4 py-2.5 text-xs font-bold uppercase tracking-wide text-slate-400">
          Articles
        </p>
        <div className="hidden md:block">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-100 text-left text-xs font-semibold text-slate-500">
                <th className="w-[14%] px-4 py-2">Code</th>
                <th className="px-4 py-2">Désignation</th>
                <th className="w-[7%] px-4 py-2 text-right">Qté</th>
                <th className="w-[11%] px-4 py-2 text-right">Prix unitaire</th>
                <th className="w-[8%] px-4 py-2 text-right">Remise</th>
                <th className="w-[11%] px-4 py-2 text-right">Montant</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-50">
              {lignes.map((l, i) => (
                <tr key={i} className="align-top">
                  <td className="px-4 py-2 text-slate-500">{l.code}</td>
                  <td className="px-4 py-2 text-slate-800">{l.designation}</td>
                  <td className="px-4 py-2 text-right text-slate-600">{l.quantite}</td>
                  <td className="px-4 py-2 text-right text-slate-600">{l.prix_unitaire ? `${l.prix_unitaire} €` : ""}</td>
                  <td className="px-4 py-2 text-right text-slate-500">{l.remise ? `${l.remise} %` : ""}</td>
                  <td className="px-4 py-2 text-right font-medium text-slate-700">
                    {montantLigne(l) !== null ? eur(montantLigne(l)!) : ""}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="divide-y divide-slate-50 md:hidden">
          {lignes.map((l, i) => (
            <div key={i} className="px-4 py-2 text-sm">
              <p className="text-slate-800">{l.code ? <span className="text-slate-400">{l.code} · </span> : null}{l.designation}</p>
              <p className="mt-0.5 flex justify-end gap-3 text-slate-500">
                <span>×{l.quantite}</span>
                {l.prix_unitaire && <span>{l.prix_unitaire} €</span>}
                {l.remise && <span>-{l.remise}%</span>}
                <span className="font-medium text-slate-700">{montantLigne(l) !== null ? eur(montantLigne(l)!) : ""}</span>
              </p>
            </div>
          ))}
        </div>
        <div className="flex justify-end border-t border-slate-100 px-4 py-3 text-sm">
          <div className="w-full space-y-0.5 md:w-80">
            <div className="flex justify-between text-slate-500">
              <span>Total HT</span>
              <span>{eur(totaux.ht)}</span>
            </div>
            {commande.tva_non_applicable ? (
              <div className="flex justify-between text-slate-500">
                <span>TVA non applicable</span>
                <span>—</span>
              </div>
            ) : (
              totaux.ventilation.map((v) => (
                <div key={v.taux} className="flex justify-between text-slate-500">
                  <span>{libelleLigneTva(v, totaux.ventilation.length > 1)}</span>
                  <span>{eur(v.tva)}</span>
                </div>
              ))
            )}
            <div className="flex justify-between font-bold text-slate-900">
              <span>{commande.tva_non_applicable ? "Total net HT" : "Total TTC"}</span>
              <span>{eur(totaux.ttc)}</span>
            </div>
          </div>
        </div>
        <div className="border-t border-slate-100 px-4 py-3 text-sm">
          <p className="mb-0.5 text-xs font-bold uppercase tracking-wide text-slate-400">Adresse de livraison</p>
          <p className="text-slate-700">{commande.adresse_livraison || "—"}</p>
        </div>
      </div>
    </div>
  );
}

function ModaleEnvoiCommande({
  commandeId,
  contacts,
  emailParDefaut,
  onClose,
}: {
  commandeId: string;
  contacts: ContactCourriel[];
  emailParDefaut: string;
  onClose: () => void;
}) {
  const router = useRouter();
  const [envoi, startEnvoi] = useTransition();
  const [erreur, setErreur] = useState<string | null>(null);
  const destinataires = useDestinataires(null, [emailParDefaut], contacts);

  function envoyer() {
    setErreur(null);
    startEnvoi(async () => {
      const res = await envoyerCommandeParEmail(commandeId, destinataires.destinataires());
      if (!res.ok) {
        setErreur(res.erreur);
        return;
      }
      onClose();
      router.refresh();
    });
  }

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-slate-900/40 p-4" onClick={onClose}>
      <div className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-2xl bg-white p-5 shadow-xl" onClick={(e) => e.stopPropagation()}>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-base font-bold text-slate-900">Envoyer la commande au fournisseur</h2>
          <button onClick={onClose} className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100">
            <X className="h-4.5 w-4.5" strokeWidth={2} />
          </button>
        </div>
        <p className="mb-3 text-xs text-slate-500">
          Le PDF du bon de commande sera joint à l&apos;email. L&apos;interlocuteur de la commande est le destinataire, les autres personnes
          cochées sont en copie.
        </p>
        <ChoixDestinataires etat={destinataires} />
        {erreur && <p className="mt-2 text-sm text-red-600">{erreur}</p>}
        <div className="mt-4 flex justify-end gap-2">
          <button
            onClick={onClose}
            disabled={envoi}
            className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-600 transition hover:bg-slate-50"
          >
            Annuler
          </button>
          <button
            onClick={envoyer}
            disabled={envoi}
            className="inline-flex items-center gap-1.5 rounded-xl bg-brand-green px-5 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-brand-green-dark disabled:opacity-60"
          >
            <Send className="h-4 w-4" strokeWidth={2} />
            {envoi ? "Envoi..." : "Envoyer"}
          </button>
        </div>
      </div>
    </div>
  );
}
