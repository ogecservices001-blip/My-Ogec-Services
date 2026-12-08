"use client";

import { useState } from "react";
import Link from "next/link";
import { FileSignature } from "lucide-react";
import { Carte, Vide, jourCourt } from "../sites/[id]/carte";
import { BarreFiltres, anneesDe, type SiteFiltre } from "../filtres-client";

export type LigneDevis = { id: string; objet: string; date: string; etat: string; attenteAccord: boolean; siteId: string; siteNom: string };

const STYLES: Record<string, string> = {
  "En attente de votre accord": "bg-amber-100 text-amber-800",
  "Commandé — travaux à venir": "bg-blue-100 text-blue-700",
  "Travaux réalisés": "bg-[#eef6ec] text-[#3d7a32]",
  "Non retenu": "bg-slate-100 text-slate-500",
};

const ETATS = [
  { cle: "", libelle: "Tous", test: () => true },
  { cle: "attente", libelle: "En attente de votre accord", test: (d: LigneDevis) => d.attenteAccord },
  { cle: "commande", libelle: "Commandés", test: (d: LigneDevis) => d.etat === "Commandé — travaux à venir" },
  { cle: "realise", libelle: "Réalisés", test: (d: LigneDevis) => d.etat === "Travaux réalisés" },
  { cle: "non", libelle: "Non retenus", test: (d: LigneDevis) => d.etat === "Non retenu" },
];

export function ListeDevis({ devis, sites, etatInitial }: { devis: LigneDevis[]; sites: SiteFiltre[]; etatInitial: string }) {
  const [region, setRegion] = useState("");
  const [siteId, setSiteId] = useState("");
  const regionDe = new Map(sites.map((s) => [s.id, s.region]));
  const [annee, setAnnee] = useState("");
  const [etat, setEtat] = useState(ETATS.some((e) => e.cle === etatInitial) ? etatInitial : "");
  const base = devis.filter((d) => (!region || regionDe.get(d.siteId) === region) && (!siteId || d.siteId === siteId) && (!annee || d.date.startsWith(annee)));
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
        annees={anneesDe(devis.map((d) => d.date))}
        annee={annee}
        setAnnee={setAnnee}
        etats={ETATS.map((e) => ({ cle: e.cle, libelle: e.libelle, nombre: base.filter(e.test).length }))}
        etat={etat}
        setEtat={setEtat}
      />
      <Carte titre="Vos devis" icone={FileSignature}>
        {visibles.length === 0 ? (
          <Vide>{devis.length === 0 ? "Aucun devis pour le moment." : "Aucun devis ne correspond à ces filtres."}</Vide>
        ) : (
          <ul className="divide-y divide-slate-100">
            {visibles.map((d) => (
              <li key={d.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                <div className="min-w-0">
                  <p className="font-semibold text-slate-800">{d.objet}</p>
                  <p className="text-sm text-slate-500">
                    <Link href={`/mon-contrat/sites/${d.siteId}`} className="font-semibold text-[#3d7a32] hover:underline">
                      {d.siteNom}
                    </Link>
                    {" · "}Devis du {jourCourt(d.date)}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <span className={`rounded-full px-2.5 py-1 text-xs font-bold ${STYLES[d.etat] ?? "bg-slate-100 text-slate-600"}`}>{d.etat}</span>
                  {d.attenteAccord && (
                    <Link
                      href={`/mon-contrat/sites/${d.siteId}/devis/${d.id}`}
                      className="rounded-xl bg-[#4f9a41] px-3 py-1.5 text-sm font-semibold text-white hover:bg-[#3d7a32]"
                    >
                      Donner mon accord
                    </Link>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
        <p className="mt-3 text-xs text-slate-400">Le détail chiffré de chaque devis vous a été adressé par email.</p>
      </Carte>
    </div>
  );
}
