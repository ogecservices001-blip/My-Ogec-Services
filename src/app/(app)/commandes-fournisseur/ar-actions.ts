"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireAdmin } from "@/lib/auth";
import type { ActionResult } from "@/lib/action-result";
import { extraireAccuseReception, type AccuseReceptionResultat } from "@/lib/commandes-fournisseur/ar-ocr";
import { totalHT, type LigneCommande } from "@/lib/commandes-fournisseur/format";

const BUCKET_AR = "commandes-ar";
const TYPES_ACCEPTES = ["application/pdf", "image/jpeg", "image/png"];

export type FichierAr = { chemin: string; nom: string; type: string; ajoute_le: string };

function fichiersAr(valeur: unknown): FichierAr[] {
  return Array.isArray(valeur) ? (valeur as FichierAr[]) : [];
}

function nomDeFichierSur(nom: string): string {
  return nom.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-zA-Z0-9._-]+/g, "_").slice(-80) || "ar";
}

export async function ajouterFichiersAr(commandeId: string, formData: FormData): Promise<ActionResult & { chemins?: string[] }> {
  await requireAdmin();
  const fichiers = formData.getAll("fichiers").filter((f): f is File => f instanceof File && f.size > 0);
  if (fichiers.length === 0) return { ok: false, erreur: "Aucun fichier choisi." };
  const refuse = fichiers.find((f) => !TYPES_ACCEPTES.includes(f.type));
  if (refuse) return { ok: false, erreur: `Format non accepté : ${refuse.name} (PDF, JPG ou PNG uniquement).` };

  const supabase = await createClient();
  const { data: commande } = await supabase.from("commandes_fournisseur").select("ar_fichiers").eq("id", commandeId).single();
  if (!commande) return { ok: false, erreur: "Commande introuvable." };

  const ajoutes: FichierAr[] = [];
  for (const fichier of fichiers) {
    const chemin = `${commandeId}/${Date.now()}-${nomDeFichierSur(fichier.name)}`;
    const { error } = await supabase.storage.from(BUCKET_AR).upload(chemin, Buffer.from(await fichier.arrayBuffer()), { contentType: fichier.type });
    if (error) return { ok: false, erreur: `Échec de l'envoi de ${fichier.name} : ${error.message}` };
    ajoutes.push({ chemin, nom: fichier.name, type: fichier.type, ajoute_le: new Date().toLocaleDateString("fr-FR") });
  }

  const { error } = await supabase
    .from("commandes_fournisseur")
    .update({ ar_fichiers: [...fichiersAr(commande.ar_fichiers), ...ajoutes] })
    .eq("id", commandeId);
  if (error) return { ok: false, erreur: error.message };

  revalidatePath(`/commandes-fournisseur/${commandeId}`);
  return { ok: true, chemins: ajoutes.map((a) => a.chemin) };
}

export async function supprimerFichierAr(commandeId: string, chemin: string): Promise<ActionResult> {
  await requireAdmin();
  const supabase = await createClient();
  const { data: commande } = await supabase.from("commandes_fournisseur").select("ar_fichiers").eq("id", commandeId).single();
  if (!commande) return { ok: false, erreur: "Commande introuvable." };
  await supabase.storage.from(BUCKET_AR).remove([chemin]);
  const { error } = await supabase
    .from("commandes_fournisseur")
    .update({ ar_fichiers: fichiersAr(commande.ar_fichiers).filter((f) => f.chemin !== chemin) })
    .eq("id", commandeId);
  if (error) return { ok: false, erreur: error.message };
  revalidatePath(`/commandes-fournisseur/${commandeId}`);
  return { ok: true };
}

export async function urlFichierAr(chemin: string): Promise<string | null> {
  await requireAdmin();
  const supabase = await createClient();
  const { data } = await supabase.storage.from(BUCKET_AR).createSignedUrl(chemin, 600);
  return data?.signedUrl ?? null;
}

export type LectureAr = {
  extraction: AccuseReceptionResultat;
  totalCommande: number;
  ecarts: string[];
  arTexte: string;
  dateLivraisonIso: string;
};

const arrondi = (n: number) => Math.round(n * 100) / 100;
const normaliser = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, "");

