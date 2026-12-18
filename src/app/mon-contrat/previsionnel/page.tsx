import Link from "next/link";
import { FileDown } from "lucide-react";
import { accesClient } from "@/lib/espace-client/session-site";
import { anneeClient, previsionnelClient } from "@/lib/espace-client/previsionnel";
import { aujourdhuiReunion } from "@/lib/planning/visites-excel";
import { EnteteClient } from "../entete-client";

export const dynamic = "force-dynamic";

export default async function PrevisionnelClientPage({ searchParams }: { searchParams: Promise<{ an?: string }> }) {
  const { an } = await searchParams;
  const { admin, sites } = await accesClient();
  const annee = anneeClient(an);
  const p = await previsionnelClient(admin, sites, annee);
  const avecSite = sites.length > 1;
  const courante = aujourdhuiReunion().annee;
  const annees = [courante, courante + 1];

  return (
    <div className="space-y-5">
      <EnteteClient titre="Planning prévisionnel" sousTitre="Visites d'entretien de votre contrat de maintenance" />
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
          href={`/mon-contrat/pdf/previsionnel?an=${annee}`}
          target="_blank"
          rel="noreferrer"
          className="ml-auto inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2 text-sm font-bold text-slate-700 shadow-sm hover:bg-slate-50"
        >
          <FileDown className="h-4 w-4" /> Télécharger le PDF
        </a>
      </div>
      {p.lignes.length === 0 ? (
        <p className="rounded-2xl bg-white p-6 text-center text-sm text-slate-500 shadow-sm">Aucune visite d&apos;entretien prévue pour {annee}.</p>
      ) : (
        <div className="space-y-2">
          {p.lignes.map((l, i) => (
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
          <p className="text-xs text-slate-500">
            Les dates « à confirmer » vous seront proposées pour validation quelques semaines avant chaque passage.
          </p>
        </div>
      )}
    </div>
  );
}
