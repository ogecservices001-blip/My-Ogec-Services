"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireAdmin } from "@/lib/auth";
import { fournisseurSchema, type FournisseurInput } from "@/lib/validation/fournisseur";
import type { ActionResult } from "@/lib/action-result";
import { signalerIncident } from "@/lib/incidents";
import { extraireFournisseurDepuisDevis, type FournisseurExtraitResultat } from "@/lib/repertoire/fournisseur-ocr";
import { telephoneContact, type ContactSite } from "@/lib/repertoire/emplacements-contact";
import type { Interlocuteur } from "@/lib/validation/fournisseur";

export async function creerFournisseur(input: FournisseurInput): Promise<ActionResult> {
  await requireAdmin();

  const parsed = fournisseurSchema.safeParse(input);
  if (!parsed.success) return { ok: false, erreur: parsed.error.issues[0]?.message ?? "Formulaire invalide." };

  const supabase = await createClient();
  const { error } = await supabase.from("fournisseurs").insert(parsed.data);
  if (error) return { ok: false, erreur: error.message };

  revalidatePath("/repertoire/fournisseurs");
  return { ok: true };
}

export async function modifierFournisseur(id: string, input: FournisseurInput): Promise<ActionResult> {
  await requireAdmin();

  const parsed = fournisseurSchema.safeParse(input);
  if (!parsed.success) return { ok: false, erreur: parsed.error.issues[0]?.message ?? "Formulaire invalide." };

  const supabase = await createClient();
  const { cgv_recues: _cgv, ...modifiables } = parsed.data;
  void _cgv;
  const { error } = await supabase.from("fournisseurs").update(modifiables).eq("id", id);
  if (error) return { ok: false, erreur: error.message };

  revalidatePath("/repertoire/fournisseurs");
  revalidatePath(`/repertoire/fournisseurs/${id}`);
  return { ok: true };
}

/// Complète la fiche fournisseur avec ce qu'on apprend en lisant un
/// devis scanné (commande fournisseur) — uniquement les champs encore
/// vides, jamais une valeur déjà saisie à la main. "Par virement" est
/// le mode de règlement par défaut de tous les fournisseurs (jamais lu
/// sur le devis) ; "CGV reçues" passe à "Oui" dès qu'un devis arrive,
/// les CGV étant toujours transmises avec (règle métier, pas une
/// lecture du document).
export async function completerFicheFournisseurDepuisDevis(
  id: string,
  decouvertes: { delaiPaiement?: string; produitsCles?: string },
): Promise<ActionResult> {
  await requireAdmin();

  const supabase = await createClient();
  const { data: fournisseur } = await supabase
    .from("fournisseurs")
    .select("delai_paiement, mode_reglement, cgv_recues, produits_cles")
    .eq("id", id)
    .single();
  if (!fournisseur) return { ok: true };

  const maj: Record<string, string> = {};
  if (!fournisseur.delai_paiement && decouvertes.delaiPaiement?.trim()) {
    maj.delai_paiement = decouvertes.delaiPaiement.trim();
  }
  if (!fournisseur.produits_cles && decouvertes.produitsCles?.trim()) {
    maj.produits_cles = decouvertes.produitsCles.trim();
  }
  if (!fournisseur.mode_reglement) maj.mode_reglement = "Par virement";
  if (!fournisseur.cgv_recues) maj.cgv_recues = "Oui";

  if (Object.keys(maj).length === 0) return { ok: true };

  const { error } = await supabase.from("fournisseurs").update(maj).eq("id", id);
  if (error) return { ok: false, erreur: error.message };

  revalidatePath("/repertoire/fournisseurs");
  revalidatePath(`/repertoire/fournisseurs/${id}`);
  return { ok: true };
}

/// Lit une capture ou un document du fournisseur et renvoie les informations
/// détectées pour remplir la fiche — à relire par le bureau, jamais
/// enregistré directement.
export async function analyserFournisseurDepuisDevis(
  formData: FormData,
): Promise<{ ok: true; resultat: FournisseurExtraitResultat } | { ok: false; erreur: string }> {
  await requireAdmin();

  const fichier = formData.get("fichier");
  if (!(fichier instanceof File) || fichier.size === 0) {
    return { ok: false, erreur: "Aucun fichier sélectionné." };
  }
  const typesAcceptes = ["application/pdf", "image/png", "image/jpeg", "image/webp"];
  if (!typesAcceptes.includes(fichier.type)) {
    return { ok: false, erreur: "Fichier non pris en charge — envoie un PDF ou une photo (PNG/JPEG)." };
  }

  try {
    const bytes = Buffer.from(await fichier.arrayBuffer());
    const resultat = await extraireFournisseurDepuisDevis({ bytes, mimeType: fichier.type });
    const { interlocuteurs, ...valeurs } = resultat;
    if (interlocuteurs.length === 0 && Object.values(valeurs).every((v) => !v.trim()))
      return { ok: false, erreur: "Aucune information de fournisseur trouvée sur ce document." };
    return { ok: true, resultat };
  } catch (e) {
    return { ok: false, erreur: e instanceof Error ? e.message : "Échec de la lecture automatique." };
  }
}

