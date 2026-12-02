"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { ScanText, X } from "lucide-react";
import { champsFournisseur, type Interlocuteur } from "@/lib/validation/fournisseur";
import { comparerFournisseur, type ChampLu, type ComparaisonFournisseur } from "@/lib/repertoire/comparer-fournisseur";
import { analyserFournisseurDepuisDevis } from "./actions";

const libelle = (cle: string) => champsFournisseur.find((c) => c.cle === cle)?.label ?? cle;

type Props = {
  champs: Record<string, string>;
  interlocuteurs: Interlocuteur[];
  onAppliquer: (valeurs: Partial<Record<ChampLu, string>>, nouveaux: Interlocuteur[]) => void;
};

/// Lit une capture (Ctrl+V), une image ou un PDF du fournisseur et remplit les
/// champs du formulaire ; rien n'est enregistré ici.
export function BoutonCaptureEntreprise(props: Props) {
  const [ouvert, setOuvert] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setOuvert(true)}
        className="inline-flex items-center gap-1.5 rounded-xl bg-white px-4 py-2 text-sm font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50"
      >
        <ScanText className="h-4 w-4" strokeWidth={2} />
        Remplir depuis une capture
      </button>
      {ouvert && <Fenetre {...props} onFermer={() => setOuvert(false)} />}
    </>
  );
}

