"use client";

import Link from "next/link";
import { ChevronLeft, ChevronRight, Download } from "lucide-react";
import { Tableur } from "@/components/tableur";
import { useFiltreClientSite } from "@/components/filtre-client-site";
import { MODES_ECHEANCES, type PrevFacturation } from "@/lib/facturation/previsionnel-contrats";

const MOIS = ["Janv.", "Févr.", "Mars", "Avr.", "Mai", "Juin", "Juil.", "Août", "Sept.", "Oct.", "Nov.", "Déc."];
const eur = (n: number) => (n ? n.toLocaleString("fr-FR", { style: "currency", currency: "EUR", maximumFractionDigits: 0 }) : "–");

export function VuePrevFacturation({ p }: { p: PrevFacturation }) {
  const { filtrees, bloc, client, site } = useFiltreClientSite(p.lignes, (l) => ({ client: l.client, site: l.site }), "prev-facturation");
  const totauxMois = Array.from({ length: 12 }, (_, i) => filtrees.reduce((t, l) => t + l.mois[i], 0));
  const total = totauxMois.reduce((t, x) => t + x, 0);
  const lien = (annee: number, mode: string) => `/facturation/previsionnel?annee=${annee}&mode=${mode}`;
  const mode = MODES_ECHEANCES.find((m) => m.valeur === p.mode)!;
  const aCompleter = p.aCompleter.filter((c) => (site ? `${c.client}|${c.site}` === site || c.siteId === site : !client || c.client === client));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">Prévisionnel de facturation des contrats</h1>
        <div className="flex items-center gap-1 rounded-xl bg-white p-1 shadow-sm">
          <Link href={lien(p.annee - 1, p.mode)} className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100">
            <ChevronLeft className="h-4 w-4" strokeWidth={2.5} />
          </Link>
          <span className="px-2 text-lg font-bold text-slate-900">{p.annee}</span>
          <Link href={lien(p.annee + 1, p.mode)} className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100">
            <ChevronRight className="h-4 w-4" strokeWidth={2.5} />
          </Link>
        </div>
        <a
          href={`/facturation/previsionnel/export?annee=${p.annee}&mode=${p.mode}`}
          className="inline-flex items-center gap-1.5 rounded-lg bg-white px-3 py-1.5 text-sm font-semibold text-slate-600 shadow-sm hover:bg-slate-50 sm:ml-auto"
        >
          <Download className="h-4 w-4" strokeWidth={2.25} /> Exporter
        </a>
      </div>

      <div className="rounded-2xl bg-white p-4 shadow-sm">
        <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">Échéances calées sur</p>
        <div className="flex flex-wrap gap-2">
          {MODES_ECHEANCES.map((m) => (
            <Link
              key={m.valeur}
              href={lien(p.annee, m.valeur)}
              className={`rounded-lg px-3 py-1.5 text-sm font-semibold transition ${
                m.valeur === p.mode ? "bg-brand-green text-white" : "bg-slate-100 text-slate-600 hover:bg-slate-200"
              }`}
            >
              {m.libelle}
            </Link>
          ))}
        </div>
        <p className="mt-2 text-xs text-slate-500">
          {mode.detail}. Montant de l&apos;échéance = montant annuel du contrat ÷ nombre d&apos;échéances. Contrats d&apos;entretien sous contrat seulement.
        </p>
      </div>

      {bloc}

      <div className="rounded-2xl bg-white p-4 shadow-sm">
        <div className="mb-2 flex items-baseline justify-between">
          <h2 className="text-base font-bold text-slate-900">
            Total {p.annee} : {eur(total)} HT
          </h2>
          <span className="text-xs text-slate-500">
            {filtrees.length} contrat{filtrees.length > 1 ? "s" : ""}
          </span>
        </div>
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-6 lg:grid-cols-12">
          {totauxMois.map((t, i) => (
            <div key={i} className="rounded-xl bg-emerald-50 px-2 py-2 text-center">
              <p className="text-[11px] font-semibold uppercase text-emerald-700">{MOIS[i]}</p>
              <p className="text-sm font-bold text-slate-900">{eur(t)}</p>
            </div>
          ))}
        </div>
      </div>

      <Tableur
        colonnes={[
          { titre: "N°", largeur: "70px" },
          { titre: "Client" },
          { titre: "Site", retourLigne: true },
          { titre: "Montant annuel", droite: true, largeur: "110px" },
          { titre: "Éch.", droite: true, largeur: "50px" },
          ...MOIS.map((m) => ({ titre: m, droite: true, largeur: "78px" })),
          { titre: "Total", droite: true, largeur: "95px" },
          { titre: "Remarque", retourLigne: true },
        ]}
        lignes={filtrees.map((l) => [
          l.nAffaire,
          l.client,
          l.site,
          eur(l.montant),
          String(l.echeances),
          ...l.mois.map((x) => eur(x)),
          <strong key="t">{eur(l.total)}</strong>,
          <span key="r" className="text-xs text-slate-500">
            {l.remarque}
          </span>,
        ])}
        valeurs={filtrees.map((l) => [l.nAffaire, l.client, l.site, l.montant, l.echeances, ...l.mois, l.total, l.remarque])}
        vide="Aucun contrat."
      />

      {aCompleter.length > 0 && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4">
          <h2 className="mb-1 text-base font-bold text-amber-900">À compléter pour le prévisionnel ({aCompleter.length})</h2>
          <p className="mb-2 text-xs text-amber-800">Ces contrats ne sont pas comptés : il manque une information sur la fiche site.</p>
          <ul className="grid gap-1 text-sm sm:grid-cols-2">
            {aCompleter.map((c) => (
              <li key={c.siteId}>
                <Link href={`/repertoire/clients/${c.siteId}/modifier`} className="font-semibold text-amber-900 hover:underline">
                  {c.nAffaire} {c.client} — {c.site}
                </Link>{" "}
                <span className="text-amber-800">: {c.manque}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
