"use client";

import { useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ExternalLink, Pencil, X } from "lucide-react";
import { ChampEnTeteField } from "@/components/gmao/champs-famille";
import { PhotosOcrContext, type PhotosOcr } from "@/components/gmao/photos-ocr";
import { modifierInfosEquipement } from "@/app/(app)/gmao/clients/[id]/equipements/[equipementId]/infos/actions";
import { CHAMPS_MATERIEL_EXCLUS_BI, PHOTO_TYPES } from "@/lib/bi/constants";
import type { ChampEnTete, ChampsEnTeteEquipement } from "@/lib/gmao/types";
import { lirePhotoBi, urlPhotoSignee, type PhotoBureau } from "./actions";

export type EquipementBi = {
  id: string;
  site_id: string;
  nom: string;
  localisation: string;
  type_equipement_id: string;
  champs_en_tete: ChampsEnTeteEquipement;
};

function valeurChamp(champs: ChampsEnTeteEquipement, cle: string): string {
  const v = champs[cle];
  if (typeof v === "number") return String(v);
  return typeof v === "string" ? v.trim() : "";
}

export function EquipementBureau({
  equipement,
  champsFamille,
  familleId,
  photos,
}: {
  equipement: EquipementBi;
  champsFamille: ChampEnTete[];
  familleId: string;
  photos: PhotoBureau[];
}) {
  const [champs, setChamps] = useState<ChampsEnTeteEquipement>(equipement.champs_en_tete ?? {});
  const [ouvert, setOuvert] = useState(false);
  const [saisie, setSaisie] = useState<ChampsEnTeteEquipement>({});
  const [enCours, setEnCours] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const [enregistre, setEnregistre] = useState(false);
  const lectures = useRef(new Map<string, Promise<{ ok: true; lignes: string[] } | { ok: false; erreur: string }>>());
  const urls = useRef(new Map<string, Promise<string | null>>());

  const editables = champsFamille.filter((c) => !CHAMPS_MATERIEL_EXCLUS_BI.has(c.cle));
  const cles = new Set(editables.map((c) => c.cle));
  const nonRenseigne = "non renseigné";
  const ligne = (libelle: string, cle: string) => (cles.has(cle) || valeurChamp(champs, cle) ? `${libelle} : ${valeurChamp(champs, cle) || nonRenseigne}` : "");
  const lignes = [
    ligne("Marque", "marque"),
    [ligne("Réf. UI", "referenceUInt"), ligne("Réf. UE", "referenceUExt")].filter(Boolean).join(" · "),
    [ligne("N° série UI", "numSerieUInt"), ligne("N° série UE", "numSerieUExt")].filter(Boolean).join(" · "),
  ].filter(Boolean);
  const incomplet = lignes.some((l) => l.includes(nonRenseigne));

  const photosOcr = useMemo<PhotosOcr>(
    () => ({
      photos: photos
        .filter((p) => p.storage_path)
        .map((p, i) => ({ chemin: p.storage_path, libelle: `${i + 1}. ${PHOTO_TYPES[p.type] ?? p.type}` })),
      urlDe: (chemin) => {
        if (!urls.current.has(chemin)) urls.current.set(chemin, urlPhotoSignee(chemin));
        return urls.current.get(chemin)!;
      },
      lire: (chemin) => {
        if (!lectures.current.has(chemin)) {
          const lecture = lirePhotoBi(chemin);
          lecture.then((r) => !r.ok && lectures.current.delete(chemin)).catch(() => lectures.current.delete(chemin));
          lectures.current.set(chemin, lecture);
        }
        return lectures.current.get(chemin)!;
      },
    }),
    [photos],
  );

  function ouvrir() {
    setSaisie(Object.fromEntries(editables.map((c) => [c.cle, valeurChamp(champs, c.cle)])));
    setErreur(null);
    setEnregistre(false);
    setOuvert(true);
  }

  async function enregistrer() {
    setEnCours(true);
    setErreur(null);
    try {
      const r = await modifierInfosEquipement(equipement.site_id, equipement.id, saisie);
      if (!r.ok) {
        setErreur(r.erreur);
        return;
      }
      setChamps((prev) => ({ ...prev, ...saisie }));
      setEnregistre(true);
      setOuvert(false);
    } catch {
      setErreur("Enregistrement impossible. Réessaie.");
    } finally {
      setEnCours(false);
    }
  }

  return (
    <div className="mb-3">
      <div className="flex flex-wrap items-end gap-2">
        <div className={`min-w-0 flex-1 space-y-0.5 text-xs font-semibold ${incomplet ? "text-amber-700" : "text-teal-700"}`}>
          {equipement.localisation && <p>Localisation : {equipement.localisation}</p>}
          {lignes.map((l) => (
            <p key={l} className="break-words">
              {l}
            </p>
          ))}
          {enregistre && <p className="text-green-700">Fiche équipement mise à jour.</p>}
        </div>
        <button
          type="button"
          onClick={ouvrir}
          className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-blue-200 bg-white px-2.5 py-1 text-xs font-semibold text-blue-700 shadow-sm hover:bg-blue-50"
        >
          <Pencil className="h-3.5 w-3.5 text-blue-700" strokeWidth={2} />
          Modifier l&apos;équipement
        </button>
      </div>

      {ouvert && (
        <PhotosOcrContext.Provider value={photosOcr}>
          <div className="fixed inset-0 z-30 flex items-end justify-center bg-slate-900/40 sm:items-center" onClick={() => !enCours && setOuvert(false)}>
            <div
              className="max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-t-2xl bg-white p-5 shadow-xl sm:rounded-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="mb-1 flex items-start justify-between gap-3">
                <div>
                  <p className="text-base font-bold uppercase text-blue-700">{equipement.nom}</p>
                  {equipement.localisation && <p className="text-xs text-slate-500">{equipement.localisation}</p>}
                </div>
                <button
                  type="button"
                  onClick={() => setOuvert(false)}
                  disabled={enCours}
                  className="rounded-lg p-1 text-slate-500 hover:bg-slate-100"
                >
                  <X className="h-5 w-5 text-slate-500" strokeWidth={2} />
                </button>
              </div>
              <p className="mb-4 text-xs text-slate-500">
                {photos.some((p) => p.storage_path)
                  ? "Bouton appareil photo à côté d'un champ → « Photo du BI » pour lire la plaque sur une des photos du technicien."
                  : "Aucune photo sur ce BI : l'appareil photo et la galerie restent disponibles."}{" "}
                Enregistré directement sur la fiche de l&apos;équipement, indépendamment de la validation du BI.
              </p>

              <div className="grid gap-3 sm:grid-cols-2">
                {editables.map((c) => (
                  <ChampEnTeteField
                    key={c.cle}
                    familleId={familleId}
                    champ={c}
                    valeur={typeof saisie[c.cle] === "string" ? (saisie[c.cle] as string) : ""}
                    onChange={(v) => setSaisie((prev) => ({ ...prev, [c.cle]: v }))}
                  />
                ))}
              </div>

              {erreur && <p className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{erreur}</p>}

              <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
                <Link
                  href={`/gmao/clients/${equipement.site_id}/equipements/${equipement.id}/modifier`}
                  target="_blank"
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900"
                >
                  <ExternalLink className="h-3.5 w-3.5 text-slate-600" strokeWidth={2} />
                  Fiche complète de l&apos;équipement
                </Link>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setOuvert(false)}
                    disabled={enCours}
                    className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50"
                  >
                    Annuler
                  </button>
                  <button
                    type="button"
                    onClick={enregistrer}
                    disabled={enCours}
                    className="rounded-lg bg-brand-green px-4 py-2 text-sm font-semibold text-white hover:bg-brand-green-dark disabled:opacity-60"
                  >
                    {enCours ? "Enregistrement..." : "Enregistrer"}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </PhotosOcrContext.Provider>
      )}
    </div>
  );
}