export async function supprimerFournisseur(id: string): Promise<ActionResult> {
  await requireAdmin();

  const supabase = await createClient();
  const { error } = await supabase.from("fournisseurs").delete().eq("id", id);
  if (error) return { ok: false, erreur: error.message };

  revalidatePath("/repertoire/fournisseurs");
  return { ok: true };
}

/// Contact lu sur une capture : ajouté à la fin de la liste des
/// interlocuteurs (emplacement « nouveau ») ou à la place de l'interlocuteur
/// n° i (emplacement « i<n> », remplacement confirmé côté écran).
export async function enregistrerContactFournisseur(
  fournisseurId: string,
  emplacement: string,
  contact: ContactSite,
): Promise<ActionResult> {
  await requireAdmin();

  const nom = contact.nom.trim();
  const email = contact.courriel.trim();
  if (!nom && !email) return { ok: false, erreur: "Renseigne au moins le nom ou le courriel." };
  const nouveau: Interlocuteur = {
    nom,
    tel: telephoneContact(contact.fixe),
    portable: telephoneContact(contact.portable),
    email,
  };

  const supabase = await createClient();
  const { data: f, error: errLecture } = await supabase.from("fournisseurs").select("interlocuteurs").eq("id", fournisseurId).single();
  if (errLecture || !f) return { ok: false, erreur: "Fournisseur introuvable." };
  const liste = [...((f.interlocuteurs as unknown as Interlocuteur[] | null) ?? [])];

  if (emplacement === "nouveau") {
    liste.push(nouveau);
  } else {
    const i = Number(emplacement.replace(/^i/, ""));
    if (!Number.isInteger(i) || i < 0 || i >= liste.length) return { ok: false, erreur: "Interlocuteur à remplacer introuvable." };
    liste[i] = nouveau;
  }

  const { error } = await supabase.from("fournisseurs").update({ interlocuteurs: liste }).eq("id", fournisseurId);
  if (error) return { ok: false, erreur: error.message };

  revalidatePath(`/repertoire/fournisseurs/${fournisseurId}`);
  revalidatePath("/repertoire/fournisseurs");
  return { ok: true };
}

const TYPES_CGV: Record<string, string> = {
  "application/pdf": "pdf",
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

export async function mettreAJourCgvFournisseur(id: string, formData: FormData): Promise<ActionResult & { majLe?: string }> {
  await requireAdmin();
  const fichier = formData.get("fichier");
  if (!(fichier instanceof File) || fichier.size === 0) return { ok: false, erreur: "Choisis le fichier des CGV." };
  const extension = TYPES_CGV[fichier.type];
  if (!extension) return { ok: false, erreur: "Format non accepté : PDF, JPG, PNG ou WEBP." };
  if (fichier.size > 15 * 1024 * 1024) return { ok: false, erreur: "Fichier trop lourd (15 Mo maximum)." };

  const supabase = await createClient();
  const { data: avant, error: errLecture } = await supabase.from("fournisseurs").select("cgv_path").eq("id", id).single();
  if (errLecture || !avant) return { ok: false, erreur: "Fournisseur introuvable." };

  const chemin = `${id}/cgv-${Date.now()}.${extension}`;
  const { error: errEnvoi } = await supabase.storage
    .from("fournisseurs-cgv")
    .upload(chemin, Buffer.from(await fichier.arrayBuffer()), { contentType: fichier.type });
  if (errEnvoi) return { ok: false, erreur: `Envoi du fichier impossible : ${errEnvoi.message}` };

  const majLe = new Intl.DateTimeFormat("en-CA", { timeZone: "Indian/Reunion" }).format(new Date());
  const { error: errMaj } = await supabase
    .from("fournisseurs")
    .update({ cgv_path: chemin, cgv_maj_le: majLe, cgv_recues: "Oui" })
    .eq("id", id);
  if (errMaj) {
    await supabase.storage.from("fournisseurs-cgv").remove([chemin]);
    return { ok: false, erreur: errMaj.message };
  }
  if (avant.cgv_path && avant.cgv_path !== chemin) {
    const { error: errSuppr } = await supabase.storage.from("fournisseurs-cgv").remove([avant.cgv_path]);
    if (errSuppr) {
      await signalerIncident({
        source: "repertoire",
        titre: "Anciennes CGV fournisseur non supprimées",
        detail: `${avant.cgv_path} : ${errSuppr.message}`,
        objetType: "fournisseur",
        objetId: id,
        lien: `/repertoire/fournisseurs/${id}`,
      });
    }
  }

  revalidatePath("/repertoire/fournisseurs");
  revalidatePath(`/repertoire/fournisseurs/${id}`);
  return { ok: true, majLe };
}
