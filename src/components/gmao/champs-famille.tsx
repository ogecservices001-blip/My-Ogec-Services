"use client";

import { ListeRecherche } from "@/components/liste-recherche";
import { useState, type Dispatch, type SetStateAction } from "react";
import { ajouterMarqueFamille } from "@/app/(app)/gmao/actions";
import {
  CLES_CHAMPS_FIXES_EQUIPEMENT,
  type ChampEnTete,
  type ChampListeLigne,
  type ChampsEnTeteEquipement,
  type ReferenceHoraire,
} from "@/lib/gmao/types";
import { formaterDate, dateFrVersIso } from "@/lib/format";
import { OcrScanButton } from "./ocr-scan-button";
import { usePhotosOcr } from "./photos-ocr";

/// Champs sans bouton OCR — rien à scanner sur une plaque signalétique
/// pour une date de contrôle, un n° de bordereau, une valeur déjà
/// couverte par un autre champ (charge réfrigérant, puissance), ou un
/// champ fixe du formulaire d'ajout (nom technicien, dates, fréquence
/// — jamais sur une plaque signalétique non plus).
const SANS_OCR = new Set([
  "chargeRefrigerant",
  "puissance",
  "dateDernierControle",
  "dateProchainControle",
  "numDernierBordereau",
  "dateDernierControleDesenfumage",
  "dateProchainControleDesenfumage",
  ...CLES_CHAMPS_FIXES_EQUIPEMENT,
]);

/// Lus sur les photos d'un BI par le bureau, même s'ils n'ont pas de bouton
/// OCR sur le terrain.
const OCR_PHOTOS_BI = new Set(["chargeRefrigerant", "puissance"]);

const normaliserOcr = (t: string) => t.toLowerCase().replace(/[^a-z0-9]/g, "");

/// Ligne lue sur une plaque → option de la liste qu'elle contient (la plus
/// longue), sinon le texte lu tel quel.
function optionLue(texte: string, options: string[]): string {
  const lu = normaliserOcr(texte);
  const trouvee = options
    .filter(
      (o) =>
        normaliserOcr(o) &&
        (lu.includes(normaliserOcr(o)) || normaliserOcr(o) === lu),
    )
    .sort((a, b) => normaliserOcr(b).length - normaliserOcr(a).length)[0];
  return trouvee ?? texte.trim();
}

