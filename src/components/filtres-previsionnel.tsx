"use client";

import { ListeRecherche } from "@/components/liste-recherche";
import { ChoixRegion, sitesDeRegion, type SiteFiltre } from "@/app/mon-contrat/filtres-client";
import type { LignePrevisionnel } from "@/lib/planning/previsionnel";
import { filtrerLignes, libelleFrequence, type FiltrePrevisionnel } from "@/lib/planning/previsionnel-filtre";

function Puce({ actif, onClick, children }: { actif: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      className={`rounded-xl px-3 py-1.5 text-sm font-semibold transition ${actif ? "bg-[#4f9a41] text-white shadow-sm" : "bg-slate-100 text-slate-600 hover:bg-slate-200"}`}
    >
      {children}
    </button>
  );
}

export function FiltresPrevisionnel({
  sites,
  lignes,
  filtre,
  setFiltre,
}: {
  sites: SiteFiltre[];
  lignes: LignePrevisionnel[];
  filtre: FiltrePrevisionnel;
  setFiltre: (f: FiltrePrevisionnel) => void;
}) {
  const frequences = [...new Set(lignes.flatMap((l) => l.frequences))].sort((a, b) => b - a);
  const types = [...new Set(lignes.flatMap((l) => l.types))].sort((a, b) => a.localeCompare(b, "fr"));
  const nb = (f: Partial<FiltrePrevisionnel>) => filtrerLignes(lignes, { ...filtre, ...f }).length;
  if (sites.length <= 1 && frequences.length <= 1 && types.length <= 1) return null;

  return (
    <div className="space-y-3 rounded-2xl bg-white p-4 shadow-sm sm:p-5">
      {sites.length > 1 && (
        <ChoixRegion
          sites={sites}
          region={filtre.region}
          setRegion={(r) =>
            setFiltre({ ...filtre, region: r, site: r && filtre.site && sites.find((s) => s.id === filtre.site)?.region !== r ? "" : filtre.site })
          }
        />
      )}
      {sites.length > 1 && (
        <label className="block max-w-xl">
          <span className="mb-1 block text-xs font-bold uppercase tracking-wide text-slate-500">Site</span>
          <ListeRecherche
            options={[
              { valeur: "", label: filtre.region ? `Tous les sites — ${filtre.region}` : "Tous les sites" },
              ...sitesDeRegion(sites, filtre.region).map((s) => ({ valeur: s.id, label: s.nom, detail: s.detail })),
            ]}
            valeur={filtre.site}
            onChange={(v) => setFiltre({ ...filtre, site: v })}
            placeholder={filtre.region ? `Tous les sites — ${filtre.region}` : "Tous les sites"}
          />
        </label>
      )}
      {frequences.length > 1 && (
        <div>
          <span className="mb-1 block text-xs font-bold uppercase tracking-wide text-slate-500">Fréquence</span>
          <div className="flex flex-wrap gap-2">
            <Puce actif={filtre.frequence === null} onClick={() => setFiltre({ ...filtre, frequence: null })}>
              Toutes ({nb({ frequence: null })})
            </Puce>
            {frequences.map((f) => (
              <Puce key={f} actif={filtre.frequence === f} onClick={() => setFiltre({ ...filtre, frequence: filtre.frequence === f ? null : f })}>
                {libelleFrequence(f)} ({nb({ frequence: f })})
              </Puce>
            ))}
          </div>
        </div>
      )}
      {types.length > 1 && (
        <div>
          <span className="mb-1 block text-xs font-bold uppercase tracking-wide text-slate-500">Type d&apos;équipement</span>
          <div className="flex flex-wrap gap-2">
            <Puce actif={!filtre.type} onClick={() => setFiltre({ ...filtre, type: "" })}>
              Tous ({nb({ type: "" })})
            </Puce>
            {types.map((t) => (
              <Puce key={t} actif={filtre.type === t} onClick={() => setFiltre({ ...filtre, type: filtre.type === t ? "" : t })}>
                {t} ({nb({ type: t })})
              </Puce>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
