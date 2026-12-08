"use client";

import { ListeRecherche } from "@/components/liste-recherche";

export type SiteFiltre = { id: string; nom: string; detail: string };

export function BarreFiltres({
  sites,
  siteId,
  setSiteId,
  annees,
  annee,
  setAnnee,
  etats,
  etat,
  setEtat,
}: {
  sites: SiteFiltre[];
  siteId: string;
  setSiteId: (v: string) => void;
  annees: string[];
  annee: string;
  setAnnee: (v: string) => void;
  etats: { cle: string; libelle: string; nombre: number }[];
  etat: string;
  setEtat: (v: string) => void;
}) {
  return (
    <div className="space-y-3 rounded-2xl bg-white p-4 shadow-sm sm:p-5">
      <div className="flex flex-wrap items-end gap-3">
        {sites.length > 1 && (
          <label className="min-w-0 flex-1 basis-64">
            <span className="mb-1 block text-xs font-bold uppercase tracking-wide text-slate-500">Site</span>
            <ListeRecherche
              options={[{ valeur: "", label: "Tous les sites" }, ...sites.map((s) => ({ valeur: s.id, label: s.nom, detail: s.detail }))]}
              valeur={siteId}
              onChange={setSiteId}
              placeholder="Tous les sites"
            />
          </label>
        )}
        <label className="w-40">
          <span className="mb-1 block text-xs font-bold uppercase tracking-wide text-slate-500">Année</span>
          <select
            value={annee}
            onChange={(e) => setAnnee(e.target.value)}
            className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-base outline-none focus:border-[#4f9a41] sm:py-2 sm:text-sm"
          >
            <option value="">Toutes</option>
            {annees.map((a) => (
              <option key={a} value={a}>
                {a}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="flex flex-wrap gap-2">
        {etats.map((e) => (
          <button
            key={e.cle}
            onClick={() => setEtat(e.cle)}
            className={`rounded-xl px-3 py-1.5 text-sm font-semibold transition ${
              etat === e.cle ? "bg-[#4f9a41] text-white shadow-sm" : "bg-slate-100 text-slate-600 hover:bg-slate-200"
            }`}
          >
            {e.libelle} ({e.nombre})
          </button>
        ))}
      </div>
    </div>
  );
}

export const anneesDe = (dates: string[]) => [...new Set(dates.map((d) => d.slice(0, 4)).filter((a) => /^\d{4}$/.test(a)))].sort().reverse();
