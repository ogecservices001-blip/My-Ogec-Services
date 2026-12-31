"use client";

import { useRef, useState, useTransition } from "react";
import { Ban, CalendarCheck, CalendarClock, CheckCircle2, XCircle } from "lucide-react";
import { repondreDemande, type DemandePublique, type StatutPublic } from "./actions";
import { estJourOuvre, libelleJours, prochainJourOuvre, type DateProposee, type JourDemande } from "@/lib/planning/periode";
import { ajouterJours } from "@/lib/planning/dates";
import { formuleBonjour } from "@/lib/formule-politesse";

const prochainJourOuvreApres = (d: string, feries: string[]) => prochainJourOuvre(ajouterJours(d, 1), feries);

function Cadre({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen items-start justify-center bg-slate-100 p-4 sm:items-center">
      <div className="w-full max-w-lg">
        <div className="mb-4 rounded-2xl bg-teal-700 px-5 py-4 text-center text-white shadow-sm">
          <p className="text-lg font-bold">OGEC Services</p>
          <p className="text-sm text-teal-100">Confirmation de notre passage</p>
        </div>
        {children}
      </div>
    </div>
  );
}

function ListeDates({ jours }: { jours: JourDemande[] }) {
  return (
    <ul className="mt-2 space-y-1">
      {libelleJours(jours).map((d) => (
        <li key={d} className="flex items-center gap-2 text-sm font-semibold text-slate-800">
          <CalendarClock className="h-4 w-4 text-teal-700" strokeWidth={2} />
          {d}
        </li>
      ))}
    </ul>
  );
}

