"use client";

import { useEffect, useState } from "react";
import { Layers } from "lucide-react";
import type { RepartitionVisite } from "@/lib/planning/repartition";
import { chargerRepartitionCreneau } from "./actions";

const h = (n: number) => `${n.toLocaleString("fr-FR", { maximumFractionDigits: 2 })} h`;
const dateFr = (iso: string) => iso.split("-").reverse().join("/");

export function RepartitionVisiteBloc({ creneauId }: { creneauId: string }) {
  const [r, setR] = useState<RepartitionVisite | null | undefined>(undefined);
  useEffect(() => {
    let annule = false;
    chargerRepartitionCreneau(creneauId).then((x) => {
      if (!annule) setR(x);
    });
    return () => {
      annule = true;
    };
  }, [creneauId]);
  if (!r) return null;

  const ecart = r.capaciteTotale - r.heuresAFaire;
  return (
    <div className="mb-4 rounded-xl border border-teal-200 bg-teal-50/50 p-3 text-sm">
      <p className="mb-1 flex items-center gap-1.5 font-bold text-teal-800">
        <Layers className="h-4 w-4" /> Visite {r.numero}
        {r.total ? ` de ${r.total}` : ""} — {r.annee} : {r.passages.length} passage{r.passages.length > 1 ? "s" : ""}
      </p>
      <p className="mb-2 text-xs text-slate-600">
        {h(r.heuresAFaire)} à faire pour {h(r.capaciteTotale)} planifiées
        {r.heuresAFaire > 0 &&
          (ecart >= 0 ? (
            <span className="font-semibold text-teal-700"> · {h(ecart)} de marge</span>
          ) : (
            <span className="font-semibold text-red-600"> · il manque {h(-ecart)}</span>
          ))}
        {r.equipementsFaits > 0 && ` · ${r.equipementsFaits} équipement${r.equipementsFaits > 1 ? "s" : ""} déjà faits`}
      </p>
      <ul className="space-y-1.5">
        {r.passages.map((p, i) => (
          <li
            key={p.creneauId}
            className={`rounded-lg px-2.5 py-1.5 ${p.creneauId === creneauId ? "bg-white ring-2 ring-teal-400" : "bg-white/70"}`}
          >
            <p className="text-xs font-semibold text-slate-800">
              Passage {i + 1} · {dateFr(p.date)} · {h(p.heures)} sur {h(p.capacite)}
              {p.fige && <span className="ml-1 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-500">BI lancé, figé</span>}
            </p>
            <p className="text-xs text-slate-600">
              {p.groupes.length ? p.groupes.map((g) => `${g.nom} (${h(g.heures)})`).join(" · ") : "Aucun équipement prévu"}
            </p>
          </li>
        ))}
      </ul>
      {r.restants.equipements > 0 && (
        <p className="mt-2 text-xs font-semibold text-red-600">
          {r.restants.equipements} équipement{r.restants.equipements > 1 ? "s" : ""} sans passage ({h(r.restants.heures)}) : ajoute un passage à cette visite.
        </p>
      )}
    </div>
  );
}
