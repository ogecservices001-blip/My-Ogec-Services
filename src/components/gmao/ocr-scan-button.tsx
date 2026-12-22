"use client";

import { useEffect, useRef, useState } from "react";
import { Camera, ClipboardList, ClipboardPaste, ImageIcon, Loader2, X } from "lucide-react";
import { usePhotosOcr } from "@/components/gmao/photos-ocr";

/// Bouton "scanner" à poser à côté d'un champ texte (référence, n° de
/// série...) — prend une photo de l'étiquette/plaque signalétique et
/// propose au technicien les lignes de texte reconnues pour remplir le
/// champ. Port web de ocr_scan_button.dart : Google ML Kit (natif) →
/// Google Cloud Vision appelé côté serveur (/gmao/ocr) — Tesseract.js
/// (dans le navigateur) essayé en premier s'est révélé trop lent et
/// imprécis en usage réel.
export function OcrScanButton({ onRecognized }: { onRecognized: (texte: string) => void }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const galerieRef = useRef<HTMLInputElement>(null);
  const [choix, setChoix] = useState(false);
  const [enCours, setEnCours] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const [lignes, setLignes] = useState<string[] | null>(null);
  const photosOcr = usePhotosOcr();
  const [choixPhotoBi, setChoixPhotoBi] = useState(false);
  const [zoneCollage, setZoneCollage] = useState(false);

  async function collerCapture() {
    setErreur(null);
    try {
      const elements = await navigator.clipboard.read();
      for (const element of elements) {
        const type = element.types.find((t) => t.startsWith("image/"));
        if (type) {
          const blob = await element.getType(type);
          traiter(new File([blob], "capture.png", { type }));
          return;
        }
      }
      setZoneCollage(true);
    } catch {
      setZoneCollage(true);
    }
  }

  /// Réduit la photo avant envoi — plus rapide à transférer, et Cloud
  /// Vision n'a pas besoin de la pleine résolution pour lire du texte.
  async function redimensionner(fichier: File, maxDim = 1600): Promise<Blob> {
    const bitmap = await createImageBitmap(fichier);
    const echelle = Math.min(1, maxDim / Math.max(bitmap.width, bitmap.height));
    const largeur = Math.round(bitmap.width * echelle);
    const hauteur = Math.round(bitmap.height * echelle);
    const canvas = document.createElement("canvas");
    canvas.width = largeur;
    canvas.height = hauteur;
    const ctx = canvas.getContext("2d");
    if (!ctx) return fichier;
    ctx.drawImage(bitmap, 0, 0, largeur, hauteur);
    return new Promise((resolve) => {
      canvas.toBlob((blob) => resolve(blob ?? fichier), "image/jpeg", 0.85);
    });
  }

  function proposer(lignesTrouvees: string[]) {
    if (lignesTrouvees.length === 0) {
      setErreur("Aucun texte reconnu sur la photo.");
    } else if (lignesTrouvees.length === 1) {
      onRecognized(lignesTrouvees[0]);
    } else {
      setLignes(lignesTrouvees);
    }
  }

  async function traiterPhotoBi(chemin: string) {
    if (!photosOcr) return;
    setChoixPhotoBi(false);
    setEnCours(true);
    setErreur(null);
    try {
      const r = await photosOcr.lire(chemin);
      if (r.ok) proposer(r.lignes);
      else setErreur(r.erreur);
    } catch {
      setErreur("Échec de la lecture.");
    } finally {
      setEnCours(false);
    }
  }

  async function traiter(fichier: File) {
    setEnCours(true);
    setErreur(null);
    try {
      const blob = await redimensionner(fichier);
      const donnees = new FormData();
      donnees.append("image", blob, "photo.jpg");
      const res = await fetch("/gmao/ocr", { method: "POST", body: donnees });
      if (!res.ok) throw new Error();
      const data: { lignes?: string[]; erreur?: string } = await res.json();
      proposer(data.lignes ?? []);
    } catch {
      setErreur("Échec de la lecture.");
    } finally {
      setEnCours(false);
    }
  }

  return (
    <span className="relative inline-flex">
      {[
        { ref: inputRef, appareil: true },
        { ref: galerieRef, appareil: false },
      ].map(({ ref, appareil }) => (
        <input
          key={String(appareil)}
          ref={ref}
          type="file"
          accept="image/*"
          capture={appareil ? "environment" : undefined}
          className="hidden"
          onChange={(e) => {
            const fichier = e.target.files?.[0];
            e.target.value = "";
            if (fichier) traiter(fichier);
          }}
        />
      ))}
      <button
        type="button"
        onClick={() => {
          setErreur(null);
          setChoix((v) => !v);
        }}
        disabled={enCours}
        title="Scanner (OCR)"
        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-50"
      >
        {enCours ? (
          <Loader2 className="h-4 w-4 animate-spin" strokeWidth={2} />
        ) : (
          <Camera className="h-4 w-4" strokeWidth={2} />
        )}
      </button>

      {choix && (
        <>
          <div className="fixed inset-0 z-30" onClick={() => setChoix(false)} />
          <div className="absolute right-0 top-full z-40 mt-1 w-56 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-lg">
            {photosOcr && photosOcr.photos.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setChoix(false);
                  setChoixPhotoBi(true);
                }}
                className="flex w-full items-center gap-2 border-b border-slate-100 px-4 py-3 text-left text-sm font-semibold text-blue-700 hover:bg-blue-50"
              >
                <ClipboardList className="h-4 w-4" strokeWidth={2} />
                Photo du BI
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setChoix(false);
                collerCapture();
              }}
              className="flex w-full items-center gap-2 border-b border-slate-100 px-4 py-3 text-left text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              <ClipboardPaste className="h-4 w-4 text-slate-500" strokeWidth={2} />
              Coller une capture d&apos;écran
            </button>
            {[
              { libelle: "Prendre une photo", Icone: Camera, ref: inputRef },
              { libelle: "Choisir dans la galerie", Icone: ImageIcon, ref: galerieRef },
            ].map(({ libelle, Icone, ref }) => (
              <button
                key={libelle}
                type="button"
                onClick={() => {
                  setChoix(false);
                  ref.current?.click();
                }}
                className="flex w-full items-center gap-2 px-4 py-3 text-left text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                <Icone className="h-4 w-4 text-slate-500" strokeWidth={2} />
                {libelle}
              </button>
            ))}
          </div>
        </>
      )}

      {erreur && (
        <p className="absolute right-0 top-full z-10 mt-1 w-48 rounded-lg bg-red-50 px-2.5 py-1.5 text-xs text-red-700 shadow-md">
          {erreur}
        </p>
      )}

      {zoneCollage && (
        <div className="fixed inset-0 z-40 flex items-end justify-center bg-slate-900/40 sm:items-center" onClick={() => setZoneCollage(false)}>
          <div className="w-full max-w-sm rounded-t-2xl bg-white p-4 shadow-xl sm:rounded-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="mb-3 flex items-center justify-between">
              <p className="text-sm font-bold text-slate-900">Coller une capture d&apos;écran</p>
              <button type="button" onClick={() => setZoneCollage(false)} className="rounded-lg p-1 text-slate-500 hover:bg-slate-100">
                <X className="h-4 w-4" strokeWidth={2} />
              </button>
            </div>
            <div
              tabIndex={0}
              autoFocus
              onPaste={(e) => {
                const fichier = Array.from(e.clipboardData?.files ?? []).find((f) => f.type.startsWith("image/"));
                if (!fichier) {
                  setErreur("Pas d'image dans le presse-papiers : fais d'abord ta capture d'écran.");
                  setZoneCollage(false);
                  return;
                }
                e.preventDefault();
                setZoneCollage(false);
                traiter(fichier);
              }}
              className="flex h-32 items-center justify-center rounded-xl border-2 border-dashed border-slate-300 px-4 text-center text-sm text-slate-500 outline-none focus:border-brand-green"
            >
              Fais ta capture d&apos;écran (Windows + Maj + S), clique ici puis Ctrl+V.
            </div>
          </div>
        </div>
      )}

      {choixPhotoBi && photosOcr && (
        <div
          className="fixed inset-0 z-40 flex items-end justify-center bg-slate-900/40 sm:items-center"
          onClick={() => setChoixPhotoBi(false)}
        >
          <div
            className="max-h-[85vh] w-full max-w-2xl overflow-y-auto rounded-t-2xl bg-white p-4 shadow-xl sm:rounded-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between">
              <p className="text-sm font-bold text-slate-900">Choisir la photo à lire</p>
              <button
                type="button"
                onClick={() => setChoixPhotoBi(false)}
                className="rounded-lg p-1 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-4 w-4" strokeWidth={2} />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {photosOcr.photos.map((p) => (
                <VignettePhotoBi
                  key={p.chemin}
                  chemin={p.chemin}
                  libelle={p.libelle}
                  urlDe={photosOcr.urlDe}
                  onChoisir={() => traiterPhotoBi(p.chemin)}
                />
              ))}
            </div>
          </div>
        </div>
      )}

      {lignes && (
        <div
          className="fixed inset-0 z-40 flex items-end justify-center bg-slate-900/40 sm:items-center"
          onClick={() => setLignes(null)}
        >
          <div
            className="w-full max-w-sm rounded-t-2xl bg-white p-4 shadow-xl sm:rounded-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <p className="mb-2 text-sm font-bold text-slate-900">
              Texte reconnu — choisir la ligne à utiliser
            </p>
            <div className="max-h-64 space-y-1 overflow-y-auto">
              {lignes.map((l, i) => (
                <button
                  key={i}
                  onClick={() => {
                    onRecognized(l);
                    setLignes(null);
                  }}
                  className="block w-full rounded-lg px-3 py-2 text-left text-sm hover:bg-slate-50"
                >
                  {l}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </span>
  );
}

function VignettePhotoBi({
  chemin,
  libelle,
  urlDe,
  onChoisir,
}: {
  chemin: string;
  libelle: string;
  urlDe: (chemin: string) => Promise<string | null>;
  onChoisir: () => void;
}) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    let actif = true;
    urlDe(chemin).then((u) => {
      if (actif) setUrl(u);
    });
    return () => {
      actif = false;
    };
  }, [chemin, urlDe]);
  return (
    <button
      type="button"
      onClick={onChoisir}
      className="overflow-hidden rounded-xl border border-slate-200 text-left hover:border-blue-500 hover:ring-2 hover:ring-blue-200"
    >
      <div className="flex aspect-[4/3] items-center justify-center bg-slate-100">
        {url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={url} alt={libelle} className="h-full w-full object-cover" />
        ) : (
          <Loader2 className="h-5 w-5 animate-spin text-slate-400" strokeWidth={2} />
        )}
      </div>
      <p className="truncate px-2 py-1.5 text-xs font-medium text-slate-700">{libelle}</p>
    </button>
  );
}
