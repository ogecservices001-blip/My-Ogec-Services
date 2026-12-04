"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ImagePlus, Loader2, Trash2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { PHOTO_TYPES } from "@/lib/bi/constants";
import { today } from "@/lib/bi/format";
import { LienDocument } from "@/components/visionneuse";
import { enregistrerPhotosBI, urlPhotoSignee, type PhotoBureau } from "./actions";

const MAX_PHOTOS = 4;

async function redimensionner(fichier: File, maxDim = 1600): Promise<Blob> {
  const bitmap = await createImageBitmap(fichier);
  const echelle = Math.min(1, maxDim / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * echelle);
  canvas.height = Math.round(bitmap.height * echelle);
  const ctx = canvas.getContext("2d");
  if (!ctx) return fichier;
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve) => canvas.toBlob((b) => resolve(b ?? fichier), "image/jpeg", 0.85));
}

function Vignette({ photo }: { photo: PhotoBureau }) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    urlPhotoSignee(photo.storage_path).then(setUrl);
  }, [photo.storage_path]);
  return (
    <LienDocument href={url ?? undefined} titre={PHOTO_TYPES[photo.type] ?? "Photo"} className="block">
      <div className="h-28 w-28 overflow-hidden rounded-xl bg-slate-100">
        {url && (
          // eslint-disable-next-line @next/next/no-img-element -- URL signée temporaire
          <img src={url} alt="" className="h-28 w-28 object-cover" />
        )}
      </div>
    </LienDocument>
  );
}

export function PhotosValidation({ biId, photosInitiales }: { biId: string; photosInitiales: PhotoBureau[] }) {
  const router = useRouter();
  const [photos, setPhotos] = useState<PhotoBureau[]>(photosInitiales);
  const [typeAjout, setTypeAjout] = useState("autre");
  const [enCours, setEnCours] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  async function enregistrer(nouvelles: PhotoBureau[], cheminSupprime?: string): Promise<boolean> {
    const r = await enregistrerPhotosBI(biId, nouvelles, cheminSupprime);
    if (!r.ok) {
      setErreur(r.erreur);
      return false;
    }
    setPhotos(nouvelles);
    router.refresh();
    return true;
  }

  async function ajouter(fichier: File) {
    setErreur(null);
    if (photos.length >= MAX_PHOTOS) {
      setErreur("4 photos maximum : retire une photo avant d'en ajouter une.");
      return;
    }
    setEnCours(true);
    try {
      const blob = await redimensionner(fichier);
      const chemin = `bureau-${biId}-${crypto.randomUUID()}.jpg`;
      const { error } = await createClient().storage.from("bi-photos").upload(chemin, blob, { contentType: "image/jpeg" });
      if (error) throw error;
      const horodatage = fichier.lastModified ? new Date(fichier.lastModified).toLocaleDateString("fr-FR") : today();
      const ok = await enregistrer([...photos, { type: typeAjout, storage_path: chemin, horodatage }]);
      if (!ok) await createClient().storage.from("bi-photos").remove([chemin]);
    } catch {
      setErreur("La photo n'a pas pu être envoyée. Vérifie le réseau et réessaie.");
    } finally {
      setEnCours(false);
    }
  }

  async function supprimer(i: number) {
    const p = photos[i];
    if (!window.confirm(`Retirer cette photo (${PHOTO_TYPES[p.type] ?? "Photo"}) du BI ? Elle ne sera pas envoyée au client.`)) return;
    setErreur(null);
    setEnCours(true);
    await enregistrer(
      photos.filter((_, k) => k !== i),
      p.storage_path,
    );
    setEnCours(false);
  }

  async function changerType(i: number, type: string) {
    setErreur(null);
    setEnCours(true);
    await enregistrer(photos.map((p, k) => (k === i ? { ...p, type } : p)));
    setEnCours(false);
  }

  return (
    <section className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm">
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-sm font-bold text-slate-900">Photos envoyées au client ({photos.length}/{MAX_PHOTOS})</h2>
        <p className="text-xs text-slate-500">Elles partent dans le PDF du BI à la validation.</p>
      </div>
      <div className="flex flex-wrap gap-3">
        {photos.map((p, i) => (
          <div key={p.storage_path} className="w-28">
            <Vignette photo={p} />
            <select
              value={p.type}
              onChange={(e) => changerType(i, e.target.value)}
              disabled={enCours}
              className="mt-1 w-full rounded-lg border border-slate-200 px-1.5 py-1 text-[11px] text-slate-700"
            >
              {Object.entries(PHOTO_TYPES).map(([v, l]) => (
                <option key={v} value={v}>
                  {l}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => supprimer(i)}
              disabled={enCours}
              className="mt-1 flex w-full items-center justify-center gap-1 rounded-lg border border-red-200 py-1 text-[11px] font-semibold text-red-600 hover:bg-red-50 disabled:opacity-50"
            >
              <Trash2 className="h-3 w-3 text-red-600" strokeWidth={2} />
              Retirer
            </button>
          </div>
        ))}
        {photos.length < MAX_PHOTOS && (
          <div className="flex w-36 flex-col gap-1.5">
            <input
              ref={inputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                e.target.value = "";
                if (f) ajouter(f);
              }}
            />
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              disabled={enCours}
              className="flex h-28 w-full flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed border-slate-300 text-xs font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-50"
            >
              {enCours ? (
                <Loader2 className="h-5 w-5 animate-spin text-slate-500" strokeWidth={2} />
              ) : (
                <ImagePlus className="h-5 w-5 text-slate-500" strokeWidth={2} />
              )}
              Ajouter une photo
            </button>
            <select
              value={typeAjout}
              onChange={(e) => setTypeAjout(e.target.value)}
              className="w-full rounded-lg border border-slate-200 px-1.5 py-1 text-[11px] text-slate-700"
              title="Type de la photo à ajouter"
            >
              {Object.entries(PHOTO_TYPES).map(([v, l]) => (
                <option key={v} value={v}>
                  {l}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>
      {photos.length >= MAX_PHOTOS && (
        <p className="mt-2 text-xs text-slate-500">4 photos maximum : retire une photo pour en ajouter une autre.</p>
      )}
      {erreur && <p className="mt-2 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{erreur}</p>}
    </section>
  );
}
