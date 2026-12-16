"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CalendarPlus, Loader2 } from "lucide-react";
import { useChampManquant } from "@/components/champ-manquant";
import { formaterDate } from "@/lib/format";
import { apercuDeclaration, declarerAbsence, type ConflitDeclaration, type DeclarationAbsence } from "./actions";

const CHAMP = "w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-rose-400 focus:outline-none";

export function DeclarationForm({ techniciens, motifs }: { techniciens: { id: string; nom: string; qualite: string }[]; motifs: { id: string; motif: string }[] }) {
  const router = useRouter();
  const { signaler, fenetre } = useChampManquant();
  const [enCours, demarrer] = useTransition();
  const [choisis, setChoisis] = useState<Set<string>>(new Set());
  const [motifId, setMotifId] = useState(motifs[0]?.id ?? "");
  const [debut, setDebut] = useState("");
  const [fin, setFin] = useState("");
  const [demiJournee, setDemiJournee] = useState(false);
  const [observation, setObservation] = useState("");
  const [apercu, setApercu] = useState<{ jours: string[]; conflits: ConflitDeclaration[] } | null>(null);
  const [message, setMessage] = useState("");

  const tous = techniciens.length > 0 && choisis.size === techniciens.length;
  const declaration = (): DeclarationAbsence => ({ technicienIds: [...choisis], motifId, debut, fin: fin || debut, demiJournee, observation });

  function basculer(id: string) {
    const s = new Set(choisis);
    if (s.has(id)) s.delete(id);
    else s.add(id);
    setChoisis(s);
    setApercu(null);
  }

  function verifier() {
    setMessage("");
    if (choisis.size === 0) return signaler("Choisis au moins un technicien", "abs-techniciens");
    if (!motifId) return signaler("Choisis le motif", "abs-motif");
    if (!debut) return signaler("Renseigne « Du »", "abs-debut");
    if (fin && fin < debut) return signaler("La date « Au » est avant la date « Du »", "abs-fin");
    demarrer(async () => {
      const r = await apercuDeclaration(declaration());
      if (!r.ok) return signaler(r.erreur);
      setApercu({ jours: r.jours, conflits: r.conflits });
    });
  }

  function valider(retirer: boolean) {
    demarrer(async () => {
      const r = await declarerAbsence(declaration(), retirer);
      if (!r.ok) return signaler("Déclaration impossible", null, { detail: r.erreur });
      setMessage(`Absence enregistrée : ${r.nb ?? 0} jour(s)-technicien posé(s) dans le planning.`);
      setApercu(null);
      setChoisis(new Set());
      setDebut("");
      setFin("");
      setDemiJournee(false);
      setObservation("");
      router.refresh();
    });
  }

  const conflitsCreneaux = apercu?.conflits.filter((c) => c.type === "creneau") ?? [];
  const conflitsDepannages = apercu?.conflits.filter((c) => c.type === "depannage") ?? [];
  const dejaAbsents = apercu?.conflits.filter((c) => c.type === "absence") ?? [];

  return (
    <div className="rounded-2xl bg-white p-4 shadow-sm">
      {fenetre}
      <div id="abs-techniciens" tabIndex={-1} className="mb-4">
        <div className="mb-2 flex items-center justify-between">
          <p className="text-sm font-semibold text-slate-700">Qui ?</p>
          <label className="flex items-center gap-1.5 text-sm font-semibold text-rose-700">
            <input
              type="checkbox"
              checked={tous}
              onChange={() => {
                setChoisis(tous ? new Set() : new Set(techniciens.map((t) => t.id)));
                setApercu(null);
              }}
            />
            Tous
          </label>
        </div>
        <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2 lg:grid-cols-4">
          {techniciens.map((t) => (
            <label
              key={t.id}
              className={`flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-2 text-sm transition ${choisis.has(t.id) ? "border-rose-300 bg-rose-50 text-rose-900" : "border-slate-200 text-slate-700 hover:bg-slate-50"}`}
            >
              <input type="checkbox" checked={choisis.has(t.id)} onChange={() => basculer(t.id)} />
              <span className="font-semibold">{t.nom}</span>
              {t.qualite && <span className="truncate text-xs text-slate-400">{t.qualite}</span>}
            </label>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <label htmlFor="abs-motif" className="mb-1 block text-sm font-semibold text-slate-700">
            Motif
          </label>
          <select id="abs-motif" className={CHAMP} value={motifId} onChange={(e) => (setMotifId(e.target.value), setApercu(null))}>
            {motifs.map((m) => (
              <option key={m.id} value={m.id}>
                {m.motif}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="abs-debut" className="mb-1 block text-sm font-semibold text-slate-700">
            Du
          </label>
          <input id="abs-debut" type="date" className={CHAMP} value={debut} onChange={(e) => (setDebut(e.target.value), setApercu(null))} />
        </div>
        <div>
          <label htmlFor="abs-fin" className="mb-1 block text-sm font-semibold text-slate-700">
            Au <span className="font-normal text-slate-400">(vide = un seul jour)</span>
          </label>
          <input id="abs-fin" type="date" className={CHAMP} value={fin} min={debut || undefined} onChange={(e) => (setFin(e.target.value), setApercu(null))} />
        </div>
        <div className="flex items-end">
          <label className="flex items-center gap-2 pb-2 text-sm text-slate-700">
            <input type="checkbox" checked={demiJournee} onChange={(e) => (setDemiJournee(e.target.checked), setApercu(null))} />
            Demi-journée
          </label>
        </div>
      </div>
      <div className="mt-3">
        <label htmlFor="abs-obs" className="mb-1 block text-sm font-semibold text-slate-700">
          Observation <span className="font-normal text-slate-400">(facultatif)</span>
        </label>
        <input id="abs-obs" className={CHAMP} value={observation} onChange={(e) => setObservation(e.target.value)} placeholder="Ex. : arrêt de travail reçu" />
      </div>

      {!apercu && (
        <div className="mt-4 flex justify-end">
          <button
            type="button"
            onClick={verifier}
            disabled={enCours}
            className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2 text-sm font-semibold text-rose-700 shadow-sm transition hover:bg-rose-100 disabled:opacity-60"
          >
            {enCours ? <Loader2 className="h-4 w-4 animate-spin" /> : <CalendarPlus className="h-4 w-4" />}
            Vérifier et déclarer
          </button>
        </div>
      )}

      {apercu && (
        <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm">
          <p className="font-semibold text-slate-800">
            {apercu.jours.length} jour(s) ouvré(s) : {formaterDate(apercu.jours[0])}
            {apercu.jours.length > 1 && ` → ${formaterDate(apercu.jours[apercu.jours.length - 1])}`} — {choisis.size} technicien(s)
            {demiJournee && " — demi-journées"}
          </p>
          {dejaAbsents.length > 0 && (
            <p className="mt-2 text-slate-600">Déjà absent certains jours : ces jours-là ne seront pas reposés ({dejaAbsents.map((c) => formaterDate(c.date)).join(", ")}).</p>
          )}
          {conflitsCreneaux.length > 0 && (
            <div className="mt-2 rounded-lg bg-amber-50 p-2 text-amber-900">
              <p className="font-semibold">Déjà programmé(s) sur ces jours :</p>
              <ul className="mt-1 list-disc pl-5">
                {conflitsCreneaux.map((c) => (
                  <li key={c.creneauId}>
                    {formaterDate(c.date)} — {c.libelle} ({c.techniciens.join(", ")})
                  </li>
                ))}
              </ul>
            </div>
          )}
          {conflitsDepannages.length > 0 && (
            <div className="mt-2 rounded-lg bg-amber-50 p-2 text-amber-900">
              <p className="font-semibold">Dépannage(s) prévu(s) à réaffecter à la main :</p>
              <ul className="mt-1 list-disc pl-5">
                {conflitsDepannages.map((c) => (
                  <li key={c.creneauId}>
                    {formaterDate(c.date)} — {c.libelle} ({c.techniciens.join(", ")})
                  </li>
                ))}
              </ul>
            </div>
          )}
          <div className="mt-3 flex flex-wrap justify-end gap-2">
            <button
              type="button"
              onClick={() => setApercu(null)}
              disabled={enCours}
              className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 shadow-sm transition hover:bg-slate-100"
            >
              Annuler
            </button>
            {conflitsCreneaux.length > 0 && (
              <button
                type="button"
                onClick={() => valider(false)}
                disabled={enCours}
                className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-2 text-sm font-semibold text-amber-800 shadow-sm transition hover:bg-amber-100"
              >
                Déclarer et garder les créneaux
              </button>
            )}
            <button
              type="button"
              onClick={() => valider(conflitsCreneaux.length > 0)}
              disabled={enCours}
              className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2 text-sm font-semibold text-rose-700 shadow-sm transition hover:bg-rose-100 disabled:opacity-60"
            >
              {enCours && <Loader2 className="h-4 w-4 animate-spin" />}
              {conflitsCreneaux.length > 0 ? "Déclarer et retirer des créneaux" : "Déclarer l'absence"}
            </button>
          </div>
        </div>
      )}
      {message && <p className="mt-3 rounded-xl bg-green-50 p-3 text-sm font-semibold text-green-800">{message}</p>}
    </div>
  );
}
