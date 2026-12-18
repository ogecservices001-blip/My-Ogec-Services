"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireAdmin } from "@/lib/auth";
import { siteSchema } from "@/lib/validation/site";
import { estHorsContrat } from "@/lib/repertoire/numero-affaire";
import type { ActionResult } from "@/lib/action-result";
import { TYPES_EQUIPEMENT_CONTRAT, type ContratLuResultat, type EquipementContrat } from "@/lib/repertoire/contrat-lu";
import { lireContratDepuisFichier } from "@/lib/repertoire/contrat-ocr";

export async function lireContrat(formData: FormData): Promise<{ ok: true; lu: ContratLuResultat } | { ok: false; erreur: string }> {
  await requireAdmin();
  const fichier = formData.get("fichier");
  if (!(fichier instanceof File) || fichier.size === 0) return { ok: false, erreur: "Aucun fichier sélectionné." };
  if (!["application/pdf", "image/png", "image/jpeg", "image/webp"].includes(fichier.type)) return { ok: false, erreur: "Fichier non pris en charge — envoie le contrat en PDF ou en photo." };
  try {
    const lu = await lireContratDepuisFichier({ bytes: Buffer.from(await fichier.arrayBuffer()), mimeType: fichier.type });
    return { ok: true, lu };
  } catch (e) {
    return { ok: false, erreur: e instanceof Error ? e.message : "Échec de la lecture automatique." };
  }
}

function lireEquipementsContrat(formData: FormData): EquipementContrat[] | string {
  const brut = formData.get("equipements_contrat");
  if (typeof brut !== "string" || !brut) return [];
  let liste: EquipementContrat[];
  try {
    liste = JSON.parse(brut);
  } catch {
    return "Liste des équipements illisible.";
  }
  const retenus = (Array.isArray(liste) ? liste : []).filter((e) => e.inclus);
  const sansType = retenus.filter((e) => !TYPES_EQUIPEMENT_CONTRAT.some((t) => t.id === e.type_equipement_id)).map((e) => e.nom || "sans nom");
  if (sansType.length) return `Choisis le type de ces équipements ou décoche-les : ${sansType.join(", ")}.`;
  const sansNom = retenus.filter((e) => !String(e.nom ?? "").trim()).length;
  if (sansNom) return `${sansNom} équipement(s) sans nom dans le tableau.`;
  return retenus;
}

function champsEquipement(e: EquipementContrat): Record<string, string> {
  const champs: Record<string, string> = {
    marque: e.marque.trim(),
    [e.type_equipement_id === "mod_uevrv" ? "referenceUExt" : "referenceUInt"]: e.reference.trim(),
    puissance: /kW$/.test(e.famille3) ? e.famille3 : /kW$/.test(e.famille2) ? e.famille2 : "",
    typeEquipement1: e.famille1.trim(),
    typeEquipement2: e.famille2.trim(),
    typeEquipement3: e.famille3.trim(),
    freqEntretienAnnuelle: e.frequence.trim(),
  };
  return Object.fromEntries(Object.entries(champs).filter(([, v]) => v));
}

function lireFormulaire(formData: FormData): Record<string, string> {
  const obj: Record<string, string> = {};
  for (const [cle, valeur] of formData.entries()) {
    if (typeof valeur === "string") obj[cle] = valeur;
  }
  return obj;
}

/// Crée un nouveau site. Admin uniquement (RLS + requireAdmin, double
/// vérification). Signature (prevState, formData) pour useActionState.
export async function creerSite(
  _prevState: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  await requireAdmin();

  const parsed = siteSchema.safeParse(lireFormulaire(formData));
  if (!parsed.success) {
    const champs: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      champs[String(issue.path[0])] = issue.message;
    }
    return { ok: false, erreur: "Formulaire invalide.", champs };
  }

  const refuserNumero = (message: string): ActionResult => ({ ok: false, erreur: message, champs: { n_affaire: message } });
  const type = formData.get("type_contrat");
  const hors = estHorsContrat(parsed.data.n_affaire);
  if (type === "contrat" && hors) return refuserNumero("Un N° Affaire en 362-… est hors contrat : change le numéro ou choisis « Hors contrat ».");
  if (type === "hors" && !hors) return refuserNumero("Un site hors contrat a un N° Affaire en 362-… : change le numéro ou choisis « Sous contrat ».");

  const equipements = lireEquipementsContrat(formData);
  if (typeof equipements === "string") return { ok: false, erreur: equipements };

  const supabase = await createClient();
  const { data: pris, error: errPris } = await supabase.from("sites").select("nom, site").eq("n_affaire", parsed.data.n_affaire).limit(1);
  if (errPris) return { ok: false, erreur: errPris.message };
  if (pris?.length) return refuserNumero(`Le N° Affaire ${parsed.data.n_affaire} est déjà pris : ${pris[0].nom} — ${pris[0].site}.`);

  const { data: cree, error } = await supabase.from("sites").insert(parsed.data).select("id").single();
  if (error || !cree) return { ok: false, erreur: error?.message ?? "Création du site impossible." };

  if (equipements.length) {
    const { error: errEq } = await supabase.from("equipements").insert(
      equipements.map((e, i) => ({
        site_id: cree.id,
        type_equipement_id: e.type_equipement_id,
        nom: e.nom.trim(),
        numero_equipement: `${parsed.data.n_affaire}-${String(i + 1).padStart(2, "0")}`,
        localisation: e.localisation.trim(),
        groupe: e.groupe.trim(),
        champs_en_tete: champsEquipement(e),
        hors_contrat: hors,
        a_valider: false,
      })),
    );
    if (errEq) {
      await supabase.from("sites").delete().eq("id", cree.id);
      return { ok: false, erreur: `Rien n'a été enregistré : les équipements n'ont pas pu être créés (${errEq.message}).` };
    }
    revalidatePath(`/gmao/clients/${cree.id}/equipements`);
  }

  revalidatePath("/repertoire/clients");
  return { ok: true };
}

/// Modifie un site existant. À lier avec `.bind(null, site.id)` avant
/// de passer à useActionState (donne bien la signature attendue :
/// (prevState, formData)).
export async function modifierSite(
  id: string,
  _prevState: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  await requireAdmin();

  const parsed = siteSchema.safeParse(lireFormulaire(formData));
  if (!parsed.success) {
    const champs: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      champs[String(issue.path[0])] = issue.message;
    }
    return { ok: false, erreur: "Formulaire invalide.", champs };
  }

  const supabase = await createClient();
  const { error } = await supabase.from("sites").update(parsed.data).eq("id", id);
  if (error) return { ok: false, erreur: error.message };

  revalidatePath("/repertoire/clients");
  revalidatePath(`/repertoire/clients/${id}`);
  return { ok: true };
}

/// Supprime un site.
export async function supprimerSite(id: string): Promise<ActionResult> {
  await requireAdmin();

  const supabase = await createClient();
  const { error } = await supabase.from("sites").delete().eq("id", id);
  if (error) return { ok: false, erreur: error.message };

  revalidatePath("/repertoire/clients");
  return { ok: true };
}

/// Supprime tous les sites d'un même client (regroupement par `nom`) —
/// équivalent de la suppression groupée côté Flutter.
export async function supprimerSitesDuClient(nom: string): Promise<ActionResult> {
  await requireAdmin();

  const supabase = await createClient();
  const { error } = await supabase.from("sites").delete().eq("nom", nom);
  if (error) return { ok: false, erreur: error.message };

  revalidatePath("/repertoire/clients");
  return { ok: true };
}
