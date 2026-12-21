"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowDown, ArrowLeft, ArrowUp, Download, FileText, Plus, RotateCcw, Save, X } from "lucide-react";
import { useChampManquant } from "@/components/champ-manquant";
import { formaterDate } from "@/lib/format";
import type { LigneCa } from "@/lib/facturation/ca-facturable";
import {
  LIGNES_MAX_FACTURE,
  montantLigneFacture,
  totauxFacture,
  type FacturePreparee,
  type LigneFacture,
} from "@/lib/facturation/facture-preparee";
import { enregistrerFacturePreparee, repartirDesDonnees } from "./actions";

const eur = (v: number) => `${v.toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`;
const CHAMP = "w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-sm outline-none focus:border-brand-green focus:ring-2 focus:ring-brand-green/20";
const ETIQUETTE = "mb-1 block text-xs font-medium text-slate-500";

export function FormulaireFacture({
  objets,
  initiale,
  modifiee,
  lignes: lignesCa,
  cerfas,
}: {
  objets: string;
  initiale: FacturePreparee;
  modifiee: { par: string; le: string } | null;
  lignes: LigneCa[];
  cerfas: { id: string; numero: string; equipement: string; envoyeLe: string | null; envoyeA: string; bi: string }[];
}) {
  const router = useRouter();
  const [f, setF] = useState<FacturePreparee>(initiale);
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState<{ ok: boolean; texte: string } | null>(null);
  const { signaler, fenetre } = useChampManquant();
  const factureDeBi = !objets.startsWith("devis:");
  const [avecReleves, setAvecReleves] = useState(true);
  const [cerfasCoches, setCerfasCoches] = useState<Set<string>>(new Set(cerfas.filter((c) => !c.envoyeLe).map((c) => c.id)));

  const maj = <K extends keyof FacturePreparee>(cle: K, valeur: FacturePreparee[K]) => setF((x) => ({ ...x, [cle]: valeur }));
  const majTableau = (cle: "adresse" | "references", i: number, v: string) =>
    setF((x) => ({ ...x, [cle]: x[cle].map((a, j) => (j === i ? v : a)) }));
  const majLigne = (i: number, champ: keyof LigneFacture, v: string) =>
    setF((x) => ({ ...x, lignes: x.lignes.map((l, j) => (j === i ? { ...l, [champ]: v } : l)) }));
  const deplacer = (i: number, sens: -1 | 1) =>
    setF((x) => {
      const j = i + sens;
      if (j < 0 || j >= x.lignes.length) return x;
      const lignes = [...x.lignes];
      [lignes[i], lignes[j]] = [lignes[j], lignes[i]];
      return { ...x, lignes };
    });

  const totaux = totauxFacture(f.lignes);
  const attendu = Math.round(lignesCa.reduce((t, l) => t + l.montant, 0) * 100) / 100;
  const ecart = lignesCa.length ? Math.round((totaux.ht - attendu) * 100) / 100 : 0;
  const premiere = lignesCa[0];

  function nettoyee(): FacturePreparee {
    return { ...f, lignes: f.lignes.filter((l) => l.designation.trim() || l.quantite.trim() || l.pu.trim()) };
  }

  function enregistrer(ensuite?: () => void) {
    const propre = nettoyee();
    if (propre.lignes.length > LIGNES_MAX_FACTURE) {
      signaler(
        `Trop de lignes : ${propre.lignes.length} pour ${LIGNES_MAX_FACTURE} places`,
        "facture-lignes",
        { detail: `Le modèle de facture a ${LIGNES_MAX_FACTURE} lignes. Regroupe ou supprime des lignes.` },
      );
      return;
    }
    startTransition(async () => {
      const r = await enregistrerFacturePreparee(objets, propre);
      if (!r.ok) return setMessage({ ok: false, texte: r.erreur });
      setF(propre);
      setMessage({
        ok: true,
        texte: `Enregistré à ${new Date().toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit", timeZone: "Indian/Reunion" })}`,
      });
      ensuite?.();
    });
  }

  function telecharger() {
    enregistrer(() => {
      const lien = document.createElement("a");
      lien.href = `/facturation/preparer/excel?objets=${encodeURIComponent(objets)}`;
      lien.click();
    });
  }

  function telechargerPdf() {
    setMessage(null);
    startTransition(async () => {
      const reponse = await fetch(`/facturation/preparer/pdf?objets=${encodeURIComponent(objets)}${factureDeBi && avecReleves ? "&releves=1" : ""}${factureDeBi && cerfasCoches.size ? `&cerfas=${[...cerfasCoches].join(",")}` : ""}`);
      if (!reponse.ok) return setMessage({ ok: false, texte: "Le PDF joint n'a pas pu être produit." });
      const manquants = JSON.parse(decodeURIComponent(reponse.headers.get("X-Manquants") ?? "%5B%5D")) as string[];
      const url = URL.createObjectURL(await reponse.blob());
      const lien = document.createElement("a");
      lien.href = url;
      lien.download = f.nomFichier.replace(/\.xlsx$/i, "") + "-PJ.pdf";
      lien.click();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
      if (manquants.length) signaler("PDF produit, mais il manque des pièces", null, { detail: manquants.join(" · ") });
    });
  }

  function repartir() {
    if (!window.confirm("Repartir des données de l'appli ? Tes modifications sur cette facture seront perdues.")) return;
    startTransition(async () => {
      const r = await repartirDesDonnees(objets);
      if (!r.ok) return setMessage({ ok: false, texte: r.erreur });
      setMessage(null);
      router.refresh();
    });
  }

  return (
    <div>
      {fenetre}
      <Link
        href="/facturation"
        className="mb-4 inline-flex items-center gap-1.5 rounded-lg bg-white px-3 py-1.5 text-sm font-semibold text-slate-600 shadow-sm hover:bg-slate-50"
      >
        <ArrowLeft className="h-4 w-4" strokeWidth={2.5} />
        À facturer
      </Link>

      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="mb-1 text-2xl font-bold tracking-tight text-slate-900">
            {lignesCa.length > 1 ? `Préparer une facture groupée (${lignesCa.length} BI)` : "Préparer la facture"}
          </h1>
          <p className="text-base font-medium text-blue-900">
            {lignesCa.map((l, i) => (
              <span key={l.id}>
                {i > 0 ? ", " : ""}
                <Link href={l.href} className="font-bold text-blue-800 hover:underline">
                  {l.numero}
                </Link>
              </span>
            ))}
            {premiere ? ` · ${premiere.client}` : ""}
            {modifiee
              ? ` · modifiée par ${modifiee.par} le ${new Date(modifiee.le).toLocaleString("fr-FR", { timeZone: "Indian/Reunion", dateStyle: "short", timeStyle: "short" })}`
              : " · reprise des données de l'appli"}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={repartir}
            disabled={pending || !modifiee}
            title="Effacer les modifications et reprendre les données de l'appli"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-40"
          >
            <RotateCcw className="h-4 w-4" /> Repartir de l&apos;appli
          </button>
          <button
            onClick={() => enregistrer()}
            disabled={pending}
            className="inline-flex items-center gap-1.5 rounded-lg border border-brand-green bg-white px-3 py-2 text-sm font-semibold text-brand-green-dark hover:bg-brand-green/10 disabled:opacity-60"
          >
            <Save className="h-4 w-4" /> Enregistrer
          </button>
          <button
            onClick={telecharger}
            disabled={pending}
            className="inline-flex items-center gap-1.5 rounded-lg bg-brand-green px-4 py-2 text-sm font-semibold text-white hover:bg-brand-green-dark disabled:opacity-60"
          >
            <Download className="h-4 w-4" /> Télécharger l&apos;Excel
          </button>
          {factureDeBi && (
            <label className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-700">
              <input type="checkbox" checked={avecReleves} onChange={(e) => setAvecReleves(e.target.checked)} className="h-4 w-4 accent-brand-green" />
              Joindre les relevés
            </label>
          )}

          <button
            onClick={telechargerPdf}
            disabled={pending}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-800 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-900 disabled:opacity-60"
          >
            <FileText className="h-4 w-4" /> Télécharger le PDF joint
          </button>
        </div>
      </div>
      {factureDeBi && cerfas.length > 0 && (
        <div className="mb-3 rounded-2xl bg-white p-3 shadow-sm">
          <p className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-500">CERFA à joindre au PDF</p>
          <ul className="space-y-1.5">
            {cerfas.map((c) => (
              <li key={c.id}>
                <label className="flex flex-wrap items-center gap-2 text-sm text-slate-700">
                  <input
                    type="checkbox"
                    checked={cerfasCoches.has(c.id)}
                    onChange={() =>
                      setCerfasCoches((prev) => {
                        const suivant = new Set(prev);
                        if (suivant.has(c.id)) suivant.delete(c.id);
                        else suivant.add(c.id);
                        return suivant;
                      })
                    }
                    className="h-4 w-4 accent-brand-green"
                  />
                  <span className="font-semibold">{c.numero}</span>
                  {c.equipement && <span className="text-slate-500">– {c.equipement}</span>}
                  {cerfas.some((x) => x.bi !== c.bi) && <span className="text-xs text-slate-400">({c.bi})</span>}
                  {c.envoyeLe ? (
                    <span className="rounded-full bg-green-100 px-2 py-0.5 text-[11px] font-semibold text-green-700">
                      Déjà envoyé le {formaterDate(c.envoyeLe)}
                      {c.envoyeA ? ` à ${c.envoyeA}` : ""}
                    </span>
                  ) : (
                    <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-500">Pas encore envoyé</span>
                  )}
                </label>
              </li>
            ))}
          </ul>
        </div>
      )}
      {message && (
        <p className={`mb-3 rounded-lg px-3 py-2 text-sm ${message.ok ? "bg-green-50 text-green-700" : "bg-red-50 text-red-700"}`}>{message.texte}</p>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="rounded-2xl bg-white p-4 shadow-sm">
          <p className="mb-3 text-xs font-bold uppercase tracking-wide text-slate-500">En-tête</p>
          <div className="grid grid-cols-2 gap-3">
            {(
              [
                ["numeroClient", "N° Client"],
                ["contrat", "Contrat"],
                ["numeroBi", "N° BI"],
                ["devis", "Devis"],
                ["ordreService", "Ordre service"],
                ["tel", "Tél"],
              ] as const
            ).map(([cle, libelle]) => (
              <div key={cle}>
                <label className={ETIQUETTE}>{libelle}</label>
                <input value={f[cle]} onChange={(e) => maj(cle, e.target.value)} className={CHAMP} />
              </div>
            ))}
            <div>
              <label className={ETIQUETTE}>Date</label>
              <input type="date" value={f.date} onChange={(e) => maj("date", e.target.value)} className={CHAMP} />
            </div>
            <div>
              <label className={ETIQUETTE}>Règlement</label>
              <input value={f.reglement} onChange={(e) => maj("reglement", e.target.value)} className={CHAMP} />
            </div>
          </div>
        </section>

        <section className="rounded-2xl bg-white p-4 shadow-sm">
          <p className="mb-3 text-xs font-bold uppercase tracking-wide text-slate-500">Adresse de facturation</p>
          <div className="space-y-2">
            {f.adresse.map((l, i) => (
              <input key={i} value={l} onChange={(e) => majTableau("adresse", i, e.target.value)} className={`${CHAMP} ${i === 0 ? "font-bold" : ""}`} />
            ))}
          </div>
        </section>
      </div>

      <section className="mt-4 rounded-2xl bg-white p-4 shadow-sm">
        <p className="mb-3 text-xs font-bold uppercase tracking-wide text-slate-500">Objet</p>
        <label className={ETIQUETTE}>Titre (en gras jusqu&apos;au premier « - »)</label>
        <input value={f.titre} onChange={(e) => maj("titre", e.target.value)} className={`${CHAMP} mb-3`} />
        <label className={ETIQUETTE}>Références</label>
        <div className="space-y-2">
          {f.references.map((r, i) => (
            <input key={i} value={r} onChange={(e) => majTableau("references", i, e.target.value)} className={`${CHAMP} ${i === 0 ? "font-bold italic" : ""}`} />
          ))}
        </div>
      </section>

      <section id="facture-lignes" className="mt-4 rounded-2xl bg-white p-4 shadow-sm">
        <div className="mb-3 flex items-center justify-between">
          <p className="text-xs font-bold uppercase tracking-wide text-slate-500">
            Lignes ({f.lignes.length}/{LIGNES_MAX_FACTURE})
          </p>
          <button
            onClick={() => setF((x) => ({ ...x, lignes: [...x.lignes, { quantite: "", designation: "", pu: "" }] }))}
            className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-200"
          >
            <Plus className="h-3.5 w-3.5" /> Ajouter une ligne
          </button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-sm">
            <thead>
              <tr className="text-left text-xs text-slate-500">
                <th className="w-20 pb-1 font-medium">Qté</th>
                <th className="pb-1 font-medium">Description</th>
                <th className="w-28 pb-1 text-right font-medium">Prix unitaire</th>
                <th className="w-28 pb-1 text-right font-medium">Total</th>
                <th className="w-24" />
              </tr>
            </thead>
            <tbody>
              {f.lignes.map((l, i) => {
                const total = montantLigneFacture(l);
                return (
                  <tr key={i} className={i >= LIGNES_MAX_FACTURE ? "bg-red-50" : ""}>
                    <td className="py-1 pr-2">
                      <input value={l.quantite} onChange={(e) => majLigne(i, "quantite", e.target.value)} className={`${CHAMP} text-right`} />
                    </td>
                    <td className="py-1 pr-2">
                      <input value={l.designation} onChange={(e) => majLigne(i, "designation", e.target.value)} className={CHAMP} />
                    </td>
                    <td className="py-1 pr-2">
                      <input value={l.pu} onChange={(e) => majLigne(i, "pu", e.target.value)} className={`${CHAMP} text-right`} />
                    </td>
                    <td className="py-1 pr-2 text-right font-semibold text-slate-800">{total !== null ? eur(total) : ""}</td>
                    <td className="py-1">
                      <div className="flex justify-end gap-1">
                        <button onClick={() => deplacer(i, -1)} disabled={i === 0} title="Monter" className="rounded p-1 text-slate-400 hover:bg-slate-100 disabled:opacity-30">
                          <ArrowUp className="h-4 w-4" />
                        </button>
                        <button onClick={() => deplacer(i, 1)} disabled={i === f.lignes.length - 1} title="Descendre" className="rounded p-1 text-slate-400 hover:bg-slate-100 disabled:opacity-30">
                          <ArrowDown className="h-4 w-4" />
                        </button>
                        <button
                          onClick={() => setF((x) => ({ ...x, lignes: x.lignes.filter((_, j) => j !== i) }))}
                          title="Supprimer la ligne"
                          className="rounded p-1 text-red-400 hover:bg-red-50"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="mt-4 flex flex-col items-end gap-1 text-sm">
          <p>
            Sous-total H.T. : <span className="font-bold">{eur(totaux.ht)}</span>
          </p>
          <p>
            TVA 8,50 % : <span className="font-semibold">{eur(totaux.tva)}</span>
          </p>
          <p className="text-base">
            Total T.T.C. : <span className="font-bold">{eur(totaux.ttc)}</span>
          </p>
          {lignesCa.length > 0 && Math.abs(ecart) >= 0.01 && (
            <p className="mt-1 rounded-lg bg-amber-50 px-3 py-1.5 text-amber-800">
              Montant dans « À facturer » : {eur(attendu)} HT — écart de {eur(ecart)}
            </p>
          )}
        </div>
      </section>
    </div>
  );
}
