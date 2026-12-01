"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import type { ChampListeLigne, ChampsEnTeteEquipement, Equipement, ReferenceHoraire, TypeEquipement } from "@/lib/gmao/types";
import { ChampEnTeteField, TypeEquipementSelects } from "@/components/gmao/champs-famille";
import { ChampListeEditor } from "@/components/gmao/champ-liste-editor";
import { concatTypeEquipement } from "@/lib/gmao/suggestion-reference-horaire";
import { CHAMPS_BLOQUES_TECHNICIEN } from "@/lib/gmao/champs-bloques";
import { modifierInfosEquipement } from "./actions";

export function InfosForm({
  siteId,
  equipement,
  type,
  references,
  nomsTechniciens,
  bloquerChampsBureau,
}: {
  siteId: string;
  equipement: Equipement;
  type: TypeEquipement;
  references: ReferenceHoraire[];
  nomsTechniciens: string[];
  bloquerChampsBureau: boolean;
}) {
  const router = useRouter();
  const [champsEnTete, setChampsEnTete] = useState<ChampsEnTeteEquipement>(equipement.champs_en_tete ?? {});
  const [pending, startTransition] = useTransition();
  const [erreur, setErreur] = useState<string | null>(null);
  const retour = `/gmao/clients/${siteId}/equipements/${equipement.id}`;

  function enregistrer() {
    setErreur(null);
    startTransition(async () => {
      const r = await modifierInfosEquipement(siteId, equipement.id, champsEnTete);
      if (!r.ok) return setErreur(r.erreur);
      router.push(retour);
      router.refresh();
    });
  }

  return (
    <div className="mx-auto max-w-2xl">
      <Link
        href={retour}
        className="mb-4 inline-flex items-center gap-1.5 rounded-lg bg-white px-3 py-1.5 text-sm font-semibold text-slate-600 shadow-sm hover:bg-slate-50"
      >
        <ArrowLeft className="h-4 w-4" strokeWidth={2.5} />
        Retour
      </Link>
      <p className="text-sm font-semibold text-slate-500">
        {type.code} — {type.nom}
      </p>
      <h1 className="mb-1 text-xl font-bold text-slate-900">{equipement.nom}</h1>
      <p className="mb-4 text-xs text-slate-500">Mêmes informations que pendant l&apos;entretien, sans faire de relevé.</p>

      <div className="mb-4 space-y-3 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm">
        {type.type_equipement1_fixe && (
          <>
            <TypeEquipementSelects
              typeEquipement1Fixe={type.type_equipement1_fixe}
              references={references}
              champsEnTete={champsEnTete}
              setChampsEnTete={setChampsEnTete}
            />
            {concatTypeEquipement(champsEnTete) && <p className="text-sm font-bold text-teal-800">{concatTypeEquipement(champsEnTete)}</p>}
          </>
        )}
        {type.champs_en_tete_supplementaires.map((champ) => (
          <ChampEnTeteField
            key={champ.cle}
            familleId={type.id}
            champ={champ.cle === "nomTech" ? { ...champ, options: nomsTechniciens } : champ}
            valeur={champsEnTete[champ.cle]}
            onChange={(v) => setChampsEnTete((prev) => ({ ...prev, [champ.cle]: v }))}
            lectureSeule={bloquerChampsBureau && CHAMPS_BLOQUES_TECHNICIEN.has(champ.cle)}
          />
        ))}
      </div>

      {type.champs_listes.map((def) => (
        <ChampListeEditor
          key={def.cle}
          definition={def}
          lignes={Array.isArray(champsEnTete[def.cle]) ? (champsEnTete[def.cle] as ChampListeLigne[]) : []}
          onChange={(lignes) => setChampsEnTete((prev) => ({ ...prev, [def.cle]: lignes }))}
        />
      ))}

      {erreur && <p className="mb-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{erreur}</p>}
      <div className="sticky bottom-4 mt-4 flex justify-end">
        <button
          onClick={enregistrer}
          disabled={pending}
          className="rounded-xl bg-brand-green px-6 py-2.5 text-sm font-semibold text-white shadow-md hover:bg-brand-green-dark disabled:opacity-60"
        >
          {pending ? "Enregistrement..." : "Enregistrer"}
        </button>
      </div>
    </div>
  );
}