function ZoneReponse({
  token,
  demandeId,
  jours,
  statutInitial,
  expiree,
  joursFeries,
  demain,
  enGroupe,
}: {
  token: string;
  demandeId?: string;
  jours: JourDemande[];
  statutInitial: StatutPublic;
  expiree: boolean;
  joursFeries: string[];
  demain: string;
  enGroupe: boolean;
}) {
  const [pending, startTransition] = useTransition();
  const [mode, setMode] = useState<"choix" | "autre" | "refus">("choix");
  const nbJours = Math.max(1, jours.length);
  const [proposees, setProposees] = useState<DateProposee[]>(() => Array.from({ length: nbJours }, () => ({ date: "", moment: "", heure: "" })));
  const joursModifies = useRef<Set<number>>(new Set());
  const [commentaire, setCommentaire] = useState("");
  const [erreur, setErreur] = useState<string | null>(null);
  const [termine, setTermine] = useState<StatutPublic | null>(null);
  const statut = termine ?? statutInitial;
  const invalide = (d: string) => d !== "" && (d < demain || !estJourOuvre(d, joursFeries));

  function changerDate(i: number, valeur: string) {
    if (i > 0) joursModifies.current.add(i);
    setProposees((ps) => {
      const suivantes = ps.map((p) => ({ ...p }));
      suivantes[i].date = valeur;
      if (i === 0 && valeur) {
        let d = valeur;
        for (let k = 1; k < suivantes.length; k++) {
          d = prochainJourOuvreApres(d, joursFeries);
          if (!joursModifies.current.has(k)) suivantes[k].date = d;
          else d = suivantes[k].date || d;
        }
      }
      return suivantes;
    });
  }

  function envoyer(type: "accepte" | "autre" | "refus") {
    setErreur(null);
    if (type === "autre") {
      for (const [i, p] of proposees.entries()) {
        const nom = nbJours > 1 ? `Jour ${i + 1} : ` : "";
        if (!p.date) return setErreur(`${nom}choisissez une date.`);
        if (invalide(p.date)) return setErreur(`${nom}choisissez un jour de semaine à venir, hors jour férié.`);
        if (i > 0 && p.date <= proposees[i - 1].date) return setErreur(`Le jour ${i + 1} doit être après le jour ${i}.`);
      }
    }
    startTransition(async () => {
      const res = await repondreDemande(
        token,
        type === "accepte" ? { accepte: true } : type === "refus" ? { refuse: true, commentaire } : { accepte: false, dates: proposees, commentaire },
        demandeId,
      );
      if (!res.ok) return setErreur(res.erreur);
      setTermine(type === "accepte" ? "valide" : type === "refus" ? "refuse" : "autre_date");
    });
  }

  if (statut === "valide") {
    return (
      <div className="flex items-start gap-3 rounded-xl bg-green-50 p-4">
        <CheckCircle2 className="h-6 w-6 shrink-0 text-green-600" />
        <p className="text-sm text-green-800">Merci, votre confirmation est enregistrée. Un accusé de réception vous a été envoyé par mail.</p>
      </div>
    );
  }
  if (statut === "autre_date") {
    return (
      <div className="flex items-start gap-3 rounded-xl bg-amber-50 p-4">
        <CalendarCheck className="h-6 w-6 shrink-0 text-amber-600" />
        <p className="text-sm text-amber-800">
          Merci, votre demande de changement de date est enregistrée. Nous revenons vers vous rapidement pour vous confirmer la nouvelle date.
        </p>
      </div>
    );
  }
  if (statut === "refuse") {
    return (
      <div className="flex items-start gap-3 rounded-xl bg-red-50 p-4">
        <Ban className="h-6 w-6 shrink-0 text-red-600" />
        <p className="text-sm text-red-800">Votre refus est enregistré. Nous revenons vers vous rapidement.</p>
      </div>
    );
  }
  if (statut === "remplacee") {
    return (
      <p className="rounded-xl bg-slate-50 p-4 text-sm text-slate-600">
        Cette proposition a été remplacée par une plus récente : merci d&apos;utiliser le lien du dernier mail reçu.
      </p>
    );
  }
  if (expiree) {
    return <p className="rounded-xl bg-slate-50 p-4 text-sm text-slate-600">Cette proposition a expiré. Merci de nous contacter pour convenir d&apos;une nouvelle date.</p>;
  }

  const taille = enGroupe ? "py-2.5 text-sm" : "py-4 text-base";
  return (
    <div>
      {mode === "choix" ? (
        <div className={enGroupe ? "grid gap-2 sm:grid-cols-3" : "space-y-3"}>
          <button
            onClick={() => envoyer("accepte")}
            disabled={pending}
            className={`w-full rounded-xl bg-teal-700 px-3 font-bold text-white shadow-sm hover:bg-teal-800 disabled:opacity-60 ${taille}`}
          >
            {pending ? "Enregistrement..." : enGroupe ? "J'accepte" : "J'accepte ces dates"}
          </button>
          <button
            onClick={() => setMode("autre")}
            disabled={pending}
            className={`w-full rounded-xl bg-orange-500 px-3 font-semibold text-white shadow-sm hover:bg-orange-600 ${taille}`}
          >
            {enGroupe ? "Autre date" : "Proposer une autre date"}
          </button>
          <button
            onClick={() => setMode("refus")}
            disabled={pending}
            className={`w-full rounded-xl bg-red-600 px-3 font-semibold text-white shadow-sm hover:bg-red-700 ${taille}`}
          >
            Je refuse
          </button>
        </div>
      ) : mode === "refus" ? (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4">
          <p className="mb-2 text-sm font-bold text-red-800">Refuser cette intervention</p>
          <label className="mb-1 block text-xs font-medium text-slate-600">Motif (facultatif)</label>
          <textarea
            value={commentaire}
            onChange={(e) => setCommentaire(e.target.value)}
            rows={3}
            className="mb-3 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-base"
          />
          <div className="flex gap-2">
            <button
              onClick={() => setMode("choix")}
              disabled={pending}
              className="flex-1 rounded-xl bg-slate-600 px-4 py-3 text-sm font-semibold text-white hover:bg-slate-700"
            >
              Retour
            </button>
            <button
              onClick={() => envoyer("refus")}
              disabled={pending}
              className="flex-1 rounded-xl bg-red-600 px-4 py-3 text-sm font-bold text-white hover:bg-red-700 disabled:opacity-60"
            >
              {pending ? "Envoi..." : "Confirmer mon refus"}
            </button>
          </div>
        </div>
      ) : (
        <div className="rounded-xl border border-slate-200 p-4">
          <p className="mb-3 text-sm font-bold text-slate-900">Proposer une autre date</p>
          {proposees.map((p, i) => (
            <div key={i} className={nbJours > 1 ? "mb-4 rounded-xl border border-slate-200 p-3" : "mb-3"}>
              <label className="mb-1 block text-xs font-medium text-slate-600">
                {nbJours > 1 ? `${i === 0 ? "1er" : `${i + 1}e`} jour` : "Date souhaitée"}
              </label>
              <input
                type="date"
                min={i > 0 && proposees[i - 1].date ? proposees[i - 1].date : demain}
                value={p.date}
                onChange={(e) => changerDate(i, e.target.value)}
                className="mb-1 w-full rounded-lg border border-slate-200 px-3 py-2.5 text-base"
              />
              {invalide(p.date) && <p className="mb-2 text-xs text-red-600">Jour de semaine à venir uniquement, hors jour férié.</p>}
              <div className="mt-2 grid grid-cols-3 gap-2">
                {[
                  ["", "Indifférent"],
                  ["matin", "Matin"],
                  ["apres_midi", "Après-midi"],
                ].map(([v, l]) => (
                  <button
                    key={v}
                    type="button"
                    onClick={() => setProposees((ps) => ps.map((x, k) => (k === i ? { ...x, moment: v } : x)))}
                    className={`rounded-lg px-2 py-2 text-sm font-semibold ${p.moment === v ? "bg-teal-700 text-white" : "bg-slate-100 text-slate-600"}`}
                  >
                    {l}
                  </button>
                ))}
              </div>
              <label className="mb-1 mt-3 block text-xs font-medium text-slate-600">Heure souhaitée (facultatif)</label>
              <input
                type="time"
                min="06:00"
                max="19:00"
                value={p.heure ?? ""}
                onChange={(e) => setProposees((ps) => ps.map((x, k) => (k === i ? { ...x, heure: e.target.value } : x)))}
                className="w-40 rounded-lg border border-slate-200 px-3 py-2.5 text-base"
              />
            </div>
          ))}
          <label className="mb-1 block text-xs font-medium text-slate-600">Commentaire (facultatif)</label>
          <textarea
            value={commentaire}
            onChange={(e) => setCommentaire(e.target.value)}
            rows={3}
            className="mb-4 w-full rounded-lg border border-slate-200 px-3 py-2 text-base"
          />
          <div className="flex gap-2">
            <button
              onClick={() => setMode("choix")}
              disabled={pending}
              className="flex-1 rounded-xl bg-slate-600 px-4 py-3 text-sm font-semibold text-white hover:bg-slate-700"
            >
              Retour
            </button>
            <button
              onClick={() => envoyer("autre")}
              disabled={pending}
              className="flex-1 rounded-xl bg-teal-700 px-4 py-3 text-sm font-bold text-white hover:bg-teal-800 disabled:opacity-60"
            >
              {pending ? "Envoi..." : "Envoyer ma proposition"}
            </button>
          </div>
        </div>
      )}
      {erreur && <p className="mt-3 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">{erreur}</p>}
    </div>
  );
}

