"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { CalendarClock, TriangleAlert, X } from "lucide-react";
import { DemandeValidation } from "./demande-validation";
import { deplacerCreneau } from "./actions";

export type Deplacement = { creneauId: string; titre: string; source: string; date: string; cible: string; nomCible?: string };

const dateFr = (d: string) => d.split("-").reverse().join("/");

export function FenetreDeplacement({
  deplacement,
  onFerme,
  onReussi,
}: {
  deplacement: Deplacement;
  onFerme: () => void;
  onReussi?: () => void;
}) {
  const router = useRouter();
  const [etat, setEtat] = useState<
    | { etape: "envoi" }
    | { etape: "avertissements"; liste: string[] }
    | { etape: "erreur"; message: string }
    | { etape: "client"; demandeAnnulee: boolean }
  >({ etape: "envoi" });
  const lance = useRef(false);

  async function lancer(confirme: boolean) {
    setEtat({ etape: "envoi" });
    const r = await deplacerCreneau(deplacement.creneauId, deplacement.source, deplacement.date, deplacement.cible, confirme);
    if (r.ok) {
      onReussi?.();
      router.refresh();
      if (r.clientConcerne) setEtat({ etape: "client", demandeAnnulee: r.demandeAnnulee });
      else onFerme();
    } else if ("avertissements" in r) setEtat({ etape: "avertissements", liste: r.avertissements });
    else setEtat({ etape: "erreur", message: r.erreur });
  }

  useEffect(() => {
    if (lance.current) return;
    lance.current = true;
    void lancer(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (etat.etape === "envoi") return null;

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-slate-900/40 p-4">
      <div className={`max-h-[94vh] w-full overflow-y-auto rounded-2xl bg-white p-5 shadow-xl ${etat.etape === "client" ? "max-w-2xl" : "max-w-md"}`}>
        <div className="mb-3 flex items-center justify-between gap-2">
          <h2 className="text-base font-bold text-slate-900">{deplacement.titre}</h2>
          <button onClick={onFerme} className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100">
            <X className="h-4 w-4" strokeWidth={2} />
          </button>
        </div>

        {etat.etape === "avertissements" && (
          <>
            <p className="mb-2 text-sm text-slate-700">
              Déplacer au <strong>{dateFr(deplacement.date)}</strong>
              {deplacement.nomCible && (
                <>
                  {" "}avec <strong>{deplacement.nomCible}</strong>
                </>
              )}{" "}
              ?
            </p>
            <ul className="mb-4 space-y-1.5">
              {etat.liste.map((a) => (
                <li key={a} className="flex items-start gap-2 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">
                  <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" /> {a}
                </li>
              ))}
            </ul>
            <div className="flex justify-end gap-2">
              <button onClick={onFerme} className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50">
                Annuler
              </button>
              <button onClick={() => void lancer(true)} className="rounded-xl bg-brand-green px-4 py-2 text-sm font-semibold text-white hover:bg-brand-green-dark">
                Déplacer quand même
              </button>
            </div>
          </>
        )}

        {etat.etape === "erreur" && (
          <>
            <p className="mb-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{etat.message}</p>
            <div className="flex justify-end">
              <button onClick={onFerme} className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50">
                Fermer
              </button>
            </div>
          </>
        )}

        {etat.etape === "client" && (
          <>
            <p className="mb-3 flex items-center gap-2 text-sm text-slate-700">
              <CalendarClock className="h-4 w-4 text-brand-green" /> Créneau déplacé au <strong>{dateFr(deplacement.date)}</strong>.
            </p>
            {etat.demandeAnnulee && (
              <p className="mb-3 rounded-lg bg-red-50 px-3 py-2 text-sm font-semibold text-red-700">
                L&apos;accord précédent du client est annulé. Envoie-lui la nouvelle date ci-dessous.
              </p>
            )}
            <div className="rounded-xl border border-slate-200 p-4">
              <p className="mb-2 text-sm font-bold text-slate-900">Demander l&apos;accord du client</p>
              <DemandeValidation creneauId={deplacement.creneauId} />
            </div>
            <div className="mt-3 flex justify-end">
              <button onClick={onFerme} className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50">
                Plus tard
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