function isoDepuisFr(d: string): string {
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/.exec(d.trim());
  if (!m) return "";
  const annee = m[3].length === 2 ? `20${m[3]}` : m[3];
  return `${annee}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
}

export async function lireAccuseReception(commandeId: string, chemin: string): Promise<ActionResult & { lecture?: LectureAr }> {
  await requireAdmin();
  const supabase = await createClient();
  const { data: commande } = await supabase.from("commandes_fournisseur").select("lignes, ar_fichiers").eq("id", commandeId).single();
  if (!commande) return { ok: false, erreur: "Commande introuvable." };
  const fichier = fichiersAr(commande.ar_fichiers).find((f) => f.chemin === chemin);
  if (!fichier) return { ok: false, erreur: "Fichier introuvable." };
  const { data: blob } = await supabase.storage.from(BUCKET_AR).download(chemin);
  if (!blob) return { ok: false, erreur: "Impossible de lire le fichier." };

  let extraction: AccuseReceptionResultat;
  try {
    extraction = await extraireAccuseReception({ bytes: Buffer.from(await blob.arrayBuffer()), mimeType: fichier.type });
  } catch (e) {
    return { ok: false, erreur: e instanceof Error ? e.message : "Lecture impossible." };
  }

  const lignes = (commande.lignes as unknown as LigneCommande[]) ?? [];
  const totalCommande = arrondi(totalHT(lignes));
  const ecarts: string[] = [];
  if (extraction.montant_ht !== null && Math.abs(extraction.montant_ht - totalCommande) >= 0.01) {
    const diff = arrondi(extraction.montant_ht - totalCommande);
    ecarts.push(`Montant HT de l'AR ${extraction.montant_ht.toFixed(2)} € au lieu de ${totalCommande.toFixed(2)} € (écart ${diff > 0 ? "+" : ""}${diff.toFixed(2)} €).`);
  }
  const nombre = (v: string) => {
    const n = parseFloat((v ?? "").replace(",", "."));
    return Number.isFinite(n) ? n : null;
  };
  for (const l of lignes.filter((x) => x.designation.trim() || x.code.trim())) {
    const code = normaliser(l.code);
    const trouvee = extraction.lignes.find((a) => (code && normaliser(a.code) === code) || (!code && normaliser(a.designation) === normaliser(l.designation)));
    const nom = l.code ? `${l.code} (${l.designation.slice(0, 40)})` : l.designation.slice(0, 50);
    if (!trouvee) {
      if (extraction.lignes.length > 0) ecarts.push(`Ligne absente de l'AR : ${nom}.`);
      continue;
    }
    const qte = nombre(l.quantite);
    if (trouvee.quantite !== null && qte !== null && Math.abs(trouvee.quantite - qte) > 0.001) {
      ecarts.push(`${nom} : quantité ${trouvee.quantite} sur l'AR au lieu de ${qte}.`);
    }
    const pu = nombre(l.prix_unitaire);
    const remise = nombre(l.remise ?? "") ?? 0;
    const puNet = pu === null ? null : arrondi(pu * (1 - remise / 100));
    if (trouvee.prix_unitaire !== null && puNet !== null && Math.abs(trouvee.prix_unitaire - puNet) >= 0.01) {
      ecarts.push(`${nom} : prix unitaire ${trouvee.prix_unitaire.toFixed(2)} € sur l'AR au lieu de ${puNet.toFixed(2)} €.`);
    }
  }
  for (const a of extraction.lignes) {
    const code = normaliser(a.code);
    const connue = lignes.some((l) => (code && normaliser(l.code) === code) || (!code && normaliser(l.designation) === normaliser(a.designation)));
    if (!connue) ecarts.push(`Ligne en plus sur l'AR : ${[a.code, a.designation.slice(0, 40)].filter(Boolean).join(" ")}.`);
  }

  const arTexte = [extraction.numero_ar && `N° ${extraction.numero_ar}`, extraction.date_ar && `du ${extraction.date_ar}`].filter(Boolean).join(" ");
  return { ok: true, lecture: { extraction, totalCommande, ecarts, arTexte, dateLivraisonIso: isoDepuisFr(extraction.date_livraison) } };
}

export async function appliquerLectureAr(commandeId: string, valeurs: { arFournisseur: string; dateLivraisonIso: string }): Promise<ActionResult> {
  await requireAdmin();
  const maj: { ar_fournisseur?: string; date_livraison_prevue?: string } = {};
  if (valeurs.arFournisseur.trim()) maj.ar_fournisseur = valeurs.arFournisseur.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(valeurs.dateLivraisonIso)) maj.date_livraison_prevue = valeurs.dateLivraisonIso;
  if (Object.keys(maj).length === 0) return { ok: false, erreur: "Rien à appliquer." };
  const supabase = await createClient();
  const { error } = await supabase.from("commandes_fournisseur").update(maj).eq("id", commandeId);
  if (error) return { ok: false, erreur: error.message };
  revalidatePath(`/commandes-fournisseur/${commandeId}`);
  revalidatePath("/commandes-fournisseur");
  return { ok: true };
}