export function ValidationClient({ token, demande }: { token: string; demande: DemandePublique | null }) {
  if (!demande) {
    return (
      <Cadre>
        <div className="rounded-2xl bg-white p-6 text-center shadow-sm">
          <XCircle className="mx-auto mb-2 h-10 w-10 text-slate-300" />
          <p className="text-sm text-slate-600">Ce lien n&apos;est pas valide. Merci de nous contacter.</p>
        </div>
      </Cadre>
    );
  }

  const enGroupe = demande.blocs.length > 0;
  return (
    <Cadre>
      <div className="mb-4 rounded-2xl bg-white p-5 shadow-sm">
        <p className="mb-3 text-sm text-slate-700">{formuleBonjour(demande.nom)}</p>
        <p className="text-xs font-bold uppercase tracking-wide text-slate-400">Intervention proposée</p>
        <p className="mt-1 font-bold text-slate-900">{[demande.infos.client_nom, demande.infos.site].filter(Boolean).join(" — ")}</p>
        <p className="text-sm text-slate-600">{demande.infos.objet}</p>
        {enGroupe ? (
          <p className="mt-2 text-sm text-slate-700">Merci de répondre pour chaque partie de l&apos;intervention ci-dessous.</p>
        ) : (
          <ListeDates jours={demande.infos.jours} />
        )}
      </div>

      {enGroupe ? (
        <div className="space-y-3">
          {demande.blocs.map((b) => (
            <div key={b.id} className="rounded-2xl bg-white p-5 shadow-sm">
              <p className="font-bold text-teal-800">{b.groupe}</p>
              <ListeDates jours={b.jours} />
              <div className="mt-3">
                <ZoneReponse
                  token={token}
                  demandeId={b.id}
                  jours={b.jours}
                  statutInitial={b.statut}
                  expiree={b.expiree}
                  joursFeries={demande.joursFeries}
                  demain={demande.demain}
                  enGroupe
                />
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="rounded-2xl bg-white p-5 shadow-sm">
          <ZoneReponse
            token={token}
            jours={demande.infos.jours}
            statutInitial={demande.statut}
            expiree={demande.expiree}
            joursFeries={demande.joursFeries}
            demain={demande.demain}
            enGroupe={false}
          />
        </div>
      )}
    </Cadre>
  );
}
