"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { X } from "lucide-react";
import { MOIS } from "@/lib/planning/visites-a-planifier";
import type { PropositionLissage } from "@/lib/planning/lissage";
import { appliquerLissage, calculerLissage } from "./actions";

const hr = (n: number) => `${Math.round(n).toLocaleString("fr-FR")} h`;

function Marge({ v }: { v: number }) {
  return <span className={v < 0 ? "font-semibold text-red-600" : "text-emerald-700"}>{v > 0 ? "+" : ""}{hr(v)}</span>;
}

export function ModaleLissage({ annee, onClose }: { annee: number; onClose: () => void }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [proposition, setProposition] = useState<PropositionLissage | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [voirSemaines, setVoirSemaines] = useState(false);

  useEffect(() => {
    start(async () => {
      const r = await calculerLissage(annee);
      if (!r.ok) setErreur(r.erreur);
      else setProposition(r.proposition);
    });
  }, [annee]);

  function appliquer() {
    if (!proposition) return;
    setErreur(null);
    start(async () => {
      const r = await appliquerLissage(
        annee,
        proposition.changements.map(({ siteId, numero, total, mois, semaine }) => ({ siteId, numero, total, mois, semaine })),
      );
      if (!r.ok) return setErreur(r.erreur);
      onClose();
      router.refresh();
    });
  }

  const deplacees = proposition?.changements.filter((c) => c.deplacee) ?? [];
  const semainesSeules = proposition?.changements.filter((c) => !c.deplacee) ?? [];
  const debord = (charge: number[]) => (proposition ? charge.reduce((t, c, i) => t + Math.max(0, c - proposition.capacite[i]), 0) : 0);

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-slate-900/40 p-4">
      <div className="max-h-[90vh] w-full max-w-4xl overflow-y-auto rounded-2xl bg-white p-5 shadow-xl">
        <div className="mb-3 flex items-center justify-between gap-2">
          <h2 className="text-lg font-bold text-slate-900">Proposer un lissage {annee}</h2>
          <button onClick={onClose} aria-label="Fermer" className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100">
            <X className="h-5 w-5" strokeWidth={2} />
          </button>
        </div>
        <p className="mb-4 text-sm text-slate-500">
          Les visites déjà posées au planning, commencées ou mensuelles ne bougent pas. Les autres sont décalées de 2 mois au plus, site par site, pour
          rester sous la capacité de l&apos;équipe ; chaque visite reçoit un mois et une semaine. Rien n&apos;est enregistré avant « Appliquer ».
        </p>
        {erreur && <p className="mb-4 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">{erreur}</p>}
        {!proposition && !erreur && <p className="py-8 text-center text-sm text-slate-500">Calcul du lissage…</p>}

        {proposition && (
          <>
            <div className="mb-4 overflow-x-auto rounded-xl border border-slate-200">
              <table className="w-full text-sm">
                <thead className="bg-slate-50 text-xs text-slate-500">
                  <tr>
                    <th className="px-3 py-2 text-left">Mois</th>
                    <th className="px-3 py-2 text-right">Capacité</th>
                    <th className="px-3 py-2 text-right">Charge avant</th>
                    <th className="px-3 py-2 text-right">Marge avant</th>
                    <th className="px-3 py-2 text-right">Charge après</th>
                    <th className="px-3 py-2 text-right">Marge après</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {MOIS.map((m, i) => (
                    <tr key={m}>
                      <td className="px-3 py-1.5 font-medium text-slate-700">{m}</td>
                      <td className="px-3 py-1.5 text-right text-slate-500">{hr(proposition.capacite[i])}</td>
                      <td className="px-3 py-1.5 text-right">{hr(proposition.avant[i])}</td>
                      <td className="px-3 py-1.5 text-right"><Marge v={proposition.capacite[i] - proposition.avant[i]} /></td>
                      <td className="px-3 py-1.5 text-right font-semibold">{hr(proposition.apres[i])}</td>
                      <td className="px-3 py-1.5 text-right"><Marge v={proposition.capacite[i] - proposition.apres[i]} /></td>
                    </tr>
                  ))}
                </tbody>
                <tfoot className="bg-slate-50 text-xs">
                  <tr>
                    <td className="px-3 py-2 font-semibold text-slate-700" colSpan={3}>Heures au-delà de la capacité</td>
                    <td className="px-3 py-2 text-right font-semibold text-red-600">{hr(debord(proposition.avant))}</td>
                    <td />
                    <td className="px-3 py-2 text-right font-semibold text-red-600">{hr(debord(proposition.apres))}</td>
                  </tr>
                </tfoot>
              </table>
            </div>

            <p className="mb-2 text-sm font-semibold text-slate-800">
              {deplacees.length} visite{deplacees.length > 1 ? "s" : ""} déplacée{deplacees.length > 1 ? "s" : ""} · {semainesSeules.length} visite
              {semainesSeules.length > 1 ? "s" : ""} qui reçoive{semainesSeules.length > 1 ? "nt" : ""} seulement un mois précis et une semaine
            </p>
            {deplacees.length > 0 && (
              <ul className="mb-3 max-h-72 divide-y divide-slate-100 overflow-y-auto rounded-xl border border-slate-200 text-sm">
                {deplacees.map((c) => (
                  <li key={`${c.siteId}|${c.total}|${c.numero}`} className="flex flex-wrap items-baseline justify-between gap-2 px-3 py-2">
                    <span className="text-slate-800">{c.libelle} <span className="text-xs text-slate-400">({hr(c.heures)})</span></span>
                    <span className="text-xs">
                      <span className="text-slate-400 line-through">{c.avant}</span> <span className="ml-1 font-semibold text-brand-green-dark">{c.apres}</span>
                    </span>
                  </li>
                ))}
              </ul>
            )}
            {semainesSeules.length > 0 && (
              <button onClick={() => setVoirSemaines(!voirSemaines)} className="mb-2 text-xs font-semibold text-slate-500 underline">
                {voirSemaines ? "Masquer" : "Voir"} les visites qui restent dans leur période
              </button>
            )}
            {voirSemaines && (
              <ul className="mb-3 max-h-60 divide-y divide-slate-100 overflow-y-auto rounded-xl border border-slate-200 text-sm">
                {semainesSeules.map((c) => (
                  <li key={`${c.siteId}|${c.total}|${c.numero}`} className="flex flex-wrap items-baseline justify-between gap-2 px-3 py-2">
                    <span className="text-slate-700">{c.libelle}</span>
                    <span className="text-xs">
                      <span className="text-slate-400">{c.avant}</span> → <span className="font-semibold text-slate-700">{c.apres}</span>
                    </span>
                  </li>
                ))}
              </ul>
            )}
            <div className="mt-4 flex justify-end gap-2">
              <button onClick={onClose} disabled={pending} className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50">
                Annuler
              </button>
              {proposition.changements.length > 0 && (
                <button
                  onClick={appliquer}
                  disabled={pending}
                  className="rounded-xl bg-brand-green px-5 py-2 text-sm font-semibold text-white shadow-sm hover:bg-brand-green-dark disabled:opacity-60"
                >
                  {pending ? "Enregistrement..." : `Appliquer (${proposition.changements.length} visites)`}
                </button>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
