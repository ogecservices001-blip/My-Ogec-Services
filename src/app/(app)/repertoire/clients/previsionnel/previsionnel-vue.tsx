import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { chargerPrevisionnel } from "@/lib/planning/previsionnel";
import { messagePrevisionnel, resoudreCiblePrevisionnel, type CiblePrevisionnel } from "@/lib/planning/previsionnel-cible";
import { aujourdhuiReunion } from "@/lib/planning/visites-excel";
import { TableauPrevisionnel } from "./tableau-previsionnel";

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
      </div>
      <TableauPrevisionnel
        cible={cible}
        annee={annee}
        lignes={p.lignes}
        sites={r.sites}
        contacts={r.contacts}
        emailParDefaut={r.emailParDefaut}
        messageDefaut={messagePrevisionnel("", annee, r.sites.length > 1)}
      />
    </div>
  );
}
