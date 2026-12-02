"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CalendarPlus, ChevronLeft, ChevronRight, Download, Pencil, Upload } from "lucide-react";
import { Tableur } from "@/components/tableur";
import { useFiltreClientSite } from "@/components/filtre-client-site";
import { LIBELLE_ORIGINE, MOIS, type EtatVisite, type LigneVisiteAPlanifier } from "@/lib/planning/visites-a-planifier";
import { enregistrerPeriodeVisite } from "./actions";
import { ModaleImportPeriodes } from "./modale-import";

const LIBELLE_ETAT: Record<EtatVisite, string> = { retard: "En retard", ce_mois: "À placer maintenant", a_venir: "À venir", commencee: "Commencée" };
const STYLE_ETAT: Record<EtatVisite, string> = {
  retard: "bg-red-100 text-red-700",
  ce_mois: "bg-amber-100 text-amber-800",
  a_venir: "bg-slate-100 text-slate-600",
  commencee: "bg-teal-100 text-teal-700",
};
const h = (n: number) => `${n.toLocaleString("fr-FR", { maximumFractionDigits: 2 })} h`;
const periode = (l: LigneVisiteAPlanifier) => (l.moisDebut === l.moisFin ? MOIS[l.moisDebut - 1] : `${MOIS[l.moisDebut - 1]} → ${MOIS[l.moisFin - 1]}`);

