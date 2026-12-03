"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import type { ActionResult } from "@/lib/action-result";
import { lireCourrierDepuisFichier, type CourrierLuResultat } from "@/lib/repertoire/courrier-ocr";

export type Sens = "envoi" | "reception";
export type SaisieCourrier = { dateCourrier: string; objet: string; correspondant: string };

const BUCKET = "courriers";
const dateValide = (d: string) => (/^\d{4}-\d{2}-\d{2}$/.test(d) ? d : null);
const cheminValide = (siteId: string, chemin: string) => chemin.startsWith(`${siteId}/`) && !chemin.includes("..");

/// Lit le fichier déjà déposé dans le stockage (par le navigateur) : rien
/// n'est enregistré ici.
export async function lireCourrier(siteId: string, chemin: string, sens: Sens): Promise<{ ok: true; lu: CourrierLuResultat } | { ok: false; erreur: string }> {
  await requireAdmin();
  if (!cheminValide(siteId, chemin)) return { ok: false, erreur: "Fichier invalide." };
  const supabase = await createClient();
  const { data, error } = await supabase.storage.from(BUCKET).download(chemin);
  if (error || !data) return { ok: false, erreur: "Fichier introuvable." };
  try {
    const lu = await lireCourrierDepuisFichier({ bytes: Buffer.from(await data.arrayBuffer()), mimeType: data.type || "application/pdf" }, sens);
    return { ok: true, lu };
  } catch (e) {
    return { ok: false, erreur: e instanceof Error ? e.message : "Échec de la lecture automatique." };
  }
}

export async function enregistrerCourrier(
  siteId: string,
  sens: Sens,
  chemin: string,
  fichierNom: string,
  saisie: SaisieCourrier,
): Promise<ActionResult> {
  const profil = await requireAdmin();
  if (!cheminValide(siteId, chemin)) return { ok: false, erreur: "Fichier invalide." };
  if (!saisie.objet.trim()) return { ok: false, erreur: "Renseigne l'objet du courrier.", champs: { "courrier-objet": "Renseigne l'objet du courrier." } };
  const supabase = await createClient();
  const { error } = await supabase.from("courriers").insert({
    site_id: siteId,
    sens,
    date_courrier: dateValide(saisie.dateCourrier),
    objet: saisie.objet.trim(),
    correspondant: saisie.correspondant.trim(),
    fichier_path: chemin,
    fichier_nom: fichierNom,
    created_by: profil.name,
  });
  if (error) return { ok: false, erreur: error.message };
  revalidatePath("/repertoire/clients", "layout");
  return { ok: true };
}

export async function modifierCourrier(id: string, saisie: SaisieCourrier & { sens: Sens }): Promise<ActionResult> {
  await requireAdmin();
  if (!saisie.objet.trim()) return { ok: false, erreur: "Renseigne l'objet du courrier.", champs: { "courrier-objet": "Renseigne l'objet du courrier." } };
  const supabase = await createClient();
  const { error } = await supabase
    .from("courriers")
    .update({
      sens: saisie.sens,
      date_courrier: dateValide(saisie.dateCourrier),
      objet: saisie.objet.trim(),
      correspondant: saisie.correspondant.trim(),
      updated_at: new Date().toISOString(),
    })
    .eq("id", id);
  if (error) return { ok: false, erreur: error.message };
  revalidatePath("/repertoire/clients", "layout");
  return { ok: true };
}

export async function supprimerCourrier(id: string): Promise<ActionResult> {
  await requireAdmin();
  const supabase = await createClient();
  const { data, error } = await supabase.from("courriers").delete().eq("id", id).select("fichier_path");
  if (error) return { ok: false, erreur: error.message };
  if (!data?.length) return { ok: false, erreur: "Courrier introuvable." };
  await supabase.storage.from(BUCKET).remove([data[0].fichier_path]);
  revalidatePath("/repertoire/clients", "layout");
  return { ok: true };
}

/// Import abandonné avant enregistrement : le fichier déposé est retiré.
export async function abandonnerFichier(siteId: string, chemin: string): Promise<void> {
  await requireAdmin();
  if (!cheminValide(siteId, chemin)) return;
  const supabase = await createClient();
  const { count } = await supabase.from("courriers").select("id", { count: "exact", head: true }).eq("fichier_path", chemin);
  if (!count) await supabase.storage.from(BUCKET).remove([chemin]);
}
