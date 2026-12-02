"use client";

import type { Serie } from "@/lib/planning/series-visite";

/// Visites des autres fréquences du site faites pendant la même intervention :
/// une ligne par fréquence présente, à cocher, avec son n° de visite.
export function AutresSeries({
  frequences,
  totalPrincipal,
  autres,
  onChange,
  detail,
}: {
  frequences: { freq: number; nb: number }[];
  totalPrincipal: number;
  autres: Serie[];
  onChange: (series: Serie[]) => void;
  /// Précision affichée à côté d'une série (heures…).
  detail?: (s: Serie) => string;
}) {
  const proposees = frequences.filter((f) => f.freq !== totalPrincipal).sort((a, b) => a.freq - b.freq);
  if (proposees.length === 0) return null;
  return (
    <div className="mt-2 space-y-1.5 border-t border-slate-200 pt-2 text-sm">
      <p className="text-xs font-semibold text-slate-600">Autres fréquences du site :</p>
      {proposees.map(({ freq, nb }) => {
        const choisie = autres.find((s) => s.total === freq);
        return (
          <div key={freq} className="flex flex-wrap items-center gap-2">
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={Boolean(choisie)}
                onChange={(e) =>
                  onChange(e.target.checked ? [...autres.filter((s) => s.total !== freq), { numero: 1, total: freq }] : autres.filter((s) => s.total !== freq))
                }
                className="h-4 w-4 accent-teal-600"
              />
              <span className={choisie ? "font-semibold text-slate-800" : "text-slate-500"}>
                {freq} visite{freq > 1 ? "s" : ""} par an ({nb} équipement{nb > 1 ? "s" : ""})
              </span>
            </label>
            {choisie ? (
              <span className="flex items-center gap-1.5">
                visite
                <select
                  value={choisie.numero}
                  onChange={(e) => onChange(autres.map((s) => (s.total === freq ? { ...s, numero: Number(e.target.value) } : s)))}
                  className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-sm"
                >
                  {Array.from({ length: freq }, (_, i) => (
                    <option key={i + 1} value={i + 1}>
                      {i + 1}
                    </option>
                  ))}
                </select>
                de {freq}
                {detail && <span className="text-xs text-slate-500">{detail(choisie)}</span>}
              </span>
            ) : (
              <span className="text-xs text-slate-400">pas pendant cette intervention</span>
            )}
          </div>
        );
      })}
    </div>
  );
}
