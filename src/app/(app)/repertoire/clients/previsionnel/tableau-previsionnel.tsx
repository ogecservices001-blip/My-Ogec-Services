"use client";

import { useState } from "react";
import { FileDown } from "lucide-react";
import { Tableur } from "@/components/tableur";
import { FiltresPrevisionnel } from "@/components/filtres-previsionnel";
import type { LignePrevisionnel } from "@/lib/planning/previsionnel";
import type { CiblePrevisionnel } from "@/lib/planning/previsionnel-cible";
import type { ContactCourriel } from "@/lib/repertoire/contacts-courriel";
import { FILTRE_VIDE, filtrerLignes, parametresFiltre } from "@/lib/planning/previsionnel-filtre";
import { BoutonEnvoiPrevisionnel } from "./envoi-previsionnel";

export function TableauPrevisionnel({
  cible,
  annee,
  lignes,
  sites,
  contacts,
  emailParDefaut,
  messageDefaut,
}: {
  cible: CiblePrevisionnel;
  annee: number;
  lignes: LignePrevisionnel[];
  sites: { id: string; libelle: string; region: string; commune: string }[];
  contacts: ContactCourriel[];
  emailParDefaut: string;
  messageDefaut: string;
}) {
  const [filtre, setFiltre] = useState(FILTRE_VIDE);
  const visibles = filtrerLignes(lignes, filtre);
  const avecSite = sites.length > 1;
  const nbConfirmees = visibles.filter((l) => l.confirme).length;
  const pdf = `/repertoire/clients/previsionnel/pdf?${new URLSearchParams({
    annee: String(annee),
    ...(cible.siteId ? { site: cible.siteId } : { groupe: cible.groupe ?? "" }),
    ...parametresFiltre(filtre),
  })}`;
  const siteChoisi = sites.find((s) => s.id === filtre.site)?.libelle ?? "";

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-end gap-2">
        <a
          href={pdf}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 shadow-sm hover:bg-slate-50"
        >
          <FileDown className="h-4 w-4" strokeWidth={2} />
          PDF
        </a>
        <BoutonEnvoiPrevisionnel
          cible={cible}
          annee={annee}
          contacts={contacts}
          emailParDefaut={emailParDefaut}
          messageDefaut={messageDefaut}
          filtre={filtre}
          resume={siteChoisi}
        />
      </div>
      {lignes.length > 0 && (
        <FiltresPrevisionnel
          sites={sites.map((s) => ({ id: s.id, nom: s.libelle, detail: s.commune, region: s.region }))}
          lignes={lignes}
          filtre={filtre}
          setFiltre={setFiltre}
        />
      )}
      <p className="text-sm text-slate-500">
        {visibles.length} passage{visibles.length > 1 ? "s" : ""} prévu{visibles.length > 1 ? "s" : ""} · {nbConfirmees} avec dates au planning ·{" "}
        {visibles.length - nbConfirmees} à confirmer. La semaine prévue se règle dans Planning → Visites à planifier.
      </p>
      <Tableur
        colonnes={[
          ...(avecSite ? [{ titre: "Site" }] : []),
          { titre: "Visite", largeur: "190px" },
          { titre: "Semaine", largeur: "100px" },
          { titre: "Dates", largeur: "270px" },
          { titre: "Équipements", retourLigne: true },
        ]}
        lignes={visibles.map((l) => [
          ...(avecSite ? [l.site] : []),
          l.visites,
          l.semaines || "—",
          <span key="d" className={l.confirme ? "text-slate-900" : "text-amber-700"}>
            {l.dates}
          </span>,
          l.equipements || "—",
        ])}
        valeurs={visibles.map((l) => [...(avecSite ? [l.site] : []), l.visites, l.semaines, l.dates, l.equipements])}
        vide={lignes.length ? "Aucune visite ne correspond à ces filtres." : `Aucune visite d'entretien prévue pour ${annee}.`}
      />
    </div>
  );
}
