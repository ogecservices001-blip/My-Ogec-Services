"use client";

import { useRef, useState } from "react";
import { FileText, Loader2, X } from "lucide-react";
import { lireContrat } from "./actions";
import { TYPES_EQUIPEMENT_CONTRAT, type ContratLuResultat, type EquipementContrat, type HeuresContrat, type PointAVerifier } from "@/lib/repertoire/contrat-lu";
import type { SiteInput } from "@/lib/validation/site";

export function BoutonLireContrat({ surLu }: { surLu: (lu: ContratLuResultat) => void }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [lecture, setLecture] = useState(false);
  const [erreur, setErreur] = useState("");

  async function lire(fichier: File) {
    setErreur("");
    setLecture(true);
    const donnees = new FormData();
    donnees.append("fichier", fichier);
    try {
      const r = await lireContrat(donnees);
      if (r.ok) surLu(r.lu);
      else setErreur(r.erreur);
    } catch (e) {
      setErreur(e instanceof Error ? e.message : "Échec de la lecture du contrat.");
    } finally {
      setLecture(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  return (
    <div className="flex flex-col gap-1">
      <input
        ref={inputRef}
        type="file"
        accept="application/pdf,image/png,image/jpeg,image/webp"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void lire(f);
        }}
      />
      <button
        type="button"
        disabled={lecture}
        onClick={() => inputRef.current?.click()}
        className="inline-flex items-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 px-4 py-2 text-sm font-semibold text-blue-800 shadow-sm transition hover:bg-blue-100 disabled:opacity-60"
      >
        {lecture ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileText className="h-4 w-4" />}
        {lecture ? "Lecture du contrat… (jusqu'à une minute)" : "Lire un contrat"}
      </button>
      {erreur && <p className="text-xs text-red-600">{erreur}</p>}
    </div>
  );
}

const h = (v: number) => `${v.toLocaleString("fr-FR", { maximumFractionDigits: 2 })} h`;

export function HeuresCalculees({ heures }: { heures: HeuresContrat }) {
  if (!heures.visites.length && !heures.sansReference.length && !heures.sansFrequence.length) return null;
  return (
    <div className="mt-3 rounded-lg border border-orange-200 bg-white px-3 py-2 text-xs text-slate-700">
      <p className="mb-1 font-semibold text-slate-800">Heures d&apos;entretien calculées (Référentiel, appareils retenus)</p>
      {heures.visites.length > 0 && (
        <table className="w-full">
          <thead className="text-left text-slate-500">
            <tr>
              <th className="py-0.5 pr-2 font-medium">Visite</th>
              <th className="py-0.5 pr-2 text-center font-medium">Appareils</th>
              <th className="py-0.5 pr-2 text-right font-medium">Tech / visite</th>
              <th className="py-0.5 pr-2 text-right font-medium">Assist. / visite</th>
              <th className="py-0.5 pr-2 text-center font-medium">Fois / an</th>
              <th className="py-0.5 pr-2 text-right font-medium">Tech / an</th>
              <th className="py-0.5 text-right font-medium">Assist. / an</th>
            </tr>
          </thead>
          <tbody>
            {heures.visites.map((v) => (
              <tr key={v.libelle} className="border-t border-slate-100">
                <td className="py-0.5 pr-2">{v.libelle}</td>
                <td className="py-0.5 pr-2 text-center">{v.nbAppareils}</td>
                <td className="py-0.5 pr-2 text-right">{h(v.tech)}</td>
                <td className="py-0.5 pr-2 text-right">{h(v.assistant)}</td>
                <td className="py-0.5 pr-2 text-center">{v.parAn}</td>
                <td className="py-0.5 pr-2 text-right">{h(v.tech * v.parAn)}</td>
                <td className="py-0.5 text-right">{h(v.assistant * v.parAn)}</td>
              </tr>
            ))}
            <tr className="border-t border-slate-300 font-semibold text-slate-900">
              <td className="py-0.5 pr-2" colSpan={5}>
                Total annuel
              </td>
              <td className="py-0.5 pr-2 text-right">{h(heures.totalTech)}</td>
              <td className="py-0.5 text-right">{h(heures.totalAssistant)}</td>
            </tr>
          </tbody>
        </table>
      )}
      {heures.sansFrequence.length > 0 && <p className="mt-1 text-red-700">Sans fréquence (1, 2, 4 ou 12), non comptés : {heures.sansFrequence.join(", ")}.</p>}
      {heures.sansReference.length > 0 && <p className="mt-1 text-red-700">Pas de référence horaire au Référentiel, non comptés : {heures.sansReference.join(", ")}.</p>}
      {heures.approchees.length > 0 && <p className="mt-1 text-orange-800">Taille approchée (référence immédiatement au-dessus) : {heures.approchees.join(", ")}.</p>}
    </div>
  );
}

export function RapportContrat({ points, nbEquipements, heures, allerA, fermer }: { points: PointAVerifier[]; nbEquipements: number; heures: HeuresContrat; allerA: (cle: keyof SiteInput) => void; fermer: () => void }) {
  return (
    <div className="mb-5 rounded-xl border border-orange-200 bg-orange-50 px-4 py-3 text-sm text-orange-900">
      <div className="mb-2 flex items-start justify-between gap-3">
        <p className="font-semibold">
          Contrat lu : champs remplis{nbEquipements ? `, ${nbEquipements} équipement(s) en bas du formulaire` : ""}. Ce qui manque ou est à vérifier :
        </p>
        <button type="button" onClick={fermer} aria-label="Fermer" className="text-orange-700 hover:text-orange-900">
          <X className="h-4 w-4" />
        </button>
      </div>
      <ul className="list-disc space-y-1 pl-5">
        {points.map((p, i) => (
          <li key={i}>
            {p.cle ? (
              <button type="button" onClick={() => allerA(p.cle!)} className="text-left underline decoration-orange-300 underline-offset-2 hover:decoration-orange-700">
                {p.texte}
              </button>
            ) : (
              p.texte
            )}
          </li>
        ))}
      </ul>
      <HeuresCalculees heures={heures} />
      <p className="mt-2 text-xs text-orange-800">Rien n&apos;est enregistré tant que tu ne cliques pas sur « Enregistrer ».</p>
    </div>
  );
}

const FAMILLE1_PAR_TYPE: Record<string, string> = {
  mod_uevrv: "Groupe VRV",
  mod_uivrv: "Unité intérieure VRV",
  mod_split: "Split Autonome",
  mod_ext_ed_mono: "Extracteur",
  mod_ext_ed: "Extracteur",
  mod_ext_ec: "Extracteur",
};

const CHAMPS_TEXTE: { cle: keyof EquipementContrat; titre: string; largeur: string }[] = [
  { cle: "nom", titre: "Nom", largeur: "w-24" },
  { cle: "groupe", titre: "Groupe", largeur: "w-36" },
  { cle: "marque", titre: "Marque", largeur: "w-36" },
  { cle: "reference", titre: "Référence", largeur: "w-40" },
  { cle: "famille2", titre: "Type Eq 2", largeur: "w-32" },
  { cle: "famille3", titre: "Type Eq 3", largeur: "w-28" },
  { cle: "frequence", titre: "Fréq./an", largeur: "w-16" },
];

export function TableauEquipementsContrat({ lignes, changer }: { lignes: EquipementContrat[]; changer: (lignes: EquipementContrat[]) => void }) {
  const maj = (i: number, modif: Partial<EquipementContrat>) => changer(lignes.map((l, j) => (j === i ? { ...l, ...modif } : l)));
  const retenus = lignes.filter((l) => l.inclus).length;
  const champClasse = "w-full rounded-md border border-slate-200 px-2 py-1 text-xs outline-none focus:border-brand-green focus:ring-2 focus:ring-brand-green/20";

  return (
    <div className="mb-1">
      <h2 className="mb-1 border-t border-slate-100 pt-4 text-xs font-bold uppercase tracking-wide text-slate-500">Équipements lus dans le contrat</h2>
      <p className="mb-2 text-xs text-slate-500">
        {retenus} / {lignes.length} retenus — créés avec le site à l&apos;enregistrement, numérotés dans l&apos;ordre (N°Affaire-01, -02…). Fréquences tirées des gammes de l&apos;annexe II (voir l&apos;encadré orange).
      </p>
      <div className="overflow-x-auto rounded-lg border border-slate-200">
        <table className="min-w-full text-xs">
          <thead className="bg-slate-50 text-left text-slate-500">
            <tr>
              <th className="px-2 py-1.5">
                <input type="checkbox" checked={retenus === lignes.length} onChange={(e) => changer(lignes.map((l) => ({ ...l, inclus: e.target.checked })))} aria-label="Tout retenir" />
              </th>
              <th className="px-2 py-1.5">{CHAMPS_TEXTE[0].titre}</th>
              <th className="px-2 py-1.5">Type</th>
              {CHAMPS_TEXTE.slice(1).map((c) => (
                <th key={c.cle} className="px-2 py-1.5">
                  {c.titre}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {lignes.map((l, i) => (
              <tr key={i} className={`border-t border-slate-100 ${l.inclus ? "" : "opacity-40"}`}>
                <td className="px-2 py-1">
                  <input type="checkbox" checked={l.inclus} onChange={(e) => maj(i, { inclus: e.target.checked })} aria-label={`Retenir ${l.nom}`} />
                </td>
                <td className="px-1 py-1">
                  <div className={CHAMPS_TEXTE[0].largeur}>
                    <input value={l.nom} onChange={(e) => maj(i, { nom: e.target.value })} className={champClasse} />
                  </div>
                </td>
                <td className="px-1 py-1">
                  <select
                    value={l.type_equipement_id}
                    onChange={(e) => maj(i, { type_equipement_id: e.target.value, famille1: FAMILLE1_PAR_TYPE[e.target.value] ?? l.famille1 })}
                    className={`w-44 ${champClasse} ${l.inclus && !l.type_equipement_id ? "border-red-300" : ""}`}
                  >
                    <option value="">— à choisir —</option>
                    {TYPES_EQUIPEMENT_CONTRAT.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.libelle}
                      </option>
                    ))}
                  </select>
                </td>
                {CHAMPS_TEXTE.slice(1).map((c) => (
                  <td key={c.cle} className="px-1 py-1">
                    <div className={c.largeur}>
                      <input value={String(l[c.cle])} onChange={(e) => maj(i, { [c.cle]: e.target.value })} className={champClasse} />
                    </div>
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
