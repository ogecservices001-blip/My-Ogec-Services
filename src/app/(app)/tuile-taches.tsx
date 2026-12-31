"use client";

import { useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CalendarClock, ListChecks } from "lucide-react";
import { deplacerCreneau } from "./planning/actions";

export type TacheAccueil = {
  id: string;
  date: string;
  type: string;
  cible: string;
  description: string;
  titre: string;
  techniciens: { id: string; name: string }[];
  faiteLe: string | null;
  faitePar: string;
  commentaire: string;
  lien: string;
};

const MAX_TACHES = 5;
export const dateFr = (iso: string) => iso.slice(0, 10).split("-").reverse().join("/");

export function etatTache(t: TacheAccueil, jour: string): "fait" | "retard" | "a_faire" {
  if (t.faiteLe) return "fait";
  return t.date < jour ? "retard" : "a_faire";
}

export function trierTaches(taches: TacheAccueil[], jour: string): TacheAccueil[] {
  const rang = { retard: 0, a_faire: 1, fait: 2 };
  return [...taches].sort((a, b) => {
    const r = rang[etatTache(a, jour)] - rang[etatTache(b, jour)];
    if (r) return r;
    if (a.faiteLe && b.faiteLe) return b.faiteLe.localeCompare(a.faiteLe);
    return a.date.localeCompare(b.date);
  });
}

export function BadgeEtat({ tache, jour }: { tache: TacheAccueil; jour: string }) {
  const etat = etatTache(tache, jour);
  if (etat === "fait")
    return (
      <span className="shrink-0 rounded-md bg-cyan-600 px-2 py-1 text-[11px] font-semibold text-white" title={tache.faitePar ? `par ${tache.faitePar}` : undefined}>
        Fait
      </span>
    );
  return (
    <span className={`shrink-0 rounded-md px-2 py-1 text-[11px] font-semibold text-white ${etat === "retard" ? "bg-red-600" : "bg-slate-500"}`}>
      {etat === "retard" ? "En retard" : "À faire"}
    </span>
  );
}

export function BoutonReporter({ tache, jour }: { tache: TacheAccueil; jour: string }) {
  const router = useRouter();
  const calendrier = useRef<HTMLInputElement>(null);
  const [pending, startTransition] = useTransition();
  const [alertes, setAlertes] = useState<{ date: string; messages: string[] } | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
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
    <div className="relative">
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
      {alertes && (
        <div className="absolute right-0 z-20 mt-1 w-72 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800 shadow-lg">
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
      {erreur && <p className="absolute right-0 z-20 mt-1 w-64 rounded-lg bg-red-50 px-3 py-1.5 text-xs text-red-700 shadow">{erreur}</p>}
    </div>
  );
}

export function TuileTaches({ taches: brutes, jour }: { taches: TacheAccueil[]; jour: string }) {
  const taches = trierTaches(brutes, jour);
  const enRetard = taches.filter((t) => etatTache(t, jour) === "retard").length;
  const enCours = taches.filter((t) => etatTache(t, jour) === "a_faire").length;
  const lien = "/planning/taches";
  return (
    <section className={`flex flex-col rounded-2xl border bg-white p-4 shadow-sm ${taches.length ? "border-slate-200/80" : "border-slate-100 opacity-75"}`}>
      <div className="mb-2 flex items-start justify-between gap-3">
        <Link href={lien} className="flex min-w-0 items-center gap-2 text-sm font-bold text-slate-900 hover:underline">
          <ListChecks className="h-4 w-4 shrink-0 text-cyan-600" strokeWidth={2.25} />
          Suivi des tâches
        </Link>
        <div className="flex shrink-0 gap-1.5">
          <Link href={lien} className="flex flex-col items-center" title="Tâches en cours">
            <span className={`flex h-9 min-w-9 items-center justify-center rounded-xl px-2 text-lg font-bold ${enCours ? "bg-cyan-600 text-white" : "bg-slate-100 text-slate-400"}`}>
              {enCours}
            </span>
            <span className="mt-0.5 text-[10px] font-semibold text-slate-500">en cours</span>
          </Link>
          <Link href={lien} className="flex flex-col items-center" title="Tâches en retard">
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
          {taches.slice(0, MAX_TACHES).map((t) => {
            const retard = etatTache(t, jour) === "retard";
            return (
              <div key={t.id} className="flex items-start gap-2 py-2">
                <Link href={t.lien} className="min-w-0 flex-1 hover:bg-slate-50">
                  <p className="truncate text-sm font-semibold text-slate-800">{t.titre}</p>
                  <p className={`truncate text-xs ${retard ? "font-semibold text-red-600" : "text-slate-500"}`}>
                    Prévu le {dateFr(t.date)}
                    {t.techniciens.length > 0 ? ` · ${t.techniciens.map((x) => x.name).join(", ")}` : ""}
                  </p>
                  {t.faiteLe && t.commentaire && <p className="truncate text-xs italic text-slate-500">« {t.commentaire} »</p>}
                </Link>
                <div className="flex shrink-0 items-center gap-1.5">
                  <BadgeEtat tache={t} jour={jour} />
                  {!t.faiteLe && <BoutonReporter tache={t} jour={jour} />}
                </div>
              </div>
            );
          })}
        </div>
      )}
      {taches.length > 0 && (
        <Link href={lien} className="mt-auto pt-2 text-sm font-semibold text-brand-green-dark hover:underline">
          {taches.length > MAX_TACHES ? `Voir les ${taches.length}` : "Ouvrir la liste"}
        </Link>
      )}
    </section>
  );
}
