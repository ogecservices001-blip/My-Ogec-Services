import Link from "next/link";
import { ChevronLeft, ChevronRight, FileDown } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { Tableur } from "@/components/tableur";
import { chargerPrevisionnel } from "@/lib/planning/previsionnel";
import { messagePrevisionnel, resoudreCiblePrevisionnel, type CiblePrevisionnel } from "@/lib/planning/previsionnel-cible";
import { aujourdhuiReunion } from "@/lib/planning/visites-excel";
import { BoutonEnvoiPrevisionnel } from "./envoi-previsionnel";

export function anneePrevisionnel(brut: string | undefined): number {
  const n = Number(brut);
  if (Number.isInteger(n) && n >= 2020 && n <= 2100) return n;
  const { annee, mois } = aujourdhuiReunion();
  return mois === 12 ? annee + 1 : annee;
}

export async function PrevisionnelVue({ cible, annee, lienAnnee }: { cible: CiblePrevisionnel; annee: number; lienAnnee: (a: number) => string }) {
  const supabase = await createClient();
  const r = await resoudreCiblePrevisionnel(supabase, cible);
  if (!r) return <p className="rounded-2xl bg-white p-5 text-sm text-slate-500 shadow-sm">Aucun site sous contrat : pas de visite d&apos;entretien à prévoir.</p>;
  const p = await chargerPrevisionnel(supabase, r.sites, annee);
  const avecSite = r.sites.length > 1;
  const pdf = `/repertoire/clients/previsionnel/pdf?${new URLSearchParams({ annee: String(annee), ...(cible.siteId ? { site: cible.siteId } : { groupe: cible.groupe ?? "" }) })}`;
  const nbConfirmees = p.lignes.filter((l) => l.confirme).length;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="text-lg font-bold text-slate-900">Prévisionnel des visites d&apos;entretien</h2>
        <div className="flex items-center gap-1 rounded-xl bg-white p-1 shadow-sm">
          <Link href={lienAnnee(annee - 1)} className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100">
            <ChevronLeft className="h-4 w-4" strokeWidth={2.5} />
          </Link>
          <span className="px-2 text-lg font-bold text-slate-900">{annee}</span>
          <Link href={lienAnnee(annee + 1)} className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100">
            <ChevronRight className="h-4 w-4" strokeWidth={2.5} />
          </Link>
        </div>
        <div className="flex items-center gap-2 sm:ml-auto">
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
            contacts={r.contacts}
            emailParDefaut={r.emailParDefaut}
            messageDefaut={messagePrevisionnel("", annee, avecSite)}
          />
        </div>
      </div>
      <p className="text-sm text-slate-500">
        {p.lignes.length} passage{p.lignes.length > 1 ? "s" : ""} prévu{p.lignes.length > 1 ? "s" : ""} · {nbConfirmees} avec dates au planning ·{" "}
        {p.lignes.length - nbConfirmees} à confirmer. La semaine prévue se règle dans Planning → Visites à planifier.
      </p>
      <Tableur
        colonnes={[
          ...(avecSite ? [{ titre: "Site" }] : []),
          { titre: "Visite", largeur: "190px" },
          { titre: "Semaine", largeur: "100px" },
          { titre: "Dates", largeur: "270px" },
          { titre: "Familles d'équipements", retourLigne: true },
        ]}
        lignes={p.lignes.map((l) => [
          ...(avecSite ? [l.site] : []),
          l.visites,
          l.semaines || "—",
          <span key="d" className={l.confirme ? "text-slate-900" : "text-amber-700"}>
            {l.dates}
          </span>,
          l.equipements || "—",
        ])}
        valeurs={p.lignes.map((l) => [...(avecSite ? [l.site] : []), l.visites, l.semaines, l.dates, l.equipements])}
        vide={`Aucune visite d'entretien prévue pour ${annee}.`}
      />
    </div>
  );
}
