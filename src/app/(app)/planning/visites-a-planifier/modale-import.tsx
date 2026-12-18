"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { FileSpreadsheet, Upload, X } from "lucide-react";
import { useChampManquant } from "@/components/champ-manquant";
import type { ApercuPeriodes } from "@/lib/planning/visites-excel";
import { appliquerImportPeriodes, previsualiserImportPeriodes } from "./actions";

/// Réimport du fichier exporté : seules les périodes (Mois début, Mois fin)
/// changent, après aperçu.
export function ModaleImportPeriodes({ annee, onClose }: { annee: number; onClose: () => void }) {
  const router = useRouter();
  const { surChampInvalide, fenetre } = useChampManquant();
  const [pending, start] = useTransition();
  const [apercu, setApercu] = useState<ApercuPeriodes | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);

  function analyser(formData: FormData) {
    setErreur(null);
    start(async () => {
      const r = await previsualiserImportPeriodes(annee, formData);
      if (!r.ok) return setErreur(r.erreur);
      setApercu(r.apercu);
    });
  }

  function confirmer() {
    if (!apercu) return;
    setErreur(null);
    start(async () => {
      const r = await appliquerImportPeriodes(
        annee,
        apercu.changements.map(({ siteId, numero, total, moisDebut, moisFin, semaine }) => ({ siteId, numero, total, moisDebut, moisFin, semaine })),
      );
      if (!r.ok) return setErreur(r.erreur);
      onClose();
      router.refresh();
    });
  }

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-slate-900/40 p-4">
      <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-5 shadow-xl">
        <div className="mb-3 flex items-center justify-between gap-2">
          <h2 className="text-lg font-bold text-slate-900">Importer les périodes {annee}</h2>
          <button onClick={onClose} aria-label="Fermer" className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100">
            <X className="h-5 w-5" strokeWidth={2} />
          </button>
        </div>
        <p className="mb-4 text-sm text-slate-500">
          Seules les colonnes <strong>Mois début</strong> et <strong>Mois fin</strong> de la feuille « Visites » sont lues. La feuille « Appareils » est en consultation.
        </p>
        {erreur && <p className="mb-4 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">{erreur}</p>}

        {!apercu ? (
          <form onInvalidCapture={surChampInvalide} action={analyser} className="rounded-2xl border border-dashed border-slate-300 p-8 text-center">
            {fenetre}
            <FileSpreadsheet className="mx-auto mb-3 h-10 w-10 text-slate-300" />
            <input
              type="file"
              name="fichier"
              accept=".xlsx,.xlsm"
              required
              className="mx-auto mb-4 block max-w-full text-sm text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-slate-100 file:px-3 file:py-2 file:text-sm file:font-medium"
            />
            <button
              type="submit"
              disabled={pending}
              className="inline-flex items-center gap-2 rounded-xl bg-brand-green px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-brand-green-dark disabled:opacity-60"
            >
              <Upload className="h-4 w-4" /> {pending ? "Analyse..." : "Analyser le fichier"}
            </button>
          </form>
        ) : (
          <>
            <p className="mb-3 text-sm font-semibold text-slate-800">
              {apercu.changements.length} période(s) à changer · {apercu.inchangees} inchangée(s) · {apercu.refus.length} refusée(s)
            </p>
            {apercu.changements.length > 0 && (
              <ul className="mb-4 max-h-64 divide-y divide-slate-100 overflow-y-auto rounded-xl border border-slate-200 text-sm">
                {apercu.changements.map((c) => (
                  <li key={`${c.siteId}|${c.total}|${c.numero}`} className="px-3 py-2">
                    <p className="text-slate-800">{c.libelle}</p>
                    <p className="text-xs">
                      <span className="text-slate-400 line-through">{c.avant}</span> <span className="ml-1 font-semibold text-brand-green-dark">{c.apres}</span>
                    </p>
                  </li>
                ))}
              </ul>
            )}
            {apercu.refus.length > 0 && (
              <div className="mb-4 max-h-40 overflow-y-auto rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                {apercu.refus.map((r) => (
                  <p key={r}>{r}</p>
                ))}
              </div>
            )}
            <div className="flex justify-end gap-2">
              <button onClick={() => setApercu(null)} disabled={pending} className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50">
                Choisir un autre fichier
              </button>
              {apercu.changements.length > 0 ? (
                <button
                  onClick={confirmer}
                  disabled={pending}
                  className="rounded-xl bg-brand-green px-5 py-2 text-sm font-semibold text-white shadow-sm hover:bg-brand-green-dark disabled:opacity-60"
                >
                  {pending ? "Enregistrement..." : `Enregistrer les ${apercu.changements.length} période(s)`}
                </button>
              ) : (
                <button onClick={onClose} className="rounded-xl bg-brand-green px-5 py-2 text-sm font-semibold text-white">
                  Fermer
                </button>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
