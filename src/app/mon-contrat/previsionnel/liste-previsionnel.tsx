"use client";

import { useState } from "react";
import Link from "next/link";
import { FileDown, FileSpreadsheet } from "lucide-react";
import { FiltresPrevisionnel } from "@/components/filtres-previsionnel";
import type { SiteFiltre } from "../filtres-client";
import type { LignePrevisionnel } from "@/lib/planning/previsionnel";
import { FILTRE_VIDE, filtrerLignes, parametresFiltre } from "@/lib/planning/previsionnel-filtre";

export function ListePrevisionnel({ lignes, sites, annee, annees }: { lignes: LignePrevisionnel[]; sites: SiteFiltre[]; annee: number; annees: number[] }) {
  const [filtre, setFiltre] = useState(FILTRE_VIDE);
  const visibles = filtrerLignes(lignes, filtre);
  const avecSite = sites.length > 1;
  const requete = new URLSearchParams({ an: String(annee), ...parametresFiltre(filtre) }).toString();
  const pdf = `/mon-contrat/pdf/previsionnel?${requete}`;
  const excel = `/mon-contrat/previsionnel/excel?${requete}`;

  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        {annees.map((a) => (
          <Link
            key={a}
            href={`/mon-contrat/previsionnel?an=${a}`}
            className={`rounded-full px-4 py-1.5 text-sm font-bold ${a === annee ? "bg-[#4f9a41] text-white" : "bg-white text-slate-600 shadow-sm hover:bg-slate-50"}`}
          >
            {a}
          </Link>
        ))}
        <a
          href={pdf}
          target="_blank"
          rel="noreferrer"
          className="ml-auto inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2 text-sm font-bold text-slate-700 shadow-sm hover:bg-slate-50"
        >
          <FileDown className="h-4 w-4" /> Télécharger le PDF
        </a>
        <a
          href={excel}
          className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2 text-sm font-bold text-slate-700 shadow-sm hover:bg-slate-50"
        >
          <FileSpreadsheet className="h-4 w-4" /> Télécharger en Excel
        </a>
      </div>
      {lignes.length > 0 && <FiltresPrevisionnel sites={sites} lignes={lignes} filtre={filtre} setFiltre={setFiltre} />}
      {lignes.length === 0 ? (
        <p className="rounded-2xl bg-white p-6 text-center text-sm text-slate-500 shadow-sm">Aucune visite d&apos;entretien prévue pour {annee}.</p>
      ) : visibles.length === 0 ? (
        <p className="rounded-2xl bg-white p-6 text-center text-sm text-slate-500 shadow-sm">Aucune visite ne correspond à ces filtres.</p>
      ) : (
        <div className="space-y-2">
          <p className="text-sm text-slate-500">
            {visibles.length} passage{visibles.length > 1 ? "s" : ""} prévu{visibles.length > 1 ? "s" : ""}
          </p>
          {visibles.map((l, i) => (
            <div key={i} className="flex flex-col gap-1 rounded-2xl bg-white p-4 shadow-sm md:flex-row md:items-center md:gap-4">
              <div className="w-24 shrink-0 text-lg font-bold text-[#3d7a32]">{l.semaines || "—"}</div>
              <div className="min-w-0 flex-1">
                <p className="font-bold text-slate-900">
                  {l.visites}
                  {avecSite && <span className="font-normal text-slate-500"> — {l.site}</span>}
                </p>
                <p className={`text-sm ${l.confirme ? "text-slate-700" : "text-amber-700"}`}>{l.dates}</p>
                {l.equipements && <p className="text-xs text-slate-500">{l.equipements}</p>}
              </div>
            </div>
          ))}
          <p className="text-xs text-slate-500">Les dates « à confirmer » vous seront proposées pour validation quelques semaines avant chaque passage.</p>
        </div>
      )}
    </>
  );
}
