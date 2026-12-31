"use client";

import { useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CalendarClock, ListChecks } from "lucide-react";
import { deplacerCreneau } from "./planning/actions";

export type TacheAccueil = {
  id: string;
  date: string;
  titre: string;
  techniciens: { id: string; name: string }[];
  faiteLe: string | null;
  faitePar: string;
  commentaire: string;
  lien: string;
};

const MAX_TACHES = 8;
const dateFr = (iso: string) => iso.split("-").reverse().join("/");

function LigneTache({ tache, jour }: { tache: TacheAccueil; jour: string }) {
  const router = useRouter();
  const calendrier = useRef<HTMLInputElement>(null);
  const [pending, startTransition] = useTransition();
  const [alertes, setAlertes] = useState<{ date: string; messages: string[] } | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const faite = Boolean(tache.faiteLe);
  const enRetard = !faite && tache.date < jour;
  const technicien = tache.techniciens[0]?.id ?? "";

  function ouvrirCalendrier() {
    const input = calendrier.current as (HTMLInputElement & { showPicker?: () => void }) | null;
    if (!input) return;
    if (input.showPicker) input.showPicker();
    else input.focus();
  }

  function reporter(date: string, confirme: boolean) {
    setErreur(null);
    startTransition(async () => {
      const res = await deplacerCreneau(tache.id, technicien, date, technicien, confirme);
      if (res.ok) {
        setAlertes(null);
        router.refresh();
        return;
      }
      if ("avertissements" in res) return setAlertes({ date, messages: res.avertissements });
      setErreur(res.erreur);
    });
  }

  return (
    <div className="py-2">
      <div className="flex items-start gap-2">
        <Link href={tache.lien} className="min-w-0 flex-1 hover:bg-slate-50">
          <p className="truncate text-sm font-semibold text-slate-800">{tache.titre}</p>
          <p className={`truncate text-xs ${enRetard ? "font-semibold text-red-600" : "text-slate-500"}`}>
            Prévu le {dateFr(tache.date)}
            {tache.techniciens.length > 0 ? ` · ${tache.techniciens.map((t) => t.name).join(", ")}` : ""}
            {enRetard ? " · en retard" : ""}
          </p>
          {faite && tache.commentaire && <p className="truncate text-xs italic text-slate-500">« {tache.commentaire} »</p>}
        </Link>
        {faite ? (
          <span className="shrink-0 rounded-md bg-cyan-600 px-2 py-1 text-[11px] font-semibold text-white" title={tache.faitePar ? `par ${tache.faitePar}` : undefined}>
            Fait
          </span>
        ) : (
          <div className="relative flex shrink-0 items-center gap-1.5">
            <span className={`rounded-md px-2 py-1 text-[11px] font-semibold text-white ${enRetard ? "bg-red-600" : "bg-slate-500"}`}>
              {enRetard ? "En retard" : "À faire"}
            </span>
            <button
              type="button"
              disabled={pending}
              onClick={ouvrirCalendrier}
              className="flex items-center gap-1 rounded-md bg-orange-500 px-2 py-1 text-[11px] font-semibold text-white hover:bg-orange-600 disabled:opacity-60"
            >
              <CalendarClock className="h-3 w-3" strokeWidth={2.5} />
              Reporter
            </button>
            <input
              ref={calendrier}
              type="date"
              min={jour}
              tabIndex={-1}
              aria-hidden
              className="pointer-events-none absolute bottom-0 right-0 h-0 w-0 opacity-0"
              onChange={(e) => e.target.value && reporter(e.target.value, false)}
            />
          </div>
        )}
      </div>
      {alertes && (
        <div className="mt-1.5 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">
          {alertes.messages.map((m) => (
            <p key={m}>{m}</p>
          ))}
          <div className="mt-1.5 flex gap-2">
            <button
              type="button"
              disabled={pending}
              onClick={() => reporter(alertes.date, true)}
              className="rounded-md bg-orange-500 px-2 py-1 font-semibold text-white hover:bg-orange-600 disabled:opacity-60"
            >
              Reporter au {dateFr(alertes.date)} quand même
            </button>
            <button type="button" onClick={() => setAlertes(null)} className="rounded-md bg-slate-500 px-2 py-1 font-semibold text-white hover:bg-slate-600">
              Annuler
            </button>
          </div>
        </div>
      )}
      {erreur && <p className="mt-1 rounded-lg bg-red-50 px-3 py-1.5 text-xs text-red-700">{erreur}</p>}
    </div>
  );
}

export function TuileTaches({ taches, jour }: { taches: TacheAccueil[]; jour: string }) {
  const enRetard = taches.filter((t) => !t.faiteLe && t.date < jour).length;
  const enCours = taches.filter((t) => !t.faiteLe && t.date >= jour).length;
  return (
    <section className={`flex flex-col rounded-2xl border bg-white p-4 shadow-sm ${taches.length ? "border-slate-200/80" : "border-slate-100 opacity-75"}`}>
      <div className="mb-2 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <Link href="/planning" className="flex items-center gap-2 text-sm font-bold text-slate-900 hover:underline">
            <ListChecks className="h-4 w-4 shrink-0 text-cyan-600" strokeWidth={2.25} />
            Suivi des tâches
          </Link>
          <p className="mt-0.5 text-xs text-slate-500">À faire sous 7 jours, faites ces 7 derniers jours</p>
        </div>
        <div className="flex shrink-0 gap-1.5">
          <Link href="/planning" className="flex flex-col items-center" title="Tâches en cours">
            <span className={`flex h-9 min-w-9 items-center justify-center rounded-xl px-2 text-lg font-bold ${enCours ? "bg-cyan-600 text-white" : "bg-slate-100 text-slate-400"}`}>
              {enCours}
            </span>
            <span className="mt-0.5 text-[10px] font-semibold text-slate-500">en cours</span>
          </Link>
          <Link href="/planning" className="flex flex-col items-center" title="Tâches en retard">
            <span className={`flex h-9 min-w-9 items-center justify-center rounded-xl px-2 text-lg font-bold ${enRetard ? "bg-red-600 text-white" : "bg-slate-100 text-slate-400"}`}>
              {enRetard}
            </span>
            <span className="mt-0.5 text-[10px] font-semibold text-slate-500">en retard</span>
          </Link>
        </div>
      </div>
      {taches.length === 0 ? (
        <p className="py-2 text-sm text-slate-400">Aucune tâche planifiée.</p>
      ) : (
        <div className="divide-y divide-slate-100">
          {taches.slice(0, MAX_TACHES).map((t) => (
            <LigneTache key={t.id} tache={t} jour={jour} />
          ))}
        </div>
      )}
      {taches.length > MAX_TACHES && <p className="mt-auto pt-2 text-xs text-slate-500">… et {taches.length - MAX_TACHES} autres dans le planning</p>}
    </section>
  );
}
