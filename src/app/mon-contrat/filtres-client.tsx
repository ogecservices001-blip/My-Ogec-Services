"use client";

import { ListeRecherche } from "@/components/liste-recherche";
import { AUTRES_REGION, COULEURS_REGION, REGIONS } from "@/lib/espace-client/region";

export type SiteFiltre = { id: string; nom: string; detail: string; region: string };

export function ChoixRegion({ sites, region, setRegion }: { sites: SiteFiltre[]; region: string; setRegion: (v: string) => void }) {
  const autres = sites.some((s) => s.region === AUTRES_REGION);
  const liste = [...REGIONS, ...(autres ? [AUTRES_REGION] : [])];
  return (
    <div>
      <span className="mb-1 block text-xs font-bold uppercase tracking-wide text-slate-500">Région</span>
      <div className="flex flex-wrap gap-2">
        <button
          onClick={() => setRegion("")}
          className={`rounded-xl px-3 py-1.5 text-sm font-semibold transition ${region === "" ? "bg-slate-800 text-white shadow-sm" : "bg-slate-100 text-slate-600 hover:bg-slate-200"}`}
        >
          Toutes ({sites.length})
        </button>
        {liste.map((r) => {
          const n = sites.filter((s) => s.region === r).length;
          const actif = region === r;
          return (
            <button
              key={r}
              disabled={n === 0}
              onClick={() => setRegion(actif ? "" : r)}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-sm font-semibold transition ${
                actif ? `${COULEURS_REGION[r]} text-white shadow-sm` : n === 0 ? "bg-slate-50 text-slate-300" : "bg-slate-100 text-slate-700 hover:bg-slate-200"
              }`}
            >
              <span className={`h-2.5 w-2.5 rounded-full ${actif ? "bg-white" : n === 0 ? "bg-slate-200" : COULEURS_REGION[r]}`} />
              {r} ({n})
            </button>
          );
        })}
      </div>
    </div>
  );
}

export const sitesDeRegion = (sites: SiteFiltre[], region: string) => (region ? sites.filter((s) => s.region === region) : sites);


export function BarreFiltres({
  sites,
  region,
  setRegion,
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
  region: string;
  setRegion: (v: string) => void;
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
      {sites.length > 1 && (
        <ChoixRegion
          sites={sites}
          region={region}
          setRegion={(r) => {
            setRegion(r);
            if (r && siteId && sites.find((s) => s.id === siteId)?.region !== r) setSiteId("");
          }}
        />
      )}
      <div className="flex flex-wrap items-end gap-3">
        {sites.length > 1 && (
          <label className="min-w-0 flex-1 basis-64">
            <span className="mb-1 block text-xs font-bold uppercase tracking-wide text-slate-500">Site</span>
            <ListeRecherche
              options={[{ valeur: "", label: region ? `Tous les sites — ${region}` : "Tous les sites" }, ...sitesDeRegion(sites, region).map((s) => ({ valeur: s.id, label: s.nom, detail: s.detail }))]}
              valeur={siteId}
              onChange={setSiteId}
              placeholder={region ? `Tous les sites — ${region}` : "Tous les sites"}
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
