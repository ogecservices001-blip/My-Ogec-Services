"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { FichierDevisFournisseur } from "@/lib/devis/devis-fournisseurs";
import { ajouterBiPapier, supprimerBiPapier } from "./bi-papier-actions";
import { ListeDevisFournisseurs, ouvrirFichier } from "./devis-fournisseurs";

const ACCEPTE = "application/pdf,image/jpeg,image/png,image/webp";

export function BlocBiPapier({ devisId, fichiersInitiaux }: { devisId: string; fichiersInitiaux: FichierDevisFournisseur[] }) {
  const router = useRouter();
  const [fichiers, setFichiers] = useState(fichiersInitiaux);
  const [choisis, setChoisis] = useState<File[]>([]);
  const [date, setDate] = useState("");
  const [erreur, setErreur] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const champ = useRef<HTMLInputElement>(null);
  const champDate = useRef<HTMLInputElement>(null);

  function enregistrer() {
    setErreur(null);
    setMessage(null);
    if (choisis.length === 0) {
      setErreur("Choisis le fichier du BI papier (PDF, JPG ou PNG).");
      champ.current?.focus();
      return;
    }
    if (!date) {
      setErreur("Indique la date d'intervention du BI papier.");
      champDate.current?.focus();
      return;
    }
    const formData = new FormData();
    formData.append("date", date);
    for (const f of choisis) formData.append("fichiers", f);
    startTransition(async () => {
      const res = await ajouterBiPapier(devisId, formData);
      if (!res.ok) {
        setErreur(res.erreur);
        return;
      }
      setFichiers(res.fichiers ?? []);
      setChoisis([]);
      setDate("");
      if (champ.current) champ.current.value = "";
      setMessage(`BI papier enregistré — ${res.reference}.`);
      router.refresh();
    });
  }

  function supprimer(f: FichierDevisFournisseur) {
    if (!window.confirm(`Retirer « ${f.nom} » de ce devis ?`)) return;
    setErreur(null);
    setMessage(null);
    startTransition(async () => {
      const res = await supprimerBiPapier(devisId, f.chemin);
      if (!res.ok) {
        setErreur(res.erreur);
        return;
      }
      setFichiers(res.fichiers ?? []);
    });
  }

  return (
    <div className="mt-3 border-t border-slate-100 pt-3">
      <p className="text-sm font-semibold text-slate-800">BI papier</p>
      {fichiers.length === 0 && <p className="mt-1 text-sm text-slate-400">Aucun BI papier joint.</p>}
      <ListeDevisFournisseurs fichiers={fichiers} onOuvrir={(c) => ouvrirFichier(c, setErreur)} onSupprimer={supprimer} pending={pending} />
      <div className="mt-3 space-y-2">
        <input
          ref={champ}
          type="file"
          multiple
          accept={ACCEPTE}
          onChange={(e) => {
            setChoisis(Array.from(e.target.files ?? []));
            setMessage(null);
          }}
          className="w-full text-sm text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-slate-100 file:px-3 file:py-1.5 file:text-sm file:font-semibold file:text-slate-700"
        />
        <label className="flex items-center gap-2 text-sm text-slate-700">
          Date d&apos;intervention
          <input
            ref={champDate}
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-sm text-slate-800"
          />
        </label>
        <button
          type="button"
          onClick={enregistrer}
          disabled={pending}
          className="rounded-lg bg-brand-green px-3 py-1.5 text-sm font-semibold text-white shadow-sm hover:bg-brand-green-dark disabled:opacity-60"
        >
          {pending ? "Enregistrement..." : "Joindre le BI papier"}
        </button>
      </div>
      {message && <p className="mt-2 rounded-lg bg-green-50 px-3 py-2 text-sm font-medium text-brand-green-dark">{message}</p>}
      {erreur && <p className="mt-2 text-sm text-red-600">{erreur}</p>}
    </div>
  );
}
