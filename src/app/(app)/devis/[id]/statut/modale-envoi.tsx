"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Paperclip, Send, X } from "lucide-react";
import { formaterDate } from "@/lib/format";
import { ChoixDestinataires, useDestinataires } from "@/components/choix-destinataires";
import { envoyerDevisParEmail } from "../../actions";
import { messageEnvoiDevis, type BiPourMessage } from "@/lib/devis/message-envoi";

/// Envoi du devis au client : contacts du site à cocher (responsable
/// contrat coché d'office), PDF en pièce jointe.
const TAILLE_MAX = 14 * 1024 * 1024;

function mo(octets: number): string {
  return octets < 1024 * 1024 ? `${Math.max(1, Math.round(octets / 1024))} Ko` : `${(octets / 1024 / 1024).toFixed(1).replace(".", ",")} Mo`;
}

export function ModaleEnvoiDevis({
  devisId,
  siteId,
  emailParDefaut,
  biOrigine,
  devisNumero,
  devisLibelle,
  redacteur,
  site,
  onClose,
}: {
  devisId: string;
  siteId: string | null;
  emailParDefaut: string;
  biOrigine: BiPourMessage | null;
  devisNumero: string;
  devisLibelle: string;
  redacteur: string;
  site: { nom: string; site: string } | null;
  onClose: () => void;
}) {
  const router = useRouter();
  const [envoi, startEnvoi] = useTransition();
  const [erreur, setErreur] = useState<string | null>(null);
  const destinataires = useDestinataires(siteId, [emailParDefaut], undefined, true);
  const [rappel, setRappel] = useState<boolean | null>(null);
  const [joindreBi, setJoindreBi] = useState(Boolean(biOrigine));
  const [fichiers, setFichiers] = useState<File[]>([]);
  const champFichiers = useRef<HTMLInputElement>(null);
  const tailleTotale = fichiers.reduce((t, f) => t + f.size, 0);
  const premier = destinataires.coches[0]?.toLowerCase() ?? "";
  const nomDestinataire = destinataires.contacts?.find((c) => c.email.toLowerCase() === premier)?.nom ?? "";
  const messageAuto = messageEnvoiDevis({
    nom: nomDestinataire,
    numero: devisNumero,
    libelle: devisLibelle,
    site,
    redacteur,
    bi: biOrigine,
    biJoint: Boolean(biOrigine) && joindreBi,
  });
  const [messageSaisi, setMessageSaisi] = useState<string | null>(null);
  const message = messageSaisi ?? messageAuto;

  function ajouterFichiers(liste: FileList | null) {
    if (!liste) return;
    const nouveaux = Array.from(liste);
    setFichiers((prev) => [...prev, ...nouveaux.filter((f) => !prev.some((p) => p.name === f.name && p.size === f.size))]);
    if (champFichiers.current) champFichiers.current.value = "";
  }

  function retirerFichier(index: number) {
    setFichiers((prev) => prev.filter((_, i) => i !== index));
  }

  function envoyer() {
    setErreur(null);
    if (rappel === null) {
      setErreur("Choisis s'il faut un rappel de relance dans 1 mois (Oui ou Non).");
      return;
    }
    if (!message.trim()) {
      setErreur("Le texte du mail est vide.");
      document.getElementById("devis-message-envoi")?.focus();
      return;
    }
    if (tailleTotale > TAILLE_MAX) {
      setErreur(`Pièces jointes trop lourdes (${mo(tailleTotale)}) : 14 Mo maximum en tout. Retire un fichier.`);
      return;
    }
    const pieces = new FormData();
    for (const f of fichiers) pieces.append("fichiers", f);
    startEnvoi(async () => {
      const res = await envoyerDevisParEmail(devisId, destinataires.destinataires(), rappel, joindreBi, pieces, message.trim());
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
      <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl bg-white p-5 shadow-xl" onClick={(e) => e.stopPropagation()}>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-base font-bold text-slate-900">Envoyer le devis au client</h2>
          <button onClick={onClose} className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100">
            <X className="h-4.5 w-4.5" strokeWidth={2} />
          </button>
        </div>
        <p className="mb-3 text-xs text-slate-500">Le PDF du devis sera joint à l&apos;email, avec les pièces choisies ci-dessous.</p>
        <ChoixDestinataires etat={destinataires} />
        <div className="mt-4">
          <div className="mb-1 flex items-center justify-between">
            <label htmlFor="devis-message-envoi" className="text-sm font-semibold text-slate-800">Texte du mail</label>
            {messageSaisi !== null && (
              <button
                type="button"
                onClick={() => setMessageSaisi(null)}
                className="text-xs font-semibold text-brand-green hover:underline"
              >
                Revenir au texte proposé
              </button>
            )}
          </div>
          <textarea
            id="devis-message-envoi"
            value={message}
            onChange={(e) => setMessageSaisi(e.target.value)}
            rows={12}
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-800 focus:border-brand-green focus:outline-none"
          />
        </div>
        <div className="mt-4 rounded-xl border border-slate-200 p-3">
          <p className="text-sm font-semibold text-slate-800">Pièces jointes en plus du devis</p>
          {biOrigine && (
            <label className="mt-2 flex items-center gap-2 text-sm text-slate-700">
              <input type="checkbox" checked={joindreBi} onChange={(e) => setJoindreBi(e.target.checked)} className="h-4 w-4 accent-brand-green" />
              Joindre le BI {biOrigine.numero}
              {biOrigine.date ? ` (dépannage du ${formaterDate(biOrigine.date)})` : ""}, avec ses photos
            </label>
          )}
          {fichiers.length > 0 && (
            <ul className="mt-2 space-y-1">
              {fichiers.map((f, i) => (
                <li key={`${f.name}-${i}`} className="flex items-center gap-2 rounded-lg bg-slate-50 px-2 py-1 text-sm text-slate-700">
                  <Paperclip className="h-3.5 w-3.5 shrink-0 text-slate-400" strokeWidth={2} />
                  <span className="min-w-0 flex-1 truncate">{f.name}</span>
                  <span className="shrink-0 text-xs text-slate-400">{mo(f.size)}</span>
                  <button
                    type="button"
                    onClick={() => retirerFichier(i)}
                    aria-label={`Retirer ${f.name}`}
                    className="flex h-6 w-6 shrink-0 items-center justify-center rounded text-slate-400 hover:bg-slate-200 hover:text-red-600"
                  >
                    <X className="h-3.5 w-3.5" strokeWidth={2} />
                  </button>
                </li>
              ))}
            </ul>
          )}
          <input ref={champFichiers} type="file" multiple className="hidden" onChange={(e) => ajouterFichiers(e.target.files)} />
          <button
            type="button"
            onClick={() => champFichiers.current?.click()}
            className="mt-2 inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-sm font-semibold text-slate-600 hover:bg-slate-50"
          >
            <Paperclip className="h-4 w-4" strokeWidth={2} />
            Ajouter un fichier
          </button>
          {tailleTotale > TAILLE_MAX && <p className="mt-1 text-xs font-semibold text-red-600">Total {mo(tailleTotale)} : 14 Mo maximum.</p>}
        </div>
        <div className="mt-4 rounded-xl border border-slate-200 p-3">
          <p className="text-sm font-semibold text-slate-800">Me rappeler de relancer le client dans 1 mois ?</p>
          <div className="mt-2 flex gap-2">
            {[
              { valeur: true, label: "Oui" },
              { valeur: false, label: "Non" },
            ].map((o) => (
              <button
                key={o.label}
                type="button"
                onClick={() => setRappel(o.valeur)}
                className={`flex-1 rounded-lg px-3 py-2 text-sm font-semibold transition ${
                  rappel === o.valeur ? "bg-brand-green text-white" : "border border-slate-200 text-slate-600 hover:bg-slate-50"
                }`}
              >
                {o.label}
              </button>
            ))}
          </div>
        </div>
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