function lundiPour(l: LigneVisiteAPlanifier, aujourdhui: string): string {
  const debut = `${l.annee}-${String(l.moisDebut).padStart(2, "0")}-01`;
  const d = new Date(`${debut > aujourdhui ? debut : aujourdhui}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return d.toISOString().slice(0, 10);
}

function ModifierPeriode({ l, onFini }: { l: LigneVisiteAPlanifier; onFini: () => void }) {
  const router = useRouter();
  const [debut, setDebut] = useState(l.moisDebut);
  const [fin, setFin] = useState(l.moisFin);
  const [pending, start] = useTransition();
  const [erreur, setErreur] = useState<string | null>(null);
  const choix = (v: number, set: (n: number) => void) => (
    <select value={v} onChange={(e) => set(Number(e.target.value))} className="rounded-lg border border-slate-200 px-1.5 py-1 text-xs">
      {MOIS.map((m, i) => (
        <option key={m} value={i + 1}>
          {m}
        </option>
      ))}
    </select>
  );
  return (
    <span className="inline-flex flex-wrap items-center gap-1">
      {choix(debut, setDebut)} → {choix(fin, setFin)}
      <button
        disabled={pending}
        onClick={() =>
          start(async () => {
            const r = await enregistrerPeriodeVisite(l.siteId, l.annee, l.numero, l.total, debut, fin);
            if (!r.ok) return setErreur(r.erreur);
            onFini();
            router.refresh();
          })
        }
        className="rounded-lg bg-brand-green px-2 py-1 text-xs font-semibold text-white"
      >
        OK
      </button>
      <button onClick={onFini} className="text-xs text-slate-500 underline">
        annuler
      </button>
      {erreur && <span className="text-xs text-red-600">{erreur}</span>}
    </span>
  );
}

export function TableauVisites({ lignes, annee, aujourdhui }: { lignes: LigneVisiteAPlanifier[]; annee: number; aujourdhui: string }) {
  const [enEdition, setEnEdition] = useState<string | null>(null);
  const [importOuvert, setImportOuvert] = useState(false);
  const { filtrees, bloc, client, site } = useFiltreClientSite(lignes, (l) => ({ client: l.client, site: l.site }), "visites-a-planifier");
  const cle = (l: LigneVisiteAPlanifier) => `${l.siteId}|${l.total}|${l.numero}`;
  const totalHeures = filtrees.reduce((t, l) => t + Math.max(0, l.heures - l.heuresProgrammees), 0);
  const nb = (e: EtatVisite) => filtrees.filter((l) => l.etat === e).length;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">Visites à planifier</h1>
        <div className="flex items-center gap-1 rounded-xl bg-white p-1 shadow-sm">
          <Link href={`/planning/visites-a-planifier?annee=${annee - 1}`} className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100">
            <ChevronLeft className="h-4 w-4" strokeWidth={2.5} />
          </Link>
          <span className="px-2 text-lg font-bold text-slate-900">{annee}</span>
          <Link href={`/planning/visites-a-planifier?annee=${annee + 1}`} className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100">
            <ChevronRight className="h-4 w-4" strokeWidth={2.5} />
          </Link>
        </div>
        <div className="flex items-center gap-2 sm:ml-auto">
          <a
            href={`/planning/visites-a-planifier/export?${new URLSearchParams({ annee: String(annee), ...(site ? { site } : client ? { client } : {}) })}`}
            className="inline-flex items-center gap-1.5 rounded-lg bg-white px-3 py-1.5 text-sm font-semibold text-slate-600 shadow-sm hover:bg-slate-50"
          >
            <Download className="h-4 w-4" strokeWidth={2.25} /> Exporter
          </a>
          <button
            onClick={() => setImportOuvert(true)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-white px-3 py-1.5 text-sm font-semibold text-slate-600 shadow-sm hover:bg-slate-50"
          >
            <Upload className="h-4 w-4" strokeWidth={2.25} /> Importer
          </button>
        </div>
      </div>
      {importOuvert && <ModaleImportPeriodes annee={annee} onClose={() => setImportOuvert(false)} />}
      <p className="text-sm text-slate-500">
        {filtrees.length} visite{filtrees.length > 1 ? "s" : ""} à placer · <strong>{h(totalHeures)}</strong> à programmer ·{" "}
        <span className="font-semibold text-red-600">{nb("retard")} en retard</span> ·{" "}
        <span className="font-semibold text-amber-700">{nb("ce_mois")} à placer maintenant</span>. Visites ni faites ni entièrement
        programmées ; heures = Tech + Assistant du Référentiel.
      </p>
      {bloc}
      <Tableur
        colonnes={[
          { titre: "Période", largeur: "130px" },
          { titre: "État", largeur: "150px" },
          { titre: "Client" },
          { titre: "Site", retourLigne: true },
          { titre: "Visite", largeur: "90px" },
          { titre: "À programmer", largeur: "120px", droite: true },
          { titre: "Origine de la période", largeur: "170px" },
          { titre: "", largeur: "180px" },
        ]}
        lignes={filtrees.map((l) => [
          enEdition === cle(l) ? <ModifierPeriode key="p" l={l} onFini={() => setEnEdition(null)} /> : periode(l),
          <span key="e" className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${STYLE_ETAT[l.etat]}`}>
            {LIBELLE_ETAT[l.etat]}
          </span>,
          l.client,
          l.site,
          `${l.numero} de ${l.total}`,
          <span key="h">
            {l.equipementsConcernes === 0 ? <span className="text-xs text-slate-400">aucun équipement</span> : h(Math.max(0, l.heures - l.heuresProgrammees))}
            {l.heuresProgrammees > 0 && <span className="block text-[11px] text-slate-400">{h(l.heuresProgrammees)} déjà posées</span>}
          </span>,
          LIBELLE_ORIGINE[l.origine],
          <span key="a" className="inline-flex items-center gap-1.5">
            <Link
              href={`/planning?semaine=${lundiPour(l, aujourdhui)}&site=${l.siteId}&visite=${l.numero}&total=${l.total}&annee=${l.annee}`}
              className="inline-flex items-center gap-1 rounded-lg bg-brand-green px-2.5 py-1 text-xs font-semibold text-white hover:bg-brand-green-dark"
            >
              <CalendarPlus className="h-3.5 w-3.5" /> Planifier
            </Link>
            <button onClick={() => setEnEdition(cle(l))} title="Corriger la période" className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700">
              <Pencil className="h-3.5 w-3.5" />
            </button>
          </span>,
        ])}
        valeurs={filtrees.map((l) => [periode(l), LIBELLE_ETAT[l.etat], null, null, null, null, null, null])}
        vide="Aucune visite à planifier pour cette année."
      />
    </div>
  );
}
