"use client";

import { useRef, useState, useTransition } from "react";
import { CheckCircle2, CircleAlert, FileText, Trash2 } from "lucide-react";
import { formaterDate } from "@/lib/format";
import type { FichierDevisFournisseur } from "@/lib/devis/devis-fournisseurs";
import { ajouterDevisFournisseurs, supprimerDevisFournisseur } from "./devis-fournisseurs-actions";
import { urlFichierCommandeClient } from "./commande-client-actions";

const ACCEPTE = "application/pdf,image/jpeg,image/png,image/webp";
const CHAMP_FICHIER =
  "w-full text-sm text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-slate-100 file:px-3 file:py-1.5 file:text-sm file:font-semibold file:text-slate-700";

export async function envoyerDevisFournisseurs(devisId: string, fichiers: File[]) {
  const formData = new FormData();
  for (const f of fichiers) formData.append("fichiers", f);
  return ajouterDevisFournisseurs(devisId, formData);
}

function ouvrirFichier(chemin: string, onErreur: (m: string) => void) {
  const onglet = window.open("", "_blank");
  urlFichierCommandeClient(chemin).then((url) => {
    if (url && onglet) onglet.location.href = url;
    else {
      onglet?.close();
      onErreur("Impossible d'ouvrir le fichier.");
    }
  });
}

function EnAttente({ fichiers, texte }: { fichiers: File[]; texte: string }) {
  if (fichiers.length === 0) return null;
  return (
    <div className="mt-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900">
      <p className="flex items-center gap-1.5 font-semibold">
        <CircleAlert className="h-4 w-4 shrink-0" strokeWidth={2.25} />
        {texte}
      </p>
      <ul className="mt-1 space-y-0.5 pl-6 text-xs">
        {fichiers.map((f, i) => (
          <li key={i} className="truncate">
            {f.name}
          </li>
        ))}
      </ul>
    </div>
  );
}

export function ListeDevisFournisseurs({
  fichiers,
  onOuvrir,
  onSupprimer,
  pending,
}: {
  fichiers: FichierDevisFournisseur[];
  onOuvrir: (chemin: string) => void;
  onSupprimer?: (f: FichierDevisFournisseur) => void;
  pending?: boolean;
}) {
  if (fichiers.length === 0) return null;
  return (
    <div className="mt-2">
      <p className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-brand-green-dark">
        <CheckCircle2 className="h-4 w-4" strokeWidth={2.25} />
        Fichiers enregistrés ({fichiers.length})
      </p>
      <ul className="space-y-1">
        {fichiers.map((f) => (
          <li key={f.chemin} className="flex items-center gap-2 rounded-lg bg-green-50 px-2 py-1.5 text-sm text-slate-700">
            <FileText className="h-4 w-4 shrink-0 text-brand-green" strokeWidth={2} />
            <button type="button" onClick={() => onOuvrir(f.chemin)} className="min-w-0 flex-1 truncate text-left font-medium text-blue-700 hover:underline">
              {f.nom}
            </button>
            <span className="shrink-0 text-xs text-slate-500">Enregistré le {formaterDate(f.ajoute_le)}</span>
            {onSupprimer && (
              <button
                type="button"
                disabled={pending}
                onClick={() => onSupprimer(f)}
                title="Retirer ce fichier"
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-red-50 hover:text-red-600 disabled:opacity-50"
              >
                <Trash2 className="h-4 w-4" strokeWidth={2} />
              </button>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

export function ChoixDevisFournisseurs({ choisis, onChange }: { choisis: File[]; onChange: (fichiers: File[]) => void }) {
  return (
    <div className="mb-4 rounded-2xl bg-white p-5 shadow-sm">
      <p className="mb-1 text-sm font-semibold text-slate-800">Devis fournisseurs</p>
      <p className="mb-2 text-xs text-slate-500">
        Gardés en mémoire sur le devis : ils seront prêts à être lus pour la commande fournisseur.
      </p>
      <input type="file" multiple accept={ACCEPTE} onChange={(e) => onChange(Array.from(e.target.files ?? []))} className={CHAMP_FICHIER} />
      <EnAttente fichiers={choisis} texte="Pas encore enregistré : sera enregistré avec le devis" />
    </div>
  );
}

export function BlocDevisFournisseurs({
  devisId,
  fichiersInitiaux,
  carte = true,
}: {
  devisId: string;
  fichiersInitiaux: FichierDevisFournisseur[];
  carte?: boolean;
}) {
  const [fichiers, setFichiers] = useState(fichiersInitiaux);
  const [choisis, setChoisis] = useState<File[]>([]);
  const [erreur, setErreur] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const champ = useRef<HTMLInputElement>(null);

  function enregistrer() {
    if (choisis.length === 0) return;
    setErreur(null);
    setMessage(null);
    startTransition(async () => {
      const res = await envoyerDevisFournisseurs(devisId, choisis);
      if (!res.ok) {
        setErreur(res.erreur);
        return;
      }
      setFichiers(res.fichiers ?? []);
      setChoisis([]);
      if (champ.current) champ.current.value = "";
      setMessage(choisis.length > 1 ? "Devis fournisseurs enregistrés." : "Devis fournisseur enregistré.");
    });
  }

  function supprimer(f: FichierDevisFournisseur) {
    if (!window.confirm(`Retirer « ${f.nom} » de ce devis ?`)) return;
    setErreur(null);
    setMessage(null);
    startTransition(async () => {
      const res = await supprimerDevisFournisseur(devisId, f.chemin);
      if (!res.ok) {
        setErreur(res.erreur);
        return;
      }
      setFichiers(res.fichiers ?? []);
    });
  }

  return (
    <div className={carte ? "rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm" : "mb-4 rounded-2xl bg-white p-5 shadow-sm"}>
      <p className="mb-1 text-sm font-semibold text-slate-800">Devis fournisseurs</p>
      <p className="mb-2 text-xs text-slate-500">
        Gardés en mémoire sur le devis : ils seront prêts à être lus pour la commande fournisseur.
      </p>
      {fichiers.length === 0 && <p className="mb-2 text-sm text-slate-400">Aucun devis fournisseur enregistré.</p>}
      <ListeDevisFournisseurs fichiers={fichiers} onOuvrir={(c) => ouvrirFichier(c, setErreur)} onSupprimer={supprimer} pending={pending} />
      <div className="mt-3">
        <input
          ref={champ}
          type="file"
          multiple
          accept={ACCEPTE}
          onChange={(e) => {
            setChoisis(Array.from(e.target.files ?? []));
            setMessage(null);
          }}
          className={CHAMP_FICHIER}
        />
        <EnAttente fichiers={choisis} texte="Pas encore enregistré : clique sur « Enregistrer »" />
        {choisis.length > 0 && (
          <button
            type="button"
            onClick={enregistrer}
            disabled={pending}
            className="mt-2 rounded-lg bg-brand-green px-3 py-1.5 text-sm font-semibold text-white shadow-sm hover:bg-brand-green-dark disabled:opacity-60"
          >
            {pending ? "Enregistrement..." : "Enregistrer"}
          </button>
        )}
      </div>
      {message && <p className="mt-2 rounded-lg bg-green-50 px-3 py-2 text-sm font-medium text-brand-green-dark">{message}</p>}
      {erreur && <p className="mt-2 text-sm text-red-600">{erreur}</p>}
    </div>
  );
}

export { ouvrirFichier };
