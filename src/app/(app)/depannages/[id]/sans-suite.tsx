"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Ban, RotateCcw, X } from "lucide-react";
import { MOTIFS_SANS_SUITE, texteClientSansSuite } from "@/lib/depannage/sans-suite";
import { classerSansSuite, rouvrirDepannage } from "../actions";

const CHAMP = "w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-brand-green focus:ring-2 focus:ring-brand-green/20";

export function BoutonSansSuite({ id, emailClient }: { id: string; emailClient: string }) {
  const router = useRouter();
  const [ouvert, setOuvert] = useState(false);
  const [motif, setMotif] = useState<string>(MOTIFS_SANS_SUITE[0]);
  const [precision, setPrecision] = useState("");
  const [prevenir, setPrevenir] = useState(Boolean(emailClient));
  const [erreur, setErreur] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function valider() {
    setErreur(null);
    startTransition(async () => {
      const res = await classerSansSuite(id, motif, precision, prevenir);
      if (!res.ok) {
        setErreur(res.erreur);
        return;
      }
      setOuvert(false);
      window.alert(res.message ?? "Dépannage classé sans suite.");
      router.refresh();
    });
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOuvert(true)}
        className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-slate-100 px-3 py-1.5 text-sm font-semibold text-slate-700 shadow-sm hover:bg-slate-200"
      >
        <Ban className="h-4 w-4" strokeWidth={2} />
        Classer sans suite
      </button>
      {ouvert && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-slate-900/40 p-4" onClick={() => !pending && setOuvert(false)}>
          <div className="w-full max-w-lg rounded-2xl bg-white p-5 shadow-xl" onClick={(e) => e.stopPropagation()}>
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900">Classer ce dépannage sans suite</h2>
              <button type="button" onClick={() => setOuvert(false)} className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100">
                <X className="h-4 w-4" strokeWidth={2} />
              </button>
            </div>
            <label className="mb-1 block text-xs font-medium text-slate-600">Motif</label>
            <select value={motif} onChange={(e) => setMotif(e.target.value)} className={`${CHAMP} mb-3`}>
              {MOTIFS_SANS_SUITE.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
            <label className="mb-1 block text-xs font-medium text-slate-600">{motif === "Autre" ? "Précision *" : "Précision (facultatif)"}</label>
            <textarea
              value={precision}
              onChange={(e) => setPrecision(e.target.value)}
              rows={2}
              placeholder="Ex. : il s'agit du site de Saint-Benoît, que nous n'entretenons pas"
              className={`${CHAMP} mb-3`}
            />
            <label className="mb-2 flex items-center gap-2 text-sm text-slate-700">
              <input type="checkbox" checked={prevenir} onChange={(e) => setPrevenir(e.target.checked)} disabled={!emailClient} className="h-4 w-4 accent-brand-green" />
              Prévenir le client par mail{emailClient ? ` (${emailClient})` : " — aucune adresse sur la demande"}
            </label>
            {prevenir && (
              <p className="mb-3 rounded-lg bg-slate-50 px-3 py-2 text-xs italic text-slate-600">
                « {texteClientSansSuite(motif, precision.trim())} »
                {precision.trim() && motif !== "Autre" ? ` « ${precision.trim()} »` : ""}
              </p>
            )}
            <p className="mb-3 text-xs text-slate-500">
              La demande quitte les dépannages en cours et le planning du technicien. Elle n&apos;est plus comptée dans les statistiques.
            </p>
            {erreur && <p className="mb-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{erreur}</p>}
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setOuvert(false)} className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50">
                Annuler
              </button>
              <button
                type="button"
                onClick={valider}
                disabled={pending}
                className="rounded-xl bg-slate-700 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-slate-800 disabled:opacity-60"
              >
                {pending ? "Enregistrement..." : prevenir ? "Classer et prévenir le client" : "Classer sans suite"}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

export function BoutonRouvrir({ id }: { id: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  return (
    <button
      type="button"
      disabled={pending}
      onClick={() => {
        if (!window.confirm("Rouvrir ce dépannage ? Il repassera dans les dépannages en cours.")) return;
        startTransition(async () => {
          const res = await rouvrirDepannage(id);
          if (!res.ok) window.alert(res.erreur);
          router.refresh();
        });
      }}
      className="inline-flex items-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50 px-3 py-1.5 text-sm font-semibold text-amber-700 shadow-sm hover:bg-amber-100 disabled:opacity-60"
    >
      <RotateCcw className="h-4 w-4" strokeWidth={2} />
      Rouvrir
    </button>
  );
}
