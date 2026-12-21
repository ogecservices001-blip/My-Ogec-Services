"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { Tables } from "@/lib/types";
import { useChampManquant } from "@/components/champ-manquant";
import { clesNonFacturees, detailFacturable, montantPartiel } from "@/lib/devis/facturation-partielle";
import { libelleRemise, montantRemise, remiseActive } from "@/lib/devis/pricing";
import { enregistrerFacturationPartielle } from "../../facturation-partielle-actions";
import { eur } from "../../registre-liste";

export function BlocFacturationPartielle({ devis }: { devis: Tables<"devis"> }) {
  const router = useRouter();
  const { signaler, fenetre } = useChampManquant();
  const detail = useMemo(() => detailFacturable(devis), [devis]);
  const enregistrees = clesNonFacturees(devis.lignes_non_facturees);
  const [active, setActive] = useState(devis.facturation_partielle);
  const [exclues, setExclues] = useState<Set<string>>(new Set(enregistrees));
  const [motif, setMotif] = useState(devis.motif_facturation_partielle);
  const [erreur, setErreur] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const toutesCles = detail.paves.flatMap((p) => p.lignes.map((l) => l.cle));
  const montant = montantPartiel(detail, [...exclues]);
  const totalCoche = detail.paves.reduce((t, p) => t + p.lignes.reduce((s, l) => (exclues.has(l.cle) ? s : s + l.montant), 0), 0);
  const modifie =
    active !== devis.facturation_partielle ||
    (active &&
      (motif.trim() !== devis.motif_facturation_partielle ||
        exclues.size !== enregistrees.length ||
        enregistrees.some((c) => !exclues.has(c))));

  function basculer(cle: string) {
    setExclues((prev) => {
      const suivant = new Set(prev);
      if (suivant.has(cle)) suivant.delete(cle);
      else suivant.add(cle);
      return suivant;
    });
  }

  function enregistrer() {
    setErreur(null);
    if (active) {
      if (exclues.size === 0) {
        signaler("Décoche au moins un article non facturé", "devis-lignes-facturees");
        return;
      }
      if (exclues.size >= toutesCles.length) {
        signaler("Au moins un article doit rester facturé", "devis-lignes-facturees");
        return;
      }
      if (!motif.trim()) {
        signaler("Indique le motif de la facturation partielle", "devis-motif-partielle", {
          detail: "Exemple : fuite non réparable, réparation non effectuée.",
        });
        return;
      }
    }
    startTransition(async () => {
      const res = await enregistrerFacturationPartielle(devis.id, { active, nonFacturees: [...exclues], motif });
      if (!res.ok) {
        setErreur(res.erreur);
        return;
      }
      router.refresh();
    });
  }

  if (toutesCles.length === 0) return null;

  return (
    <div className="mt-3 border-t border-slate-100 pt-3">
      {fenetre}
      <label className="flex items-center gap-2 text-sm font-semibold text-slate-800">
        <input
          type="checkbox"
          checked={active}
          onChange={(e) => setActive(e.target.checked)}
          className="h-4 w-4 accent-brand-green"
        />
        Facturation partielle
      </label>
      {active && (
        <div className="mt-2 space-y-3">
          <div id="devis-lignes-facturees" className="space-y-2">
            <p className="text-xs text-slate-500">Décoche les articles qui ne sont pas facturés.</p>
            {detail.paves.map((p, i) => (
              <div key={i}>
                {detail.paves.length > 1 && p.titre && <p className="mb-1 text-xs font-bold text-slate-700">{p.titre}</p>}
                <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200">
                  {p.lignes.map((l) => {
                    const factureLigne = !exclues.has(l.cle);
                    return (
                      <li key={l.cle}>
                        <label className={`flex cursor-pointer items-start gap-2 px-3 py-2 text-sm ${factureLigne ? "text-slate-800" : "text-slate-400 line-through"}`}>
                          <input
                            type="checkbox"
                            checked={factureLigne}
                            onChange={() => basculer(l.cle)}
                            className="mt-0.5 h-4 w-4 shrink-0 accent-brand-green"
                          />
                          <span className="min-w-0 flex-1">{l.designation}</span>
                          {l.quantite && <span className="shrink-0 text-xs text-slate-500">× {l.quantite}</span>}
                          <span className="w-24 shrink-0 text-right tabular-nums">{l.quantite ? eur(l.montant) : ""}</span>
                        </label>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </div>
          {remiseActive(detail.remise) && (
            <p className="text-xs text-slate-500">
              {libelleRemise(detail.remise)} : −{eur(montantRemise(totalCoche, detail.remise))}
            </p>
          )}
          <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm font-semibold text-amber-900">
            Montant facturé : {eur(montant)} HT sur {eur(devis.montant ?? 0)} HT
          </p>
          <div>
            <label htmlFor="devis-motif-partielle" className="mb-1 block text-xs font-medium text-slate-600">
              Motif
            </label>
            <input
              id="devis-motif-partielle"
              value={motif}
              onChange={(e) => setMotif(e.target.value)}
              placeholder="Fuite non réparable, réparation non effectuée"
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-brand-green focus:ring-2 focus:ring-brand-green/20"
            />
          </div>
        </div>
      )}
      {modifie && (
        <button
          onClick={enregistrer}
          disabled={pending}
          className="mt-3 rounded-xl bg-brand-green px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-brand-green-dark disabled:opacity-60"
        >
          {pending ? "..." : "Enregistrer la facturation partielle"}
        </button>
      )}
      {erreur && <p className="mt-2 text-xs text-red-600">{erreur}</p>}
    </div>
  );
}
