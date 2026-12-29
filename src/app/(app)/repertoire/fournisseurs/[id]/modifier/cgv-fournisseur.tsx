"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { FileText, Upload } from "lucide-react";
import { formaterDate } from "@/lib/format";
import { mettreAJourCgvFournisseur } from "../../actions";

export function CgvFournisseur({ id, aUnFichier, majLe, recues }: { id: string; aUnFichier: boolean; majLe: string | null; recues: string }) {
  const router = useRouter();
  const champ = useRef<HTMLInputElement>(null);
  const [pending, startTransition] = useTransition();
  const [erreur, setErreur] = useState<string | null>(null);
  const [succes, setSucces] = useState<string | null>(null);

  function envoyer(fichier: File) {
    setErreur(null);
    setSucces(null);
    const donnees = new FormData();
    donnees.set("fichier", fichier);
    startTransition(async () => {
      const res = await mettreAJourCgvFournisseur(id, donnees);
      if (!res.ok) return setErreur(res.erreur);
      setSucces(`CGV enregistrées, à jour du ${formaterDate(res.majLe ?? "")}.`);
      router.refresh();
    });
  }

  return (
    <section className="mb-5 rounded-2xl border border-violet-200 bg-violet-50/50 p-4 shadow-sm">
      <h2 className="mb-2 flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-violet-700">
        <FileText className="h-4 w-4" strokeWidth={2.25} />
        CGV du fournisseur
      </h2>
      <p className="mb-3 text-sm text-slate-700">
        {aUnFichier
          ? `CGV jointes, à jour du ${formaterDate(majLe ?? "")}.`
          : recues === "Oui"
            ? "CGV reçues, mais le fichier n'est pas joint."
            : "Aucune CGV pour ce fournisseur."}
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <input
          ref={champ}
          type="file"
          accept="application/pdf,image/jpeg,image/png,image/webp"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            if (f) envoyer(f);
          }}
        />
        <button
          type="button"
          disabled={pending}
          onClick={() => champ.current?.click()}
          className="inline-flex items-center gap-1.5 rounded-xl bg-violet-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-violet-700 disabled:opacity-50"
        >
          <Upload className="h-4 w-4" strokeWidth={2.25} />
          {pending ? "Envoi…" : "Mettre à jour les CGV"}
        </button>
        {aUnFichier && (
          <a
            href={`/repertoire/fournisseurs/${id}/cgv`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-xl bg-white px-4 py-2 text-sm font-semibold text-violet-700 shadow-sm ring-1 ring-violet-200 hover:bg-violet-50"
          >
            <FileText className="h-4 w-4" strokeWidth={2.25} />
            Voir les CGV
          </a>
        )}
      </div>
      <p className="mt-2 text-xs text-slate-500">PDF ou photo. Les nouvelles CGV remplacent les anciennes. Enregistré dès le choix du fichier.</p>
      {erreur && <p className="mt-2 text-sm font-semibold text-red-600">{erreur}</p>}
      {succes && <p className="mt-2 text-sm font-semibold text-green-700">{succes}</p>}
    </section>
  );
}
