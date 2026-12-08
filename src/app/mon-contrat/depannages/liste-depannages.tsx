"use client";

import { useState } from "react";
import Link from "next/link";
import { Wrench } from "lucide-react";
import { Carte, Vide, jourCourt } from "../sites/[id]/carte";
import { BarreFiltres, anneesDe, type SiteFiltre } from "../filtres-client";

export type LigneDepannage = {
  id: string;
  numero: string;
  dateDemande: string;
  equipement: string;
  message: string;
  etat: "recue" | "planifiee" | "realisee";
  datePrevue: string;
  biId: string | null;
  siteId: string;
  siteNom: string;
};

const LIBELLES = {
  recue: { libelle: "Demande reçue", style: "bg-slate-100 text-slate-600" },
  planifiee: { libelle: "Intervention planifiée", style: "bg-blue-100 text-blue-700" },
  realisee: { libelle: "Intervention réalisée", style: "bg-[#eef6ec] text-[#3d7a32]" },
} as const;

const ETATS = [
  { cle: "", libelle: "Tous", test: () => true },
  { cle: "en-cours", libelle: "En cours", test: (d: LigneDepannage) => d.etat !== "realisee" },
  { cle: "planifie", libelle: "Planifiés", test: (d: LigneDepannage) => d.etat === "planifiee" },
  { cle: "realise", libelle: "Réalisés", test: (d: LigneDepannage) => d.etat === "realisee" },
];

export function ListeDepannages({ demandes, sites, etatInitial }: { demandes: LigneDepannage[]; sites: SiteFiltre[]; etatInitial: string }) {
  const [region, setRegion] = useState("");
  const [siteId, setSiteId] = useState("");
  const regionDe = new Map(sites.map((s) => [s.id, s.region]));
  const [annee, setAnnee] = useState("");
  const [etat, setEtat] = useState(ETATS.some((e) => e.cle === etatInitial) ? etatInitial : "");
  const base = demandes.filter((d) => (!region || regionDe.get(d.siteId) === region) && (!siteId || d.siteId === siteId) && (!annee || d.dateDemande.startsWith(annee)));
  const filtre = ETATS.find((e) => e.cle === etat) ?? ETATS[0];
  const visibles = base.filter(filtre.test);

  return (
    <div className="space-y-5">
      <BarreFiltres
        sites={sites}
        region={region}
        setRegion={setRegion}
        siteId={siteId}
        setSiteId={setSiteId}
        annees={anneesDe(demandes.map((d) => d.dateDemande))}
        annee={annee}
        setAnnee={setAnnee}
        etats={ETATS.map((e) => ({ cle: e.cle, libelle: e.libelle, nombre: base.filter(e.test).length }))}
        etat={etat}
        setEtat={setEtat}
      />
      <Carte titre="Vos demandes de dépannage" icone={Wrench}>
        {visibles.length === 0 ? (
          <Vide>{demandes.length === 0 ? "Aucune demande de dépannage pour le moment." : "Aucune demande ne correspond à ces filtres."}</Vide>
        ) : (
          <ul className="divide-y divide-slate-100">
            {visibles.map((d) => (
              <li key={d.id} className="py-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-semibold text-slate-800">
                    N°{d.numero} · demandé le {jourCourt(d.dateDemande)}
                  </p>
                  <span className={`rounded-full px-2.5 py-1 text-xs font-bold ${LIBELLES[d.etat].style}`}>
                    {LIBELLES[d.etat].libelle}
                    {d.etat === "planifiee" && d.datePrevue ? ` le ${jourCourt(d.datePrevue)}` : ""}
                  </span>
                </div>
                <p className="text-sm text-slate-600">
                  <Link href={`/mon-contrat/sites/${d.siteId}/depannages`} className="font-semibold text-[#3d7a32] hover:underline">
                    {d.siteNom}
                  </Link>
                  {d.equipement ? ` · ${d.equipement}` : ""}
                </p>
                {d.message && <p className="mt-0.5 line-clamp-2 text-sm text-slate-500">{d.message}</p>}
                {d.biId && (
                  <a href={`/mon-contrat/pdf/bi/${d.biId}`} target="_blank" rel="noopener noreferrer" className="mt-1.5 inline-block text-sm font-semibold text-[#3d7a32] hover:underline">
                    Bon d&apos;intervention
                  </a>
                )}
              </li>
            ))}
          </ul>
        )}
      </Carte>
    </div>
  );
}
