"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { FileX2, Loader2, ScanText, X } from "lucide-react";
import { useChampManquant } from "@/components/champ-manquant";
import { formaterDate } from "@/lib/format";
import { MOTIFS_DENONCIATION, PARTIES_DENONCIATION } from "@/lib/repertoire/denonciation";
import { annulerDenonciation, enregistrerDenonciation, lireCourrierDenonciation } from "../denonciation-actions";

const CHAMP = "w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-red-400 focus:ring-2 focus:ring-red-100";
const ETIQUETTE = "mb-1 block text-xs font-medium text-slate-600";

export type CourrierChoix = { id: string; date: string; objet: string; correspondant: string };

export function BoutonDenonciation({ siteId, echeanceProposee, courriers }: { siteId: string; echeanceProposee: string; courriers: CourrierChoix[] }) {
  const router = useRouter();
  const { signaler, fenetre } = useChampManquant();
  const [ouvert, setOuvert] = useState(false);
  const [enCours, demarrer] = useTransition();
  const [par, setPar] = useState("client");
  const [dateCourrier, setDateCourrier] = useState(courriers[0]?.date ?? "");
  const [fin, setFin] = useState(echeanceProposee);
  const [motif, setMotif] = useState("");
  const [observation, setObservation] = useState("");
  const [courrierId, setCourrierId] = useState(courriers[0]?.id ?? "");
  const [lecture, demarrerLecture] = useTransition();
  const [messageLecture, setMessageLecture] = useState<{ ok: boolean; texte: string } | null>(null);

  function lireLeCourrier() {
    if (!courrierId) return;
    setMessageLecture(null);
    demarrerLecture(async () => {
      const r = await lireCourrierDenonciation(siteId, courrierId);
      if (!r.ok) {
        setMessageLecture({ ok: false, texte: r.erreur });
        return;
      }
      const lu = r.lu;
      if (lu.par) setPar(lu.par);
      if (lu.dateCourrier) setDateCourrier(lu.dateCourrier);
      if (lu.fin) setFin(lu.fin);
      if (lu.motif) setMotif(lu.motif);
      if (lu.observation) setObservation(lu.observation);
      const manque = [!lu.dateCourrier && "date du courrier", !lu.fin && "date de fin", !lu.motif && "motif"].filter(Boolean).join(", ");
      setMessageLecture({
        ok: true,
        texte: manque ? `Courrier lu. Non trouvé dans le courrier : ${manque}. Vérifie avant d'enregistrer.` : "Courrier lu. Vérifie avant d'enregistrer.",
      });
    });
  }

  function valider() {
    if (!dateCourrier) return signaler("Renseigne « Date du courrier »", "denon-date");
    if (!fin) return signaler("Renseigne « Date de fin effective »", "denon-fin");
    if (fin < dateCourrier) return signaler("La date de fin est avant la date du courrier", "denon-fin");
    if (!motif) return signaler("Choisis le motif", "denon-motif");
    demarrer(async () => {
      const r = await enregistrerDenonciation(siteId, { par, dateCourrier, fin, motif, observation, courrierId });
      if (!r.ok) return signaler("Enregistrement impossible", r.champs ? Object.keys(r.champs)[0] : null, { detail: r.erreur });
      setOuvert(false);
      router.refresh();
    });
  }

  return (
    <>
      {fenetre}
      <button
        type="button"
        onClick={() => setOuvert(true)}
        className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-4 py-2 text-sm font-semibold text-red-700 shadow-sm transition hover:bg-red-100"
      >
        <FileX2 className="h-4 w-4" strokeWidth={2} />
        Dénonciation du contrat
      </button>
      {ouvert && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl bg-white p-5 shadow-xl">
            <div className="mb-4 flex items-start justify-between gap-3">
              <h2 className="text-lg font-bold text-red-700">Dénonciation du contrat</h2>
              <button type="button" onClick={() => setOuvert(false)} className="rounded-lg p-1 text-slate-400 hover:bg-slate-100" title="Fermer">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="denon-par" className={ETIQUETTE}>Dénoncé par</label>
                <select id="denon-par" value={par} onChange={(e) => setPar(e.target.value)} className={CHAMP}>
                  {PARTIES_DENONCIATION.map((p) => (
                    <option key={p.valeur} value={p.valeur}>
                      {p.libelle}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="denon-motif" className={ETIQUETTE}>Motif</label>
                <select id="denon-motif" value={motif} onChange={(e) => setMotif(e.target.value)} className={CHAMP}>
                  <option value="">— Choisir —</option>
                  {MOTIFS_DENONCIATION.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="denon-date" className={ETIQUETTE}>Date du courrier</label>
                <input id="denon-date" type="date" value={dateCourrier} onChange={(e) => setDateCourrier(e.target.value)} className={CHAMP} />
              </div>
              <div>
                <label htmlFor="denon-fin" className={ETIQUETTE}>Date de fin effective du contrat</label>
                <input id="denon-fin" type="date" value={fin} onChange={(e) => setFin(e.target.value)} className={CHAMP} />
                {echeanceProposee && <p className="mt-1 text-xs text-slate-500">Échéance calculée : {formaterDate(echeanceProposee)}</p>}
              </div>
              <div className="sm:col-span-2">
                <label htmlFor="denon-courrier" className={ETIQUETTE}>Courrier de dénonciation</label>
                {courriers.length === 0 ? (
                  <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">
                    Aucun courrier reçu pour ce site. Enregistre-le d&apos;abord dans Courrier clients → Réception, ou continue sans.
                  </p>
                ) : (
                  <select
                    id="denon-courrier"
                    value={courrierId}
                    onChange={(e) => {
                      setCourrierId(e.target.value);
                      const c = courriers.find((x) => x.id === e.target.value);
                      if (c?.date) setDateCourrier(c.date);
                    }}
                    className={CHAMP}
                  >
                    <option value="">— Sans courrier —</option>
                    {courriers.map((c) => (
                      <option key={c.id} value={c.id}>
                        {[c.date ? formaterDate(c.date) : "", c.objet, c.correspondant].filter(Boolean).join(" — ")}
                      </option>
                    ))}
                  </select>
                )}
                {courrierId && (
                  <button
                    type="button"
                    onClick={lireLeCourrier}
                    disabled={lecture}
                    className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-brand-green px-3 py-1.5 text-xs font-semibold text-white shadow-sm hover:bg-brand-green-dark disabled:opacity-60"
                  >
                    {lecture ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <ScanText className="h-3.5 w-3.5" />}
                    {lecture ? "Lecture du courrier…" : "Lire le courrier"}
                  </button>
                )}
                {messageLecture && (
                  <p className={`mt-2 rounded-lg px-3 py-2 text-xs ${messageLecture.ok ? "bg-green-50 text-green-800" : "bg-red-50 text-red-700"}`}>
                    {messageLecture.texte}
                  </p>
                )}
              </div>
              <div className="sm:col-span-2">
                <label htmlFor="denon-obs" className={ETIQUETTE}>Observation (facultatif)</label>
                <textarea id="denon-obs" rows={4} value={observation} onChange={(e) => setObservation(e.target.value)} className={CHAMP} />
              </div>
            </div>
            <p className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800">
              L&apos;accès Mon contrat OGEC des contacts de ce site est coupé tout de suite. Le site passe hors contrat le lendemain de la date de
              fin ; rien n&apos;est effacé.
            </p>
            <div className="mt-4 flex justify-end gap-2">
              <button type="button" onClick={() => setOuvert(false)} className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50">
                Annuler
              </button>
              <button
                type="button"
                onClick={valider}
                disabled={enCours}
                className="inline-flex items-center gap-1.5 rounded-xl bg-red-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-red-700 disabled:opacity-60"
              >
                {enCours && <Loader2 className="h-4 w-4 animate-spin" />}
                Enregistrer la dénonciation
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

export function BoutonAnnulerDenonciation({ siteId }: { siteId: string }) {
  const router = useRouter();
  const [enCours, demarrer] = useTransition();
  return (
    <button
      type="button"
      disabled={enCours}
      onClick={() => {
        if (!confirm("Annuler la dénonciation ? Le contrat reprend normalement. Les accès Mon contrat OGEC restent coupés : réactive-les à la main si besoin.")) return;
        demarrer(async () => {
          const r = await annulerDenonciation(siteId);
          if (!r.ok) alert(r.erreur);
          router.refresh();
        });
      }}
      className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-white px-2.5 py-1 text-xs font-semibold text-red-700 hover:bg-red-50 disabled:opacity-60"
    >
      {enCours && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
      Annuler la dénonciation
    </button>
  );
}
