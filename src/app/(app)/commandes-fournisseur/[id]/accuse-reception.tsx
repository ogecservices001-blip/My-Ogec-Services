"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, FileText, Paperclip, ScanText, Trash2, TriangleAlert } from "lucide-react";
import {
  ajouterFichiersAr,
  appliquerLectureAr,
  lireAccuseReception,
  supprimerFichierAr,
  urlFichierAr,
  type FichierAr,
  type LectureAr,
} from "../ar-actions";

const CHAMP = "w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-brand-green focus:ring-2 focus:ring-brand-green/20";
const ETIQUETTE = "mb-1 block text-xs font-medium text-slate-600";

export function AccuseReception({
  commandeId,
  fichiers,
  onApplique,
}: {
  commandeId: string;
  fichiers: FichierAr[];
  onApplique: (arFournisseur: string, dateLivraisonIso: string) => void;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [lecture, setLecture] = useState<LectureAr | null>(null);
  const [lectureEnCours, setLectureEnCours] = useState<string | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [arTexte, setArTexte] = useState("");
  const [dateLivraison, setDateLivraison] = useState("");
  const input = useRef<HTMLInputElement>(null);

  function lire(chemin: string) {
    setErreur(null);
    setLecture(null);
    setLectureEnCours(chemin);
    startTransition(async () => {
      const res = await lireAccuseReception(commandeId, chemin);
      setLectureEnCours(null);
      if (!res.ok || !res.lecture) {
        setErreur(res.ok ? "Lecture impossible." : res.erreur);
        return;
      }
      setLecture(res.lecture);
      setArTexte(res.lecture.arTexte);
      setDateLivraison(res.lecture.dateLivraisonIso);
    });
  }

  function envoyer(liste: FileList | null) {
    if (!liste || liste.length === 0) return;
    setErreur(null);
    const formData = new FormData();
    for (const f of Array.from(liste)) formData.append("fichiers", f);
    startTransition(async () => {
      const res = await ajouterFichiersAr(commandeId, formData);
      if (input.current) input.current.value = "";
      if (!res.ok) {
        setErreur(res.erreur);
        return;
      }
      router.refresh();
      const premier = res.chemins?.[0];
      if (premier) lire(premier);
    });
  }

  function ouvrir(chemin: string) {
    const onglet = window.open("", "_blank");
    void urlFichierAr(chemin).then((url) => {
      if (url && onglet) onglet.location.href = url;
      else onglet?.close();
    });
  }

  function supprimer(chemin: string) {
    if (!confirm("Supprimer ce fichier ?")) return;
    startTransition(async () => {
      const res = await supprimerFichierAr(commandeId, chemin);
      if (!res.ok) setErreur(res.erreur);
      else router.refresh();
    });
  }

  function appliquer() {
    setErreur(null);
    startTransition(async () => {
      const res = await appliquerLectureAr(commandeId, { arFournisseur: arTexte, dateLivraisonIso: dateLivraison });
      if (!res.ok) {
        setErreur(res.erreur);
        return;
      }
      onApplique(arTexte.trim(), dateLivraison);
      setLecture(null);
      router.refresh();
    });
  }

  const e = lecture?.extraction;

  return (
    <div className="mb-4 rounded-xl border border-slate-200 p-3">
      <p className="mb-2 text-sm font-bold text-slate-900">Accusé de réception</p>
      {fichiers.length === 0 ? (
        <p className="mb-3 text-sm text-slate-400">Aucun accusé de réception joint.</p>
      ) : (
        <ul className="mb-3 space-y-1.5">
          {fichiers.map((f) => (
            <li key={f.chemin} className="flex items-center gap-2 rounded-lg bg-slate-50 px-2 py-1.5 text-sm">
              <FileText className="h-4 w-4 shrink-0 text-slate-400" strokeWidth={2} />
              <button type="button" onClick={() => ouvrir(f.chemin)} className="min-w-0 flex-1 truncate text-left font-medium text-slate-700 hover:underline">
                {f.nom}
              </button>
              <span className="shrink-0 text-xs text-slate-400">{f.ajoute_le}</span>
              <button
                type="button"
                onClick={() => lire(f.chemin)}
                disabled={pending}
                title="Lire l'accusé de réception"
                className="shrink-0 rounded p-1 text-brand-green hover:bg-green-50 disabled:opacity-40"
              >
                <ScanText className="h-4 w-4" strokeWidth={2} />
              </button>
              <button type="button" onClick={() => supprimer(f.chemin)} disabled={pending} className="shrink-0 rounded p-1 text-red-500 hover:bg-red-50 disabled:opacity-40">
                <Trash2 className="h-4 w-4" strokeWidth={2} />
              </button>
            </li>
          ))}
        </ul>
      )}

      <input ref={input} type="file" accept="application/pdf,image/jpeg,image/png" multiple className="hidden" onChange={(ev) => envoyer(ev.target.files)} />
      <button
        type="button"
        onClick={() => input.current?.click()}
        disabled={pending}
        className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-sm font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50 disabled:opacity-60"
      >
        <Paperclip className="h-4 w-4" strokeWidth={2} />
        Joindre l&apos;accusé de réception
      </button>
      <p className="mt-1 text-xs text-slate-400">PDF, JPG ou PNG. La lecture propose le n° d&apos;AR, la date de livraison et contrôle les lignes.</p>

      {lectureEnCours && <p className="mt-3 text-sm text-slate-500">Lecture de l&apos;accusé de réception…</p>}
      {erreur && <p className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{erreur}</p>}

      {lecture && e && (
        <div className="mt-3 space-y-3 rounded-xl bg-slate-50 p-3">
          <div className="grid gap-x-4 gap-y-1 text-sm sm:grid-cols-2">
            <p><span className="text-slate-500">N° AR :</span> {e.numero_ar || "—"}</p>
            <p><span className="text-slate-500">Date AR :</span> {e.date_ar || "—"}</p>
            <p><span className="text-slate-500">Réf. commande :</span> {e.reference_commande || "—"}</p>
            <p><span className="text-slate-500">Livraison confirmée :</span> {e.date_livraison || "—"}</p>
            <p>
              <span className="text-slate-500">Montant HT :</span> {e.montant_ht !== null ? `${e.montant_ht.toFixed(2)} €` : "—"}
              <span className="text-slate-400"> (commande : {lecture.totalCommande.toFixed(2)} €)</span>
            </p>
            <p><span className="text-slate-500">Lignes lues :</span> {e.lignes.length}</p>
          </div>

          {lecture.ecarts.length === 0 ? (
            <p className="flex items-center gap-2 rounded-lg bg-green-50 px-3 py-2 text-sm font-semibold text-brand-green-dark">
              <CheckCircle2 className="h-4 w-4" /> Conforme à la commande.
            </p>
          ) : (
            <ul className="space-y-1">
              {lecture.ecarts.map((x) => (
                <li key={x} className="flex items-start gap-2 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">
                  <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" /> {x}
                </li>
              ))}
            </ul>
          )}

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="ar-texte" className={ETIQUETTE}>AR fournisseur</label>
              <input id="ar-texte" value={arTexte} onChange={(ev) => setArTexte(ev.target.value)} className={CHAMP} />
            </div>
            <div>
              <label htmlFor="ar-date-livraison" className={ETIQUETTE}>Date de livraison prévue</label>
              <input id="ar-date-livraison" type="date" value={dateLivraison} onChange={(ev) => setDateLivraison(ev.target.value)} className={CHAMP} />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setLecture(null)}
              className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50"
            >
              Ignorer
            </button>
            <button
              type="button"
              onClick={appliquer}
              disabled={pending}
              className="rounded-xl bg-brand-green px-4 py-2 text-sm font-semibold text-white hover:bg-brand-green-dark disabled:opacity-60"
            >
              Appliquer au suivi
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
