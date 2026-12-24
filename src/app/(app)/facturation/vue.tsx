"use client";

import { useMemo, useState, useTransition, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Tableur, type ColonneTableur } from "@/components/tableur";
import { useFiltreClientSite } from "@/components/filtre-client-site";
import { useChampManquant } from "@/components/champ-manquant";
import { cleMois, type LigneCa } from "@/lib/facturation/ca-facturable";
import { formaterDate } from "@/lib/format";
import { dansLeRegistre } from "@/lib/facturation/registre";
import { annulerFacture, marquerFacture } from "./actions";

const eur = (v: number) => `${v.toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`;

const libelleType = (l: LigneCa) => (l.type === "devis" ? "Devis" : l.contrat ? "Contrat" : "BI hors devis");

export function VueFacturation({
  lignes: toutes,
  mode,
  aujourdhui,
}: {
  lignes: LigneCa[];
  mode: "a-facturer" | "factures";
  aujourdhui: string;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const { signaler, fenetre } = useChampManquant();
  const [enSaisie, setEnSaisie] = useState<LigneCa[] | null>(null);
  const [coches, setCoches] = useState<string[]>([]);
  const cle = (l: LigneCa) => `${l.type}:${l.id}`;
  const [numero, setNumero] = useState("");
  const [date, setDate] = useState(aujourdhui);
  const [erreur, setErreur] = useState<string | null>(null);
  const [avecRetenue, setAvecRetenue] = useState(false);
  const [numeroAttribue, setNumeroAttribue] = useState<{ numero: string; objets: string; factureId?: string; avertissement?: string } | null>(null);
  const [joindreAnnexes, setJoindreAnnexes] = useState(true);
  const [joindreReleves, setJoindreReleves] = useState(false);
  const automatique = dansLeRegistre(date);

  const triees = useMemo(
    () =>
      toutes
        .slice()
        .sort((a, b) =>
          mode === "a-facturer"
            ? cleMois(a.mois).localeCompare(cleMois(b.mois)) || a.numero.localeCompare(b.numero)
            : b.factureLe.localeCompare(a.factureLe) || b.factureNumero.localeCompare(a.factureNumero),
        ),
    [toutes, mode],
  );
  const { filtrees: lignes, bloc } = useFiltreClientSite(triees, (l) => ({ client: l.client, site: l.site }), `facturation-${mode}`);
  const total = lignes.reduce((t, l) => t + l.montant, 0);
  const totalGeneral = toutes.reduce((t, l) => t + l.montant, 0);

  const selection = toutes.filter((l) => coches.includes(cle(l)));
  const totalSelection = selection.reduce((t, l) => t + l.montant, 0);

  function cocher(l: LigneCa) {
    const c = cle(l);
    if (coches.includes(c)) return setCoches(coches.filter((x) => x !== c));
    if (selection.length > 0 && selection[0].client !== l.client) {
      return signaler("Une facture groupée = un seul client", null, {
        detail: `Tu as déjà coché des BI de « ${selection[0].client} ». ${l.numero} est chez « ${l.client} ».`,
      });
    }
    setCoches([...coches, c]);
  }

  function ouvrir(l: LigneCa[]) {
    setEnSaisie(l);
    setNumero("");
    setDate(aujourdhui);
    setErreur(null);
    setAvecRetenue(false);
    setJoindreAnnexes(true);
    setJoindreReleves(false);
  }

  function valider() {
    if (!enSaisie) return;
    if (!date) return signaler("Saisis la date de la facture", "facture-date");
    if (!automatique && !numero.trim()) return signaler("Saisis le n° de facture", "facture-numero");
    const l = enSaisie;
    startTransition(async () => {
      const r = await marquerFacture(l.map((x) => ({ type: x.type, id: x.id })), automatique ? "" : numero, date, automatique && avecRetenue, {
        annexes: joindreAnnexes,
        releves: joindreReleves && l.some((x) => x.contrat),
      });
      if (!r.ok) return setErreur(r.erreur);
      setNumeroAttribue(
        automatique && r.numero ? { numero: r.numero, objets: l.map(cle).join(","), factureId: r.factureId, avertissement: r.avertissement } : null,
      );
      setEnSaisie(null);
      setCoches([]);
      router.refresh();
    });
  }

  function remettre(l: LigneCa) {
    if (!window.confirm(`Remettre ${l.numero} dans « À facturer » ? Le n° de facture ${l.factureNumero} sera retiré.`)) return;
    startTransition(async () => {
      const r = await annulerFacture(l.type, l.id);
      if (!r.ok) return setErreur(r.erreur);
      router.refresh();
    });
  }

  const colonnes: ColonneTableur[] = [
    ...(mode === "a-facturer" ? [{ titre: "", largeur: "3%" }] : []),
    { titre: "Type", largeur: "9%" },
    { titre: "Mois facturation", largeur: "9%" },
    { titre: "N°", largeur: "13%" },
    { titre: "Client", largeur: "14%" },
    { titre: "Site", largeur: "13%" },
    { titre: "Libellé", largeur: mode === "factures" ? "12%" : "20%", retourLigne: true },
    { titre: "Montant HT", largeur: "9%", droite: true },
    ...(mode === "factures"
      ? [
          { titre: "N° facture", largeur: "9%" },
          { titre: "Date facture", largeur: "8%" },
        ]
      : []),
    { titre: "", largeur: "13%" },
  ];

  const decalage = mode === "a-facturer" ? 1 : 0;
  const pluriel = (n: number) => `${n} ligne${n > 1 ? "s" : ""}`;

  function piedSelon(affichees: number[]) {
    const pied: ReactNode[] = Array(colonnes.length).fill("");
    if (decalage) pied[0] = undefined;
    const sousTotal = affichees.reduce((t, i) => t + lignes[i].montant, 0);
    const filtre = affichees.length !== toutes.length;
    pied[decalage] = filtre ? (
      <span key="libelle" className="block leading-tight">
        Sous-total ({pluriel(affichees.length)})
        <span className="block text-xs font-medium text-slate-500">Total général ({pluriel(toutes.length)})</span>
      </span>
    ) : (
      `Total (${pluriel(toutes.length)})`
    );
    pied[decalage + 6] = filtre ? (
      <span key="montant" className="block leading-tight">
        {eur(sousTotal)}
        <span className="block text-xs font-medium text-slate-500">{eur(totalGeneral)}</span>
      </span>
    ) : (
      eur(totalGeneral)
    );
    return pied;
  }

  return (
    <div>
      {fenetre}
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="mb-1 text-2xl font-bold tracking-tight text-slate-900">{mode === "a-facturer" ? "À facturer" : "Facturés"}</h1>
          <p className="text-sm text-slate-500">
            {mode === "a-facturer"
              ? "Devis passés « Facturable » et BI hors devis classés « À facturer », pas encore facturés."
              : "Devis et BI dont la facture a été faite."}
          </p>
        </div>
        <p className="rounded-xl bg-white px-4 py-2 text-sm font-bold text-slate-900 shadow-sm">
          {lignes.length} ligne{lignes.length > 1 ? "s" : ""} · {eur(total)} HT
        </p>
      </div>
      {bloc}
      {mode === "a-facturer" && selection.length > 0 && (
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-brand-green/40 bg-brand-green/10 px-4 py-2.5">
          <p className="text-sm text-slate-800">
            <span className="font-bold">
              {selection.length} BI coché{selection.length > 1 ? "s" : ""}
            </span>{" "}
            · {selection[0].client} · {eur(totalSelection)} HT
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <button onClick={() => setCoches([])} className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50">
              Tout décocher
            </button>
            <Link
              href={`/facturation/preparer?objets=${encodeURIComponent(selection.map(cle).join(","))}`}
              className="rounded-lg bg-brand-green px-3 py-1.5 text-xs font-semibold text-white hover:bg-brand-green-dark"
            >
              {selection.length > 1 ? `Préparer la facture groupée (${selection.length} BI)` : "Préparer la facture"}
            </Link>
            <button onClick={() => ouvrir(selection)} className="rounded-lg bg-orange-500 px-3 py-1.5 text-xs font-semibold text-white hover:bg-orange-600">
              Facturé ({selection.length})
            </button>
          </div>
        </div>
      )}
      {numeroAttribue && (
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-green-200 bg-green-50 px-4 py-2.5 text-sm text-green-800">
          <span>
            Facture enregistrée sous le n° <span className="font-bold">{numeroAttribue.numero}</span>.
          </span>
          <span className="flex items-center gap-3">
            {numeroAttribue.factureId && (
              <a href={`/facturation/encaissements/pdf?id=${numeroAttribue.factureId}`} target="_blank" rel="noreferrer" className="font-semibold underline">
                Facture PDF
              </a>
            )}
            <Link href={`/facturation/preparer?objets=${encodeURIComponent(numeroAttribue.objets)}`} className="font-semibold underline">
              Préparer la facture (Excel avec le n°)
            </Link>
            <Link href="/facturation/encaissements" className="font-semibold underline">
              Suivi Encaissement
            </Link>
            <button onClick={() => setNumeroAttribue(null)} className="font-semibold text-green-700 hover:text-green-900">
              ✕
            </button>
          </span>
          {numeroAttribue.avertissement && <p className="w-full text-amber-800">{numeroAttribue.avertissement}</p>}
        </div>
      )}
      {erreur && !enSaisie && <p className="mb-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{erreur}</p>}
      <Tableur
        colonnes={colonnes}
        lignes={lignes.map((l) => [
          ...(mode === "a-facturer"
            ? [
                l.type === "bi" ? (
                  <input
                    key="coche"
                    type="checkbox"
                    checked={coches.includes(cle(l))}
                    onChange={() => cocher(l)}
                    title="Cocher pour une facture groupée"
                    className="h-4 w-4 cursor-pointer accent-brand-green"
                  />
                ) : (
                  <span key="coche" />
                ),
              ]
            : []),
          <span
            key="type"
            className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${l.type === "devis" ? "bg-amber-100 text-amber-700" : l.contrat ? "bg-teal-100 text-teal-700" : "bg-violet-100 text-violet-700"}`}
          >
            {libelleType(l)}
          </span>,
          l.mois,
          <Link key="numero" href={l.href} className="font-bold text-slate-900 hover:underline">
            {l.numero}
          </Link>,
          l.client,
          l.site,
          l.libelle,
          l.partiel ? (
            <span key="montant" className="whitespace-nowrap">
              {eur(l.montant)} <span className="rounded-full bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800">Partiel</span>
            </span>
          ) : (
            eur(l.montant)
          ),
          ...(mode === "factures" ? [l.factureNumero, formaterDate(l.factureLe)] : []),
          mode === "a-facturer" ? (
            <div key="action" className="flex flex-nowrap items-center justify-end gap-1.5">
              <Link
                href={`/facturation/preparer?objets=${encodeURIComponent(cle(l))}`}
                className="whitespace-nowrap rounded-lg bg-brand-green px-3 py-1.5 text-xs font-semibold text-white hover:bg-brand-green-dark"
              >
                Préparer
              </Link>
              <button
                onClick={() => ouvrir([l])}
                className="whitespace-nowrap rounded-lg bg-orange-500 px-3 py-1.5 text-xs font-semibold text-white hover:bg-orange-600"
              >
                Facturé
              </button>
            </div>
          ) : (
            <div key="action" className="flex flex-nowrap items-center justify-end gap-1.5">
              {dansLeRegistre(l.factureLe) && (
                <a
                  href={`/facturation/encaissements/pdf?numero=${encodeURIComponent(l.factureNumero)}`}
                  target="_blank"
                  rel="noreferrer"
                  className="whitespace-nowrap rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-100"
                >
                  PDF
                </a>
              )}
              <Link
                href={`/facturation/preparer?objets=${encodeURIComponent(cle(l))}`}
                className="whitespace-nowrap rounded-lg bg-brand-green px-3 py-1.5 text-xs font-semibold text-white hover:bg-brand-green-dark"
              >
                Préparer
              </Link>
              <button
                onClick={() => remettre(l)}
                disabled={pending}
                className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50"
              >
                Annuler
              </button>
            </div>
          ),
        ])}
        valeurs={lignes.map((l) => [
          ...(mode === "a-facturer" ? [undefined] : []),
          libelleType(l),
          l.mois,
          l.numero,
          l.client,
          l.site,
          l.libelle,
          eur(l.montant),
          ...(mode === "factures" ? [l.factureNumero, formaterDate(l.factureLe)] : []),
          undefined,
        ])}
        piedSelon={piedSelon}
        vide={mode === "a-facturer" ? "Rien à facturer" : "Aucune facture enregistrée"}
      />

      {enSaisie && (
        <div className="fixed inset-0 z-40 flex items-end justify-center bg-slate-900/40 sm:items-center" onClick={() => !pending && setEnSaisie(null)}>
          <div className="w-full max-w-md rounded-t-2xl bg-white p-5 shadow-xl sm:rounded-2xl" onClick={(e) => e.stopPropagation()}>
            <p className="text-lg font-bold text-slate-900">Facture faite</p>
            <p className="mb-4 text-sm text-slate-500">
              {enSaisie.length > 1
                ? `${enSaisie.length} BI (${enSaisie.map((x) => x.numero).join(", ")}) · ${enSaisie[0].client}`
                : `${libelleType(enSaisie[0])} ${enSaisie[0].numero} · ${[enSaisie[0].client, enSaisie[0].site].filter(Boolean).join(" — ")}`}{" "}
              · {eur(enSaisie.reduce((t, x) => t + x.montant, 0))} HT
            </p>
            <label className="mb-1 block text-xs font-medium text-slate-600">Date de la facture</label>
            <input
              id="facture-date"
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="mb-3 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            />
            {automatique ? (
              <>
                <p className="mb-3 rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-600">
                  Le n° de facture est donné par l&apos;appli à l&apos;enregistrement (F-AA-chrono-pôle-n° affaire). La facture part dans le Suivi Encaissement.
                </p>
                <label className="mb-3 flex items-center gap-2 text-sm text-slate-700">
                  <input type="checkbox" checked={avecRetenue} onChange={(e) => setAvecRetenue(e.target.checked)} className="h-4 w-4 accent-brand-green" />
                  Retenue de garantie 5 %
                </label>
                <label className="mb-2 flex items-center gap-2 text-sm text-slate-700">
                  <input type="checkbox" checked={joindreAnnexes} onChange={(e) => setJoindreAnnexes(e.target.checked)} className="h-4 w-4 accent-brand-green" />
                  Joindre les pièces au PDF (BI, commande client)
                </label>
                {enSaisie.some((x) => x.contrat) && (
                  <label className="mb-3 flex items-center gap-2 text-sm text-slate-700">
                    <input type="checkbox" checked={joindreReleves} onChange={(e) => setJoindreReleves(e.target.checked)} className="h-4 w-4 accent-brand-green" />
                    Joindre les relevés des techniciens
                  </label>
                )}
              </>
            ) : (
              <>
                <label className="mb-1 block text-xs font-medium text-slate-600">N° de facture</label>
                <input
                  id="facture-numero"
                  value={numero}
                  onChange={(e) => setNumero(e.target.value)}
                  autoFocus
                  className="mb-3 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                />
              </>
            )}
            {erreur && <p className="mb-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{erreur}</p>}
            <div className="flex justify-end gap-2">
              <button
                onClick={() => setEnSaisie(null)}
                disabled={pending}
                className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50"
              >
                Annuler
              </button>
              <button
                onClick={valider}
                disabled={pending}
                className="rounded-lg bg-brand-green px-4 py-2 text-sm font-semibold text-white hover:bg-brand-green-dark disabled:opacity-60"
              >
                {pending ? "Enregistrement..." : "Enregistrer"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
