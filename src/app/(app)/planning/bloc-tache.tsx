"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, RotateCcw } from "lucide-react";
import { marquerTacheFaite } from "./actions";
import { formaterDateHeure } from "@/lib/format";
import type { CreneauAffiche } from "./creneau-carte";

function Contacts({ liste }: { liste: string[] }) {
  if (liste.length === 0) return null;
  return (
    <ul className="text-xs text-slate-600">
      {liste.map((c) => {
        const tel = c.match(/(\+?\d[\d .]{7,}\d)/)?.[1];
        return (
          <li key={c}>
            {tel ? (
              <>
                {c.replace(tel, "").trim()}{" "}
                <a href={`tel:${tel.replace(/[ .]/g, "")}`} className="font-semibold text-cyan-700 underline">
                  {tel}
                </a>
              </>
            ) : (
              c
            )}
          </li>
        );
      })}
    </ul>
  );
}

export function BlocTache({ creneau, avecBouton = true }: { creneau: CreneauAffiche; avecBouton?: boolean }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [commentaire, setCommentaire] = useState("");
  const [erreur, setErreur] = useState<string | null>(null);
  const infos = creneau.tache;

  function valider(annuler: boolean) {
    setErreur(null);
    startTransition(async () => {
      const res = await marquerTacheFaite(creneau.id, commentaire, annuler);
      if (!res.ok) return setErreur(res.erreur);
      setCommentaire("");
      router.refresh();
    });
  }

  return (
    <div className="space-y-2 rounded-lg bg-cyan-50 px-3 py-2 text-sm">
      <p className="font-semibold text-cyan-800">Tâche — {creneau.tache_type}</p>
      <p className="text-slate-800">{creneau.tache_description}</p>
      {infos?.siteNom && (
        <div>
          <p className="font-semibold text-slate-800">{infos.siteNom}</p>
          {infos.siteAdresse && <p className="text-xs text-slate-600">{infos.siteAdresse}</p>}
          <Contacts liste={infos.contacts} />
        </div>
      )}
      {infos?.equipement && <p className="text-xs font-semibold text-cyan-800">Équipement : {infos.equipement}</p>}
      {infos?.fournisseurNom && (
        <div>
          <p className="font-semibold text-slate-800">Fournisseur : {infos.fournisseurNom}</p>
          {infos.fournisseurAdresse && <p className="text-xs text-slate-600">{infos.fournisseurAdresse}</p>}
          {creneau.tache_contact ? (
            <>
              <p className="text-xs font-semibold text-slate-700">Interlocuteur :</p>
              <Contacts liste={[creneau.tache_contact]} />
            </>
          ) : (
            <Contacts liste={infos.fournisseurContacts} />
          )}
        </div>
      )}
      {infos?.commande && <p className="text-xs text-slate-700">Commande n° {infos.commande}</p>}

      {creneau.tache_faite_le ? (
        <div className="rounded-md bg-cyan-600 px-2 py-1.5 text-xs text-white">
          <p className="font-semibold">
            Fait le {formaterDateHeure(creneau.tache_faite_le)}
            {creneau.tache_faite_par ? ` par ${creneau.tache_faite_par}` : ""}
          </p>
          {creneau.tache_commentaire && <p className="mt-0.5">{creneau.tache_commentaire}</p>}
        </div>
      ) : null}

      {avecBouton &&
        (creneau.tache_faite_le ? (
          <button
            type="button"
            disabled={pending}
            onClick={() => valider(true)}
            className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-slate-600 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-700 disabled:opacity-60"
          >
            <RotateCcw className="h-3.5 w-3.5" strokeWidth={2.25} />
            Remettre à faire
          </button>
        ) : (
          <div className="space-y-1.5">
            <textarea
              value={commentaire}
              onChange={(e) => setCommentaire(e.target.value)}
              rows={2}
              placeholder="Commentaire (facultatif)"
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-base outline-none focus:border-cyan-500 sm:text-sm"
            />
            <button
              type="button"
              disabled={pending}
              onClick={() => valider(false)}
              className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-cyan-600 px-3 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-cyan-700 disabled:opacity-60"
            >
              <CheckCircle2 className="h-4 w-4" strokeWidth={2.25} />
              {pending ? "Enregistrement…" : "Fait"}
            </button>
          </div>
        ))}
      {erreur && <p className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">{erreur}</p>}
    </div>
  );
}
