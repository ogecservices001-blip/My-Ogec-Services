"use server";

import { revalidatePath } from "next/cache";
import { requireProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { conserverChampsBloques } from "@/lib/gmao/champs-bloques";
import type { ChampsEnTeteEquipement } from "@/lib/gmao/types";
import type { ActionResult } from "@/lib/action-result";

/// Informations de l'équipement modifiées hors entretien (consultation) :
/// mêmes champs que pendant le relevé, sans créer de relevé ni compter
/// de visite. Le technicien ne touche jamais aux champs réservés au bureau.
export async function modifierInfosEquipement(
  siteId: string,
  equipementId: string,
  champsSaisis: ChampsEnTeteEquipement,
): Promise<ActionResult> {
  const profile = await requireProfile();
  if (profile.role !== "admin" && profile.role !== "technicien") return { ok: false, erreur: "Accès réservé à l'équipe OGEC." };
  const supabase = await createClient();
  const { data: equipement } = await supabase
    .from("equipements")
    .select("id, type_equipement_id, champs_en_tete")
    .eq("id", equipementId)
    .eq("site_id", siteId)
    .single();
  if (!equipement) return { ok: false, erreur: "Équipement introuvable." };
  const { data: type } = await supabase.from("types_equipement").select("type_equipement1_fixe").eq("id", equipement.type_equipement_id).single();

  const actuels = (equipement.champs_en_tete ?? {}) as ChampsEnTeteEquipement;
  let champs: ChampsEnTeteEquipement = { ...actuels, ...champsSaisis };
  if (type?.type_equipement1_fixe) champs.typeEquipement1 = type.type_equipement1_fixe;
  if (profile.role !== "admin") champs = conserverChampsBloques(champs, actuels);

  const { error } = await supabase.from("equipements").update({ champs_en_tete: champs }).eq("id", equipementId);
  if (error) return { ok: false, erreur: error.message };
  revalidatePath(`/gmao/clients/${siteId}/equipements/${equipementId}`);
  revalidatePath(`/gmao/clients/${siteId}/equipements`);
  return { ok: true };
}
