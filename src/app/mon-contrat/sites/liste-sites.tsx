"use client";

import { useState } from "react";
import Link from "next/link";
import { Building2, ChevronRight, MapPin } from "lucide-react";
import { REGIONS, regionDuSite } from "@/lib/espace-client/region";
import type { SiteClient } from "@/lib/espace-client/acces";
import { AllerAuSite } from "./aller-au-site";

const AUTRES = "Autres";

const COULEURS: Record<string, { fond: string; actif: string }> = {
  Nord: { fond: "bg-blue-600", actif: "bg-blue-600 ring-blue-600" },
  Sud: { fond: "bg-orange-500", actif: "bg-orange-500 ring-orange-500" },
  Est: { fond: "bg-emerald-600", actif: "bg-emerald-600 ring-emerald-600" },
  Ouest: { fond: "bg-violet-600", actif: "bg-violet-600 ring-violet-600" },
  [AUTRES]: { fond: "bg-slate-500", actif: "bg-slate-500 ring-slate-500" },
};

export function ListeSites({ sites }: { sites: SiteClient[] }) {
  const [region, setRegion] = useState("");
  const avecRegion = sites.map((s) => ({ ...s, region: regionDuSite(s.code_postal, s.commune) ?? AUTRES }));
  const nbAutres = avecRegion.filter((s) => s.region === AUTRES).length;
  const tuiles = [...REGIONS, ...(nbAutres ? [AUTRES] : [])];
  const visibles = region ? avecRegion.filter((s) => s.region === region) : avecRegion;

  return (
    <div className="space-y-4">
      <div className="max-w-md">
        <AllerAuSite sites={sites.map((s) => ({ id: s.id, nom: s.site || s.nom, detail: [s.nom, s.commune].filter(Boolean).join(" · ") }))} />
      </div>
      <div className={`grid grid-cols-2 gap-3 ${tuiles.length > 4 ? "sm:grid-cols-5" : "sm:grid-cols-4"}`}>
        {tuiles.map((r) => {
          const n = avecRegion.filter((s) => s.region === r).length;
          const actif = region === r;
          const c = COULEURS[r];
          return (
            <button
              key={r}
              disabled={n === 0}
              onClick={() => setRegion(actif ? "" : r)}
              className={`flex items-center gap-3 rounded-2xl p-3 text-left shadow-sm transition ${
                actif ? `${c.actif} text-white ring-2 ring-offset-2` : n === 0 ? "bg-white text-slate-300" : "bg-white text-slate-800 hover:shadow-md"
              }`}
            >
              <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${actif ? "bg-white/20" : n === 0 ? "bg-slate-200" : c.fond} text-white`}>
                <MapPin className="h-5 w-5" />
              </span>
              <span className="flex-1 text-lg font-bold">{r}</span>
              <span className={`rounded-full px-2.5 py-0.5 text-sm font-bold ${actif ? "bg-white/25" : n === 0 ? "bg-slate-50" : `${c.fond} text-white`}`}>{n}</span>
            </button>
          );
        })}
      </div>
      {region && (
        <p className="text-sm text-slate-500">
          {visibles.length} site{visibles.length > 1 ? "s" : ""} — {region} ·{" "}
          <button onClick={() => setRegion("")} className="font-semibold text-[#3d7a32] hover:underline">
            voir tous les sites
          </button>
        </p>
      )}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {visibles.map((s) => (
          <Link
            key={s.id}
            href={`/mon-contrat/sites/${s.id}`}
            className="flex min-w-0 items-center gap-3 rounded-2xl bg-white p-4 shadow-sm transition hover:shadow-md"
          >
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#eef6ec]">
              <Building2 className="h-5 w-5 text-[#3d7a32]" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate font-bold text-slate-900">{s.site || s.nom}</span>
              <span className="block truncate text-sm text-slate-500">{[s.nom, s.commune].filter(Boolean).join(" · ")}</span>
            </span>
            <ChevronRight className="h-5 w-5 shrink-0 text-slate-300" />
          </Link>
        ))}
      </div>
    </div>
  );
}