/// Un champ d'en-tête spécifique à une famille (texte ou liste de choix
/// — la valeur existante est toujours proposée même si absente de la
/// liste officielle, cf. `optionsAvec` côté Flutter). Un champ dont la
/// clé commence par "date" (convention déjà utilisée partout dans
/// l'app : dateMES, dateDernierControle...) s'affiche avec un
/// calendrier plutôt qu'un champ texte libre.
export function ChampEnTeteField({
  champ,
  valeur,
  onChange,
  familleId,
  lectureSeule = false,
}: {
  champ: ChampEnTete;
  valeur: string | ChampListeLigne[] | undefined;
  onChange: (v: string) => void;
  /// Famille de l'équipement : permet d'ajouter une marque sur le terrain.
  familleId?: string;
  /// Champ réservé au bureau : affiché, non modifiable.
  lectureSeule?: boolean;
}) {
  const v = typeof valeur === "string" ? valeur : "";
  const photosBi = usePhotosOcr();

  const [marquesAjoutees, setMarquesAjoutees] = useState<string[]>([]);
  const [erreurMarque, setErreurMarque] = useState<string | null>(null);
  if (lectureSeule) {
    return (
      <div>
        <label className="mb-1 block text-xs font-medium text-slate-600">
          {champ.label}
          {champ.unite ? ` (${champ.unite})` : ""}
        </label>
        <p className="rounded-lg border border-slate-100 bg-slate-50 px-3 py-2 text-sm text-slate-600">
          {v || "—"}{" "}
          <span className="text-xs text-slate-400">
            · modifiable par le bureau
          </span>
        </p>
      </div>
    );
  }
  // Marque : toujours une liste avec recherche, où le technicien peut ajouter
  // une marque à la famille (sans doublon).
  if (champ.cle === "marque" && familleId) {
    const toutes = [
      ...new Set([...champ.options, ...marquesAjoutees, ...(v ? [v] : [])]),
    ].sort((a, b) => a.localeCompare(b, "fr"));
    return (
      <div>
        <label className="mb-1 block text-xs font-medium text-slate-600">
          {champ.label}
        </label>
        <div className="flex items-center gap-1.5">
          <div className="min-w-0 flex-1">
            <ListeRecherche
              valeur={v}
              onChange={onChange}
              placeholder="Tape pour chercher la marque"
              vide="Aucune marque"
              options={toutes.map((o) => ({ valeur: o, label: o }))}
              libelleCreer={(s) => `+ Ajouter la marque « ${s} »`}
              onCreer={async (saisie) => {
                setErreurMarque(null);
                const res = await ajouterMarqueFamille(familleId, saisie);
                if (!res.ok) {
                  setErreurMarque(res.erreur);
                  return;
                }
                setMarquesAjoutees((prev) => [...prev, res.marque]);
                onChange(res.marque);
              }}
            />
          </div>
          {photosBi && (
            <OcrScanButton
              onRecognized={(t) => onChange(optionLue(t, toutes))}
            />
          )}
        </div>
        {erreurMarque && (
          <p className="mt-1 text-xs text-red-600">{erreurMarque}</p>
        )}
      </div>
    );
  }

  if (champ.options.length === 0) {
    const estDate = champ.cle.toLowerCase().startsWith("date");
    return (
      <div>
        <label className="mb-1 block text-xs font-medium text-slate-600">
          {champ.label}
          {champ.unite ? ` (${champ.unite})` : ""}
        </label>
        <div className="flex items-center gap-1.5">
          <input
            type={estDate ? "date" : undefined}
            value={estDate ? dateFrVersIso(v) : v}
            onChange={(e) =>
              onChange(estDate ? formaterDate(e.target.value) : e.target.value)
            }
            inputMode={champ.numerique ? "decimal" : undefined}
            className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-brand-green focus:ring-2 focus:ring-brand-green/20"
          />
          {(!SANS_OCR.has(champ.cle) ||
            (photosBi && OCR_PHOTOS_BI.has(champ.cle))) && (
            <OcrScanButton onRecognized={onChange} />
          )}
        </div>
      </div>
    );
  }

  const options =
    v && !champ.options.includes(v) ? [...champ.options, v] : champ.options;
  // Liste longue (marque, réfrigérant, technicien...) : avec recherche.
  if (options.length > 6) {
    return (
      <div>
        <label className="mb-1 block text-xs font-medium text-slate-600">
          {champ.label}
        </label>
        <div className="flex items-center gap-1.5">
          <div className="min-w-0 flex-1">
            <ListeRecherche
              valeur={v}
              onChange={onChange}
              placeholder="Tape pour chercher"
              options={options.map((o) => ({ valeur: o, label: o }))}
            />
          </div>
          {photosBi && (
            <OcrScanButton
              onRecognized={(t) => onChange(optionLue(t, options))}
            />
          )}
        </div>
      </div>
    );
  }
  return (
    <div>
      <label className="mb-1 block text-xs font-medium text-slate-600">
        {champ.label}
      </label>
      <div className="flex items-center gap-1.5">
        <select
          value={v}
          onChange={(e) => onChange(e.target.value)}
          className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-brand-green focus:ring-2 focus:ring-brand-green/20"
        >
          <option value="">—</option>
          {options.map((o) => (
            <option key={o} value={o}>
              {o}
            </option>
          ))}
        </select>
        {photosBi && (
          <OcrScanButton
            onRecognized={(t) => onChange(optionLue(t, options))}
          />
        )}
      </div>
    </div>
  );
}

