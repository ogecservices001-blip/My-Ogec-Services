"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireAdmin } from "@/lib/auth";
import type { ActionResult } from "@/lib/action-result";
import { BUCKET_COMMANDES } from "@/lib/devis/commande-client";
import { TYPES_DEVIS_FOURNISSEUR_ACCEPTES, fichiersDevisFournisseurs, type FichierDevisFournisseur } from "@/lib/devis/devis-fournisseurs";
import { formaterDate } from "@/lib/format";

function nomDeFichierSur(nom: string): string {
  return nom.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-zA-Z0-9._-]+/g, "_").slice(-80) || "bi-papier";
}

export async function ajouterBiPapier(devisId: string, formData: FormData): Promise<ActionResult & { fichiers?: FichierDevisFournisseur[]; reference?: string }> {
  await requireAdmin();
  const date = String(formData.get("date") ?? "");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return { ok: false, erreur: "Indique la date d'intervention du BI papier." };
  const fichiers = formData.getAll("fichiers").filter((f): f is File => f instanceof File && f.size > 0);
  if (fichiers.length === 0) return { ok: false, erreur: "Choisis le fichier du BI papier (PDF, JPG ou PNG)." };
  const refuse = fichiers.find((f) => !TYPES_DEVIS_FOURNISSEUR_ACCEPTES.includes(f.type));
  if (refuse) return { ok: false, erreur: `Format non accepté : ${refuse.name} (PDF, JPG ou PNG uniquement).` };

  const supabase = await createClient();
  const { data: devis } = await supabase.from("devis").select("bi_papier, bi_reference_historique").eq("id", devisId).single();
  if (!devis) return { ok: false, erreur: "Devis introuvable." };

  const ajoutes: FichierDevisFournisseur[] = [];
  for (const fichier of fichiers) {
    const chemin = `${devisId}/bi-papier/${Date.now()}-${nomDeFichierSur(fichier.name)}`;
    const { error } = await supabase.storage.from(BUCKET_COMMANDES).upload(chemin, Buffer.from(await fichier.arrayBuffer()), { contentType: fichier.type });
    if (error) return { ok: false, erreur: `Échec de l'envoi de ${fichier.name} : ${error.message}` };
    ajoutes.push({ chemin, nom: fichier.name, type: fichier.type, ajoute_le: new Date().toLocaleDateString("fr-FR", { timeZone: "Indian/Reunion" }) });
  }

  const liste = [...fichiersDevisFournisseurs(devis.bi_papier), ...ajoutes];
  const actuelle = devis.bi_reference_historique ?? "";
  const reference = !actuelle || actuelle.startsWith("Réalisé sans BI") ? `BI papier du ${formaterDate(date)}` : actuelle;
  const { error } = await supabase.from("devis").update({ bi_papier: liste, bi_reference_historique: reference }).eq("id", devisId);
  if (error) return { ok: false, erreur: error.message };

  revalidatePath("/devis");
  revalidatePath(`/devis/${devisId}/statut`);
  return { ok: true, fichiers: liste, reference };
}

export async function supprimerBiPapier(devisId: string, chemin: string): Promise<ActionResult & { fichiers?: FichierDevisFournisseur[] }> {
  await requireAdmin();
  const supabase = await createClient();
  const { data: devis } = await supabase.from("devis").select("bi_papier").eq("id", devisId).single();
  if (!devis) return { ok: false, erreur: "Devis introuvable." };

  const { error: erreurStockage } = await supabase.storage.from(BUCKET_COMMANDES).remove([chemin]);
  if (erreurStockage) return { ok: false, erreur: erreurStockage.message };
  const liste = fichiersDevisFournisseurs(devis.bi_papier).filter((f) => f.chemin !== chemin);
  const { error } = await supabase.from("devis").update({ bi_papier: liste }).eq("id", devisId);
  if (error) return { ok: false, erreur: error.message };

  revalidatePath(`/devis/${devisId}/statut`);
  return { ok: true, fichiers: liste };
}
