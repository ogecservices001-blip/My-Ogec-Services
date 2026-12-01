"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { KeyRound } from "lucide-react";
import { useChampManquant } from "@/components/champ-manquant";
import { changerAcces, creerAcces, renvoyerLien, type EtatAcces } from "./acces-actions";

const date = (iso: string) =>
  new Date(iso).toLocaleDateString("fr-FR", { timeZone: "Indian/Reunion", day: "2-digit", month: "2-digit", year: "numeric" });

export function BlocAcces({ profilId, nom, etat }: { profilId: string; nom: string; etat: EtatAcces }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState<string | null>(null);
  const { signaler, fenetre } = useChampManquant();

  function lancer(action: () => ReturnType<typeof creerAcces>, confirmation?: string) {
    if (confirmation && !window.confirm(confirmation)) return;
    setMessage(null);
    startTransition(async () => {
      const r = await action();
      if (r.ok) {
        setMessage(r.message);
        router.refresh();
      } else {
        signaler(r.erreur, r.champ ?? null);
      }
    });
  }

  const bouton = "rounded-xl px-4 py-2 text-sm font-semibold shadow-sm transition disabled:opacity-60";

  return (
    <section className="mt-8 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm">
      {fenetre}
      <h2 className="mb-2 flex items-center gap-2 text-sm font-bold uppercase tracking-wide text-slate-500">
        <KeyRound className="h-4 w-4 text-brand-green" /> Accès à l&apos;appli
      </h2>

      {!etat.compte ? (
        <>
          <p className="mb-3 text-sm text-slate-600">
            Aucun accès : {nom} ne peut pas se connecter.
            {etat.emailPropose ? ` Identifiant prévu : ${etat.emailPropose}.` : " Renseigne d'abord son email ci-dessus."}
          </p>
          <button
            disabled={pending}
            onClick={() => lancer(() => creerAcces(profilId))}
            className={`${bouton} bg-brand-green text-white hover:bg-brand-green-dark`}
          >
            {pending ? "Création..." : "Créer son accès"}
          </button>
        </>
      ) : (
        <>
          <p className="mb-1 text-sm text-slate-600">
            Identifiant : <strong>{etat.email}</strong>
          </p>
          <p className="mb-3 text-sm">
            {etat.coupe ? (
              <span className="font-semibold text-red-700">Accès coupé : ne peut plus se connecter.</span>
            ) : (
              <span className="text-slate-600">
                Accès actif
                {etat.derniereConnexion ? ` · dernière connexion le ${date(etat.derniereConnexion)}` : " · ne s'est encore jamais connecté"}
              </span>
            )}
          </p>
          <div className="flex flex-wrap gap-2">
            {!etat.coupe && (
              <button
                disabled={pending}
                onClick={() => lancer(() => renvoyerLien(profilId))}
                className={`${bouton} border border-slate-200 bg-white text-slate-700 hover:bg-slate-50`}
              >
                Envoyer un lien de nouveau mot de passe
              </button>
            )}
            {etat.coupe ? (
              <button
                disabled={pending}
                onClick={() => lancer(() => changerAcces(profilId, false))}
                className={`${bouton} bg-brand-green text-white hover:bg-brand-green-dark`}
              >
                Rétablir son accès
              </button>
            ) : (
              <button
                disabled={pending}
                onClick={() =>
                  lancer(() => changerAcces(profilId, true), `Couper l'accès de ${nom} ? Il ne pourra plus se connecter (réactivable).`)
                }
                className={`${bouton} bg-red-700 text-white hover:bg-red-800`}
              >
                Couper son accès
              </button>
            )}
          </div>
        </>
      )}

      {message && <p className="mt-3 rounded-lg bg-[#eef6ec] px-3 py-2 text-sm text-[#2f5f27]">{message}</p>}
    </section>
  );
}
