"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Send, X } from "lucide-react";
import { ChoixDestinataires, useDestinataires } from "@/components/choix-destinataires";
import type { ContactCourriel } from "@/lib/repertoire/contacts-courriel";
import type { CiblePrevisionnel } from "@/lib/planning/previsionnel-cible";
import { formuleBonjour } from "@/lib/formule-politesse";
import { envoyerPrevisionnel } from "./actions";
import { FILTRE_VIDE, libelleFiltre, type FiltrePrevisionnel } from "@/lib/planning/previsionnel-filtre";

function Modale({
  cible,
  annee,
  contacts,
  emailParDefaut,
  messageDefaut,
  filtre,
  resume,
  onClose,
}: {
  cible: CiblePrevisionnel;
  annee: number;
  contacts: ContactCourriel[];
  emailParDefaut: string;
  messageDefaut: string;
  filtre: FiltrePrevisionnel;
  resume: string;
  onClose: () => void;
}) {
  const router = useRouter();
  const destinataires = useDestinataires(null, [emailParDefaut], contacts);
  const [messageSaisi, setMessageSaisi] = useState<string | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [envoye, setEnvoye] = useState(false);
  const [pending, start] = useTransition();
  const premier = destinataires.coches[0]?.toLowerCase() ?? "";
  const nom = contacts.find((c) => c.email.toLowerCase() === premier)?.nom ?? "";
  const messageAuto = messageDefaut.replace(/^Bonjour[^\n]*,/, formuleBonjour(nom));
  const message = messageSaisi ?? messageAuto;

  function envoyer() {
    setErreur(null);
    if (destinataires.destinataires().length === 0) return setErreur("Coche au moins un destinataire.");
    if (!message.trim()) {
      setErreur("Le texte du mail est vide.");
      document.getElementById("previsionnel-message")?.focus();
      return;
    }
    start(async () => {
      const r = await envoyerPrevisionnel(cible, annee, destinataires.destinataires(), message.trim(), filtre);
      if (!r.ok) return setErreur(r.erreur);
      setEnvoye(true);
      router.refresh();
    });
  }

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-slate-900/40 p-4" onClick={onClose}>
      <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl bg-white p-5 shadow-xl" onClick={(e) => e.stopPropagation()}>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-base font-bold text-slate-900">Envoyer le prévisionnel {annee} au client</h2>
          <button onClick={onClose} className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100">
            <X className="h-4.5 w-4.5" strokeWidth={2} />
          </button>
        </div>
        {(libelleFiltre(filtre) || filtre.site) && (
          <p className="mb-3 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900">
            Envoi filtré : <strong>{[libelleFiltre(filtre), resume].filter(Boolean).join(" — ")}</strong>. Le PDF ne contiendra que ces visites.
          </p>
        )}
        {envoye ? (
          <div>
            <p className="rounded-xl bg-green-50 p-3 text-sm text-green-800">
              Prévisionnel envoyé. Le PDF est rangé dans « Courrier / Échanges → Envois » du site.
            </p>
            <div className="mt-4 flex justify-end">
              <button onClick={onClose} className="rounded-xl bg-brand-green px-5 py-2 text-sm font-semibold text-white">
                Fermer
              </button>
            </div>
          </div>
        ) : (
          <>
            <p className="mb-3 text-xs text-slate-500">Le PDF du planning prévisionnel sera joint au mail.</p>
            <ChoixDestinataires etat={destinataires} />
            <div className="mt-4">
              <div className="mb-1 flex items-center justify-between">
                <label htmlFor="previsionnel-message" className="text-sm font-semibold text-slate-800">
                  Texte du mail
                </label>
                {messageSaisi !== null && (
                  <button type="button" onClick={() => setMessageSaisi(null)} className="text-xs font-semibold text-brand-green hover:underline">
                    Revenir au texte proposé
                  </button>
                )}
              </div>
              <textarea
                id="previsionnel-message"
                value={message}
                onChange={(e) => setMessageSaisi(e.target.value)}
                rows={11}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-800 focus:border-brand-green focus:outline-none"
              />
            </div>
            {erreur && <p className="mt-2 text-sm text-red-600">{erreur}</p>}
            <div className="mt-4 flex justify-end gap-2">
              <button onClick={onClose} disabled={pending} className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50">
                Annuler
              </button>
              <button
                onClick={envoyer}
                disabled={pending}
                className="inline-flex items-center gap-1.5 rounded-xl bg-brand-green px-5 py-2 text-sm font-semibold text-white shadow-sm hover:bg-brand-green-dark disabled:opacity-60"
              >
                <Send className="h-4 w-4" strokeWidth={2} />
                {pending ? "Envoi..." : "Envoyer"}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

export function BoutonEnvoiPrevisionnel(props: {
  cible: CiblePrevisionnel;
  annee: number;
  contacts: ContactCourriel[];
  emailParDefaut: string;
  messageDefaut: string;
  filtre?: FiltrePrevisionnel;
  resume?: string;
}) {
  const [ouvert, setOuvert] = useState(false);
  return (
    <>
      <button
        onClick={() => setOuvert(true)}
        className="inline-flex items-center gap-1.5 rounded-xl bg-brand-green px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-brand-green-dark"
      >
        <Send className="h-4 w-4" strokeWidth={2} />
        Envoyer au client
      </button>
      {ouvert && <Modale {...props} filtre={props.filtre ?? FILTRE_VIDE} resume={props.resume ?? ""} onClose={() => setOuvert(false)} />}
    </>
  );
}