/// Menus déroulants en cascade Type Equipement 2 → 3, dérivés en direct
/// des heures de référence pour la famille (Type Equipement 1 fixe) —
/// remplace l'écran dédié `choisir_type_equipement_23.dart`, cohérent
/// avec la préférence de dériver depuis les champs éditables plutôt
/// que d'ouvrir un picker séparé.
export function TypeEquipementSelects({
  typeEquipement1Fixe,
  references,
  champsEnTete,
  setChampsEnTete,
}: {
  typeEquipement1Fixe: string;
  references: ReferenceHoraire[];
  champsEnTete: ChampsEnTeteEquipement;
  setChampsEnTete: Dispatch<SetStateAction<ChampsEnTeteEquipement>>;
}) {
  const type2Choisi =
    typeof champsEnTete.typeEquipement2 === "string"
      ? champsEnTete.typeEquipement2
      : "";
  const type3Choisi =
    typeof champsEnTete.typeEquipement3 === "string"
      ? champsEnTete.typeEquipement3
      : "";
  const cible1 = typeEquipement1Fixe.trim().toLowerCase();

  // La valeur déjà enregistrée est toujours proposée telle quelle, même
  // si le Référentiel Heures ne la contient pas au caractère près (ex.
  // "2.5 Kw" sur l'équipement vs "2.5 kw" au référentiel) — un <select>
  // HTML exige une correspondance EXACTE pour afficher la sélection,
  // une variante proche de casse ne suffit pas, cf. `optionsAvec` déjà
  // appliqué sur les autres champs à choix (ChampEnTeteField).
  const options2 = [
    ...new Set(
      references
        .filter((r) => r.type_equipement1.trim().toLowerCase() === cible1)
        .map((r) => r.type_equipement2)
        .filter((v) => v.trim().length > 0),
    ),
  ].sort((a, b) => a.localeCompare(b, "fr", { numeric: true }));
  if (type2Choisi && !options2.includes(type2Choisi))
    options2.push(type2Choisi);

  const options3 = type2Choisi
    ? [
        ...new Set(
          references
            .filter(
              (r) =>
                r.type_equipement1.trim().toLowerCase() === cible1 &&
                r.type_equipement2.trim().toLowerCase() ===
                  type2Choisi.trim().toLowerCase(),
            )
            .map((r) => r.type_equipement3)
            .filter((v) => v.trim().length > 0),
        ),
      ].sort((a, b) => a.localeCompare(b, "fr", { numeric: true }))
    : [];
  const type3Libre = Boolean(type2Choisi) && options3.length === 0;
  if (type3Choisi && !options3.includes(type3Choisi))
    options3.push(type3Choisi);

  return (
    <div className="grid grid-cols-2 gap-2">
      <div>
        <label className="mb-1 block text-xs font-medium text-slate-600">
          Type Equipement 2
        </label>
        <ListeRecherche
          valeur={type2Choisi}
          onChange={(v) =>
            setChampsEnTete((prev) => ({
              ...prev,
              typeEquipement2: v,
              typeEquipement3: "",
            }))
          }
          placeholder="Tape pour chercher"
          options={options2.map((v) => ({ valeur: v, label: v }))}
        />
      </div>
      <div>
        <label className="mb-1 block text-xs font-medium text-slate-600">
          Type Equipement 3 {type3Libre ? "(libre, ex. débit)" : "(puissance)"}
        </label>
        {type3Libre ? (
          <input
            value={type3Choisi}
            onChange={(e) =>
              setChampsEnTete((prev) => ({
                ...prev,
                typeEquipement3: e.target.value,
              }))
            }
            placeholder="ex. 5000 m3/h"
            className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-brand-green focus:ring-2 focus:ring-brand-green/20"
          />
        ) : (
          <ListeRecherche
            valeur={type3Choisi}
            onChange={(v) =>
              setChampsEnTete((prev) => ({ ...prev, typeEquipement3: v }))
            }
            disabled={!type2Choisi}
            placeholder={
              type2Choisi ? "Tape pour chercher" : "Choisis d'abord le type 2"
            }
            options={options3.map((v) => ({ valeur: v, label: v }))}
          />
        )}
      </div>
    </div>
  );
}
