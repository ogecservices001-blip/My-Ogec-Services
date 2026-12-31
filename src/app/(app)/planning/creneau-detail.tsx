"use client";

import { libelleSeries } from "@/lib/planning/series-visite";
import { RepartitionVisiteBloc } from "./repartition-visite";
import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { DemandeValidation } from "./demande-validation";
import { LIBELLE_VALIDATION } from "@/lib/planning/validation";
import { CalendarDays, ClipboardCheck, Clock, Pencil, Trash2, Users, X } from "lucide-react";
import { supprimerCreneau } from "./actions";
import type { CreneauAffiche } from "./creneau-carte";
import { AlerteImpayes } from "@/components/alerte-impayes";
import { titreTache } from "@/lib/planning/tache";
import { BlocTache } from "./bloc-tache";

/// Détail d'un créneau, ouvert au clic sur sa carte — regroupe les
/// actions Modifier/Supprimer ici plutôt que sur la carte elle-même
/// (trop de boutons serrés dans la grille sinon).
export function CreneauDetail({
  creneau,
  onModifier,
  onFerme,
  onChangerDate,
}: {
  creneau: CreneauAffiche;
  onModifier: () => void;
  onFerme: () => void;
  onChangerDate?: (date: string) => void;
}) {
  const calendrierRef = useRef<HTMLInputElement>(null);
  const deplacable = Boolean(onChangerDate) && !(creneau.bi && creneau.bi.statut !== "brouillon");

  function ouvrirCalendrier() {
    const input = calendrierRef.current as (HTMLInputElement & { showPicker?: () => void }) | null;
    if (!input) return;
    if (input.showPicker) input.showPicker();
    else input.focus();
  }
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [confirmation, setConfirmation] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const [demande, setDemande] = useState(false);

  const titre = creneau.tache_type ? titreTache(creneau, creneau.tache) : `${creneau.client_nom} — ${creneau.site}`;

  function supprimer() {
    setErreur(null);
    startTransition(async () => {
      const res = await supprimerCreneau(creneau.id);
      if (!res.ok) {
        setErreur(res.erreur || "Échec de la suppression (erreur inconnue).");
        return;
      }
      router.refresh();
      onFerme();
    });
  }

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-slate-900/40 p-4">
      <div className={`max-h-[94vh] w-full overflow-y-auto rounded-2xl bg-white p-5 shadow-xl ${demande ? "max-w-2xl" : "max-w-sm"}`}>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-base font-bold text-slate-900">{titre}</h2>
          <button onClick={onFerme} className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100">
            <X className="h-4.5 w-4.5" strokeWidth={2} />
          </button>
        </div>

        <AlerteImpayes siteId={creneau.site_id} className="mb-3" />
        <div className="mb-4 space-y-1.5 text-sm text-slate-600">
          <p className="flex items-center gap-1.5">
            <Clock className="h-3.5 w-3.5" strokeWidth={2} />
            {creneau.date.split("-").reverse().join("/")}
            {creneau.heure_debut ? ` — ${creneau.heure_debut.slice(0, 5)}` : ""} — {creneau.heures_prevues}h
          </p>
          {creneau.techniciens && creneau.techniciens.length > 0 && (
            <p className="flex items-center gap-1.5">
              <Users className="h-3.5 w-3.5" strokeWidth={2} />
              {creneau.techniciens.map((t) => t.name).join(", ")}
            </p>
          )}
          {creneau.visite_numero && creneau.visite_total && (
            <p className="font-semibold text-teal-700">
              Visite d&apos;entretien {libelleSeries([{ numero: creneau.visite_numero, total: creneau.visite_total }, ...(creneau.autres_series ?? [])])}
            </p>
          )}
          {creneau.demande_nature && (
            <div className="rounded-lg bg-violet-50 px-3 py-2">
              <p className="font-semibold text-violet-700">Demande client — {creneau.demande_nature}</p>
              <p className="text-slate-800">{creneau.demande_objet}</p>
              {creneau.demande_contact && <p className="text-slate-500">Contact sur place : {creneau.demande_contact}</p>}
            </div>
          )}
          {creneau.tache_type && <BlocTache creneau={creneau} />}
          {creneau.validation && (
            <p className="font-semibold text-slate-700">
              {LIBELLE_VALIDATION[creneau.validation.statut]}
              {creneau.validation.statut === "autre_date" && creneau.validation.datePropose &&
                ` (à partir du ${creneau.validation.datePropose.split("-").reverse().join("/")})`}
            </p>
          )}
          {creneau.observations && <p className="text-slate-400">{creneau.observations}</p>}
          {creneau.bi &&
            (creneau.bi.statut === "brouillon" ? (
              <p className="font-semibold text-amber-700">BI en cours (brouillon du technicien)</p>
            ) : (
              <Link href={`/bi/${creneau.bi.id}`} className="inline-flex items-center gap-1.5 font-semibold text-brand-green-dark hover:underline">
                <ClipboardCheck className="h-3.5 w-3.5" strokeWidth={2} />
                Voir le BI {creneau.bi.numero}
              </Link>
            ))}
        </div>

        {!creneau.poste_hors_client_id && creneau.visite_numero && <RepartitionVisiteBloc creneauId={creneau.id} />}

        {erreur && <p className="mb-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{erreur}</p>}

        {!creneau.poste_hors_client_id && !creneau.tache_type &&
          (demande ? (
            <div className="mb-4 rounded-xl border border-slate-200 p-4">
              <DemandeValidation creneauId={creneau.id} />
            </div>
          ) : (
            <button
              onClick={() => setDemande(true)}
              className="mb-3 w-full rounded-xl border border-brand-green/40 px-4 py-2.5 text-sm font-semibold text-brand-green-dark hover:bg-brand-green/5"
            >
              {creneau.validation ? "Renvoyer une demande d'accord au client" : "Demander l'accord du client"}
            </button>
          ))}

        {deplacable && !confirmation && (
          <div className="relative mb-3">
            <button
              onClick={ouvrirCalendrier}
              className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              <CalendarDays className="h-4 w-4" strokeWidth={2.25} />
              Changer la date
            </button>
            <input
              ref={calendrierRef}
              type="date"
              defaultValue={creneau.date}
              onChange={(e) => {
                if (e.target.value && e.target.value !== creneau.date) onChangerDate?.(e.target.value);
              }}
              className="pointer-events-none absolute inset-0 h-full w-full opacity-0"
              tabIndex={-1}
              aria-hidden="true"
            />
          </div>
        )}

        {confirmation ? (
          <div className="rounded-xl border border-red-200 bg-red-50 p-3">
            <p className="mb-2 text-sm font-semibold text-red-700">Supprimer ce créneau ?</p>
            <div className="flex gap-2">
              <button
                onClick={supprimer}
                disabled={pending}
                className="rounded-lg bg-red-600 px-3 py-1.5 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-50"
              >
                {pending ? "Suppression..." : "Confirmer"}
              </button>
              <button
                onClick={() => setConfirmation(false)}
                disabled={pending}
                className="rounded-lg px-3 py-1.5 text-sm font-medium text-white shadow-sm bg-slate-600 hover:bg-slate-700"
              >
                Annuler
              </button>
            </div>
          </div>
        ) : (
          <div className="flex gap-2">
            <button
              onClick={onModifier}
              className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-brand-green px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-brand-green-dark"
            >
              <Pencil className="h-4 w-4" strokeWidth={2.25} />
              Modifier
            </button>
            <button
              onClick={() => setConfirmation(true)}
              className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-red-200 px-4 py-2.5 text-sm font-semibold text-red-600 hover:bg-red-50"
            >
              <Trash2 className="h-4 w-4" strokeWidth={2.25} />
              Supprimer
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