function Fenetre({ champs, interlocuteurs, onAppliquer, onFermer }: Props & { onFermer: () => void }) {
  const [lecture, startLecture] = useTransition();
  const [erreur, setErreur] = useState<string | null>(null);
  const [apercu, setApercu] = useState<string | null>(null);
  const [resultat, setResultat] = useState<ComparaisonFournisseur | null>(null);
  const [acceptes, setAcceptes] = useState<Set<ChampLu>>(new Set());
  const fichierRef = useRef<HTMLInputElement>(null);
  const enLecture = useRef(false);

  function lire(fichier: File) {
    if (enLecture.current) return;
    enLecture.current = true;
    setErreur(null);
    setResultat(null);
    setAcceptes(new Set());
    setApercu((ancien) => {
      if (ancien) URL.revokeObjectURL(ancien);
      return fichier.type.startsWith("image/") ? URL.createObjectURL(fichier) : null;
    });
    const formData = new FormData();
    formData.set("fichier", fichier);
    startLecture(async () => {
      try {
        const res = await analyserFournisseurDepuisDevis(formData);
        if (!res.ok) setErreur(res.erreur);
        else setResultat(comparerFournisseur(res.resultat, champs, interlocuteurs));
      } catch (e) {
        setErreur(e instanceof Error ? e.message : "Échec de la lecture automatique.");
      } finally {
        enLecture.current = false;
      }
    });
  }

  useEffect(() => {
    function surCollage(e: ClipboardEvent) {
      const fichier = Array.from(e.clipboardData?.files ?? []).find((f) => f.type.startsWith("image/") || f.type === "application/pdf");
      if (!fichier) return;
      e.preventDefault();
      lire(fichier);
    }
    window.addEventListener("paste", surCollage);
    return () => window.removeEventListener("paste", surCollage);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => () => {
    if (apercu) URL.revokeObjectURL(apercu);
  }, [apercu]);

  function appliquer() {
    if (!resultat) return;
    const valeurs: Partial<Record<ChampLu, string>> = {};
    for (const c of resultat.aRemplir) valeurs[c.cle] = c.valeur;
    for (const c of resultat.differents) if (acceptes.has(c.cle)) valeurs[c.cle] = c.apres;
    onAppliquer(valeurs, resultat.interlocuteurs);
    onFermer();
  }

  const rien = resultat && resultat.aRemplir.length === 0 && resultat.differents.length === 0 && resultat.interlocuteurs.length === 0;
  const banque = resultat && [...resultat.aRemplir, ...resultat.differents].some((c) => c.cle === "iban" || c.cle === "bic");

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-900/40 p-4">
      <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-5 shadow-xl">
        <div className="mb-4 flex items-start justify-between gap-3">
          <h2 className="text-lg font-bold text-slate-900">Remplir la fiche depuis une capture</h2>
          <button type="button" onClick={onFermer} className="rounded-lg p-1 text-slate-400 hover:bg-slate-100" title="Fermer">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mb-4 rounded-xl border-2 border-dashed border-slate-200 p-4 text-center">
          {apercu && (
            // eslint-disable-next-line @next/next/no-img-element -- aperçu local (blob:) de la capture collée
            <img src={apercu} alt="Capture collée" className="mx-auto mb-3 max-h-48 rounded-lg" />
          )}
          <p className="text-sm text-slate-600">
            {lecture ? "Lecture en cours…" : "Copie d'écran d'un devis, d'une facture, d'un site web, d'un RIB… : colle-la ici avec Ctrl+V."}
          </p>
          <button
            type="button"
            onClick={() => fichierRef.current?.click()}
            disabled={lecture}
            className="mt-2 text-xs font-semibold text-brand-green hover:underline disabled:opacity-50"
          >
            ou choisir une image / un PDF
          </button>
          <input
            ref={fichierRef}
            type="file"
            accept=".png,.jpg,.jpeg,.webp,.pdf"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) lire(f);
              e.target.value = "";
            }}
          />
        </div>

        {erreur && <p className="mb-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{erreur}</p>}
        {rien && <p className="mb-4 rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-600">Rien de nouveau : la fiche contient déjà ces informations.</p>}

        {resultat && !rien && (
          <>
            {resultat.aRemplir.length > 0 && (
              <div className="mb-4">
                <p className="mb-1 text-xs font-bold uppercase tracking-wide text-slate-500">Champs vides à remplir</p>
                <dl className="divide-y divide-slate-100 rounded-xl border border-slate-200 text-sm">
                  {resultat.aRemplir.map((c) => (
                    <div key={c.cle} className="flex flex-wrap gap-x-2 px-3 py-1.5">
                      <dt className="w-44 shrink-0 text-slate-500">{libelle(c.cle)}</dt>
                      <dd className="min-w-0 break-words font-medium text-slate-900">{c.valeur}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            )}
            {resultat.differents.length > 0 && (
              <div className="mb-4">
                <p className="mb-1 text-xs font-bold uppercase tracking-wide text-orange-700">Déjà remplis autrement : coche pour remplacer</p>
                <div className="divide-y divide-orange-100 rounded-xl border border-orange-200 text-sm">
                  {resultat.differents.map((c) => (
                    <label key={c.cle} className="flex cursor-pointer items-start gap-2 px-3 py-2">
                      <input
                        type="checkbox"
                        checked={acceptes.has(c.cle)}
                        onChange={(e) =>
                          setAcceptes((prev) => {
                            const s = new Set(prev);
                            if (e.target.checked) s.add(c.cle);
                            else s.delete(c.cle);
                            return s;
                          })
                        }
                        className="mt-0.5 h-4 w-4 accent-brand-green"
                      />
                      <span className="min-w-0">
                        <span className="block text-slate-500">{libelle(c.cle)}</span>
                        <span className="break-words text-slate-400 line-through">{c.avant}</span>{" "}
                        <span className="break-words font-semibold text-slate-900">{c.apres}</span>
                      </span>
                    </label>
                  ))}
                </div>
              </div>
            )}
            {resultat.interlocuteurs.length > 0 && (
              <div className="mb-4">
                <p className="mb-1 text-xs font-bold uppercase tracking-wide text-slate-500">Interlocuteurs à ajouter</p>
                <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200 text-sm">
                  {resultat.interlocuteurs.map((i, n) => (
                    <li key={n} className="px-3 py-1.5 text-slate-800">
                      {[i.nom, i.tel, i.portable, i.email].filter(Boolean).join(" · ")}
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {banque && (
              <p className="mb-4 rounded-lg bg-amber-50 px-3 py-2 text-sm font-semibold text-amber-800">
                IBAN / BIC lus automatiquement : vérifie-les caractère par caractère avant d&apos;enregistrer.
              </p>
            )}
            <div className="flex justify-end">
              <button
                type="button"
                onClick={appliquer}
                disabled={lecture}
                className="rounded-xl bg-brand-green px-5 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-brand-green-dark disabled:opacity-60"
              >
                Remplir les champs
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
