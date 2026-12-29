"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CalendarPlus, ChevronLeft, ChevronRight, Download, Pencil, Upload, Wand2 } from "lucide-react";
import { Tableur } from "@/components/tableur";
import { useFiltreClientSite } from "@/components/filtre-client-site";
import { LIBELLE_ORIGINE, MOIS, type EtatVisite, type LigneVisiteAPlanifier } from "@/lib/planning/visites-a-planifier";
import { enregistrerPeriodeVisite } from "./actions";
import { ModaleImportPeriodes } from "./modale-import";
import { ModaleLissage } from "./modale-lissage";
import { chargeParMois, QUALITE_EQUIPE_ENTRETIEN, SEMAINES_CONGES, type CapaciteAnnee } from "@/lib/planning/capacite";

const LIBELLE_ETAT: Record<EtatVisite, string> = { retard: "En retard", ce_mois: "À placer maintenant", a_venir: "À venir", commencee: "Commencée" };
const STYLE_ETAT: Record<EtatVisite, string> = {
  retard: "bg-red-100 text-red-700",
  ce_mois: "bg-amber-100 text-amber-800",
  a_venir: "bg-slate-100 text-slate-600",
  commencee: "bg-teal-100 text-teal-700",
};
const h = (n: number) => `${n.toLocaleString("fr-FR", { maximumFractionDigits: 2 })} h`;
const periode = (l: LigneVisiteAPlanifier) =>
  `${l.moisDebut === l.moisFin ? MOIS[l.moisDebut - 1] : `${MOIS[l.moisDebut - 1]} → ${MOIS[l.moisFin - 1]}`}${l.semaine ? ` · S${String(l.semaine).padStart(2, "0")}` : ""}`;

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
  const [semaine, setSemaine] = useState<number | null>(l.semaine);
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
      <select
        value={semaine ?? ""}
        onChange={(e) => setSemaine(e.target.value ? Number(e.target.value) : null)}
        title="Semaine prévue"
        className="rounded-lg border border-slate-200 px-1.5 py-1 text-xs"
      >
        <option value="">Sem. —</option>
        {Array.from({ length: 53 }, (_, i) => i + 1).map((n) => (
          <option key={n} value={n}>
            S{String(n).padStart(2, "0")}
          </option>
        ))}
      </select>
      <button
        disabled={pending}
        onClick={() =>
          start(async () => {
            const r = await enregistrerPeriodeVisite(l.siteId, l.annee, l.numero, l.total, debut, fin, semaine);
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

type Totaux = { visites: number; total: number; faites: number; placees: number; reste: number };

function totaux(lignes: LigneVisiteAPlanifier[]): Totaux {
  return lignes.reduce<Totaux>(
    (t, l) => {
      const placees = Math.min(l.heuresProgrammees, l.heures);
      return {
        visites: t.visites + 1,
        total: t.total + l.heures + l.heuresFaites,
        faites: t.faites + l.heuresFaites,
        placees: t.placees + placees,
        reste: t.reste + Math.max(0, l.heures - placees),
      };
    },
    { visites: 0, total: 0, faites: 0, placees: 0, reste: 0 },
  );
}

const MOIS_LONGS = ["Janvier", "Février", "Mars", "Avril", "Mai", "Juin", "Juillet", "Août", "Septembre", "Octobre", "Novembre", "Décembre"];
const hr = (n: number) => `${Math.round(n).toLocaleString("fr-FR")} h`;

function RecapHeures({ lignes, annee, capacite, filtre }: { lignes: LigneVisiteAPlanifier[]; annee: number; capacite: CapaciteAnnee; filtre: boolean }) {
  const [ouvert, setOuvert] = useState(true);
  const an = totaux(lignes);
  const charge = chargeParMois(lignes);
  const pct = an.total > 0 ? Math.round(((an.faites + an.placees) / an.total) * 100) : 0;
  const capNette = capacite.nette.reduce((t, x) => t + x, 0);
  const tuile = (titre: string, valeur: string, style: string) => (
    <div className={`rounded-xl px-4 py-3 ${style}`}>
      <p className="text-xs font-semibold uppercase tracking-wide opacity-70">{titre}</p>
      <p className="text-xl font-bold">{valeur}</p>
    </div>
  );
  const avecCapacite = !filtre && capacite.personnes > 0;
  return (
    <div className="rounded-2xl bg-white p-4 shadow-sm">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-base font-bold text-slate-900">
          Heures d&apos;entretien {annee} · {an.visites} visites · {pct} % faites ou placées
        </h2>
        <button onClick={() => setOuvert(!ouvert)} className="text-xs font-semibold text-slate-500 underline">
          {ouvert ? "Masquer le détail par mois" : "Voir le détail par mois"}
        </button>
      </div>
      <div className={`grid grid-cols-2 gap-2 ${avecCapacite ? "sm:grid-cols-5" : "sm:grid-cols-4"}`}>
        {tuile("À faire dans l'année", hr(an.total), "bg-slate-100 text-slate-800")}
        {tuile("Faites", hr(an.faites), "bg-teal-50 text-teal-800")}
        {tuile("Placées au planning", hr(an.placees), "bg-green-50 text-green-800")}
        {tuile("Reste à placer", hr(an.reste), "bg-amber-50 text-amber-800")}
        {avecCapacite &&
          tuile(
            `Capacité équipe (${Math.round((an.total / Math.max(1, capNette)) * 100)} % occupée)`,
            hr(capNette),
            an.total > capNette ? "bg-red-50 text-red-800" : "bg-blue-50 text-blue-800",
          )}
      </div>
      {ouvert && (
        <div className="mt-3 md:max-h-[calc(100vh-9rem)] overflow-auto">
          <table className="w-full min-w-[640px] text-sm">
            <thead className="sticky top-0 z-20 bg-white">
              <tr className="border-b border-slate-200 text-left text-xs uppercase tracking-wide text-slate-500">
                <th className="py-1.5 pr-2">Mois</th>
                {avecCapacite && <th className="py-1.5 pr-2 text-right">Capacité</th>}
                <th className="py-1.5 pr-2 text-right">Charge prévue</th>
                <th className="py-1.5 pr-2 text-right">dont faites</th>
                <th className="py-1.5 pr-2 text-right">dont placées</th>
                <th className="py-1.5 pr-2 text-right">dont à placer</th>
                {avecCapacite && <th className="py-1.5 text-right">Marge</th>}
              </tr>
            </thead>
            <tbody>
              {charge.map((c, i) => {
                const total = c.faites + c.placees + c.reste;
                const marge = capacite.nette[i] - total;
                return (
                  <tr key={i} className="border-b border-slate-100">
                    <td className="py-1.5 pr-2 font-medium text-slate-700">{MOIS_LONGS[i]}</td>
                    {avecCapacite && <td className="py-1.5 pr-2 text-right text-slate-500">{hr(capacite.nette[i])}</td>}
                    <td className="py-1.5 pr-2 text-right font-semibold text-slate-800">{total ? hr(total) : "–"}</td>
                    <td className="py-1.5 pr-2 text-right text-teal-700">{c.faites >= 0.5 ? hr(c.faites) : "–"}</td>
                    <td className="py-1.5 pr-2 text-right text-green-700">{c.placees >= 0.5 ? hr(c.placees) : "–"}</td>
                    <td className="py-1.5 pr-2 text-right text-amber-700">{c.reste >= 0.5 ? hr(c.reste) : "–"}</td>
                    {avecCapacite && (
                      <td className={`py-1.5 text-right font-bold ${marge < 0 ? "text-red-600" : "text-slate-400"}`}>
                        {marge < 0 ? `− ${hr(-marge)}` : `+ ${hr(marge)}`}
                      </td>
                    )}
                  </tr>
                );
              })}
              <tr className="font-bold text-slate-900">
                <td className="py-1.5 pr-2">Total {annee}</td>
                {avecCapacite && <td className="py-1.5 pr-2 text-right">{hr(capNette)}</td>}
                <td className="py-1.5 pr-2 text-right">{hr(an.total)}</td>
                <td className="py-1.5 pr-2 text-right">{hr(an.faites)}</td>
                <td className="py-1.5 pr-2 text-right">{hr(an.placees)}</td>
                <td className="py-1.5 pr-2 text-right">{hr(an.reste)}</td>
                {avecCapacite && (
                  <td className={`py-1.5 text-right ${capNette - an.total < 0 ? "text-red-600" : ""}`}>
                    {capNette - an.total < 0 ? `− ${hr(an.total - capNette)}` : `+ ${hr(capNette - an.total)}`}
                  </td>
                )}
              </tr>
            </tbody>
          </table>
          <p className="mt-1 text-xs text-slate-500">
            Heures Tech + Assistant du Référentiel. Charge rangée au mois réel : date du créneau, sinon semaine prévue, sinon répartie sur la fenêtre de la visite.
            {avecCapacite &&
              ` Capacité = ${capacite.personnes} ${QUALITE_EQUIPE_ENTRETIEN.toLowerCase()}s × journées types (7,5 h lun.-jeu., 5 h ven.), jours fériés et ${SEMAINES_CONGES} semaines de congés payés déduits ; ni dépannages, ni travaux, ni autres absences.`}
            {filtre && " Capacité masquée : un filtre Client | Site est actif."}
          </p>
        </div>
      )}
    </div>
  );
}

export function TableauVisites({ lignes, annee, aujourdhui, capacite }: { lignes: LigneVisiteAPlanifier[]; annee: number; aujourdhui: string; capacite: CapaciteAnnee }) {
  const [enEdition, setEnEdition] = useState<string | null>(null);
  const [importOuvert, setImportOuvert] = useState(false);
  const [lissageOuvert, setLissageOuvert] = useState(false);
  const { filtrees, bloc, client, site } = useFiltreClientSite(lignes, (l) => ({ client: l.client, site: l.site }), "visites-a-planifier");
  const aPlacer = filtrees.filter((l) => l.aPlanifier);
  const cle = (l: LigneVisiteAPlanifier) => `${l.siteId}|${l.total}|${l.numero}`;
  const totalHeures = aPlacer.reduce((t, l) => t + Math.max(0, l.heures - l.heuresProgrammees), 0);
  const nb = (e: EtatVisite) => aPlacer.filter((l) => l.etat === e).length;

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
        <div className="flex flex-wrap items-center gap-2 sm:ml-auto">
          <button
            onClick={() => setLissageOuvert(true)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-brand-green px-3 py-1.5 text-sm font-semibold text-white shadow-sm hover:bg-brand-green-dark"
          >
            <Wand2 className="h-4 w-4" strokeWidth={2.25} /> Proposer un lissage
          </button>
          <a
            href={`/planning/visites-a-planifier/export?${new URLSearchParams({ annee: String(annee), ...(site ? { site } : client ? { client } : {}) })}`}
            className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-semibold text-white shadow-sm bg-emerald-600 hover:bg-emerald-700"
          >
            <Download className="h-4 w-4" strokeWidth={2.25} /> Exporter
          </a>
          <button
            onClick={() => setImportOuvert(true)}
            className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-semibold text-white shadow-sm bg-cyan-600 hover:bg-cyan-700"
          >
            <Upload className="h-4 w-4" strokeWidth={2.25} /> Importer
          </button>
        </div>
      </div>
      {importOuvert && <ModaleImportPeriodes annee={annee} onClose={() => setImportOuvert(false)} />}
      {lissageOuvert && <ModaleLissage annee={annee} onClose={() => setLissageOuvert(false)} />}
      <p className="text-sm text-slate-500">
        {aPlacer.length} visite{aPlacer.length > 1 ? "s" : ""} à placer · <strong>{h(totalHeures)}</strong> à programmer ·{" "}
        <span className="font-semibold text-red-600">{nb("retard")} en retard</span> ·{" "}
        <span className="font-semibold text-amber-700">{nb("ce_mois")} à placer maintenant</span>. Visites ni faites ni entièrement
        programmées ; heures = Tech + Assistant du Référentiel.
      </p>
      {bloc}
      <RecapHeures lignes={filtrees} annee={annee} capacite={capacite} filtre={Boolean(client || site)} />
      <Tableur
        colonnes={[
          { titre: "Période / semaine", largeur: "170px" },
          { titre: "État", largeur: "150px" },
          { titre: "Client" },
          { titre: "Site", retourLigne: true },
          { titre: "Visite", largeur: "90px" },
          { titre: "À programmer", largeur: "120px", droite: true },
          { titre: "Origine de la période", largeur: "170px" },
          { titre: "", largeur: "180px" },
        ]}
        lignes={aPlacer.map((l) => [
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
        valeurs={aPlacer.map((l) => [periode(l), LIBELLE_ETAT[l.etat], null, null, null, null, null, null])}
        vide="Aucune visite à planifier pour cette année."
      />
    </div>
  );
}
