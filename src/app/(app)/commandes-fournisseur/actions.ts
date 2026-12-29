"use server";

import { validerDestinataires } from "@/lib/repertoire/contacts-courriel";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireAdmin } from "@/lib/auth";
import type { ActionResult } from "@/lib/action-result";
import type { Tables } from "@/lib/types";
import type { Interlocuteur } from "@/lib/validation/fournisseur";
import { initialesDe } from "@/lib/devis/numerotation";
import { aujourdhuiReunion } from "@/lib/devis/suivi-commercial";
import {
  piecesDepuisNumeroDevis,
  formaterNumeroCommande,
  formaterNumeroConsommables,
  DERNIERS_CHRONOS_EXCEL,
} from "@/lib/commandes-fournisseur/numerotation";
import type { LigneCommande } from "@/lib/commandes-fournisseur/format";
import { genererPdfCommande } from "@/lib/commandes-fournisseur/pdf";
import { chargerAnnexesCommande, chargerSiteCommande } from "@/lib/commandes-fournisseur/annexes";
import { envoyerCommandeFournisseur } from "@/lib/commandes-fournisseur/email";
import { extraireDevisFournisseur, type DevisExtraitResultat } from "@/lib/commandes-fournisseur/ocr";
import { BUCKET_COMMANDES } from "@/lib/devis/commande-client";
import { fichiersDevisFournisseurs, type FichierDevisFournisseur } from "@/lib/devis/devis-fournisseurs";

const ERREUR_DOUBLON = "23505";
const ESSAIS_NUMERO = 5;

export type NouvelleCommandeInput = {
  /// null = commande de consommables pour le stock, sans affaire.
  devisId: string | null;
  fournisseurId: string;
  interlocuteur: Interlocuteur;
  lignes: LigneCommande[];
  tauxTva: number;
  tvaNonApplicable: boolean;
  devisFournisseurNumero: string;
  devisFournisseurDate: string;
  validiteOffre: string;
  conditionsPaiement: string;
  adresseLivraison: string;
  dateLivraisonPrevue: string;
  port: string;
  incoterm: string;
  annexes?: FichierDevisFournisseur[];
  brouillonId?: string;
};

function champsSaisis(input: NouvelleCommandeInput) {
  const lignesValides = input.lignes.filter((l) => l.designation.trim());
  return {
    devis_id: input.devisId,
    type_commande: input.devisId ? "affaire" : "consommables",
    fournisseur_id: input.fournisseurId,
    interlocuteur: input.interlocuteur,
    lignes: input.tvaNonApplicable ? lignesValides.map((l) => ({ ...l, tva: "" })) : lignesValides,
    taux_tva: input.tvaNonApplicable ? 0 : input.tauxTva,
    tva_non_applicable: input.tvaNonApplicable,
    devis_fournisseur_numero: input.devisFournisseurNumero,
    devis_fournisseur_date: input.devisFournisseurDate,
    validite_offre: input.validiteOffre,
    conditions_paiement: input.conditionsPaiement,
    adresse_livraison: input.adresseLivraison,
    date_livraison_prevue: input.dateLivraisonPrevue,
    port: input.port,
    incoterm: input.incoterm,
    annexes: (input.annexes ?? []).map((f) => ({ ...f })),
  };
}

export async function enregistrerBrouillonCommande(input: NouvelleCommandeInput): Promise<ActionResult & { id?: string }> {
  const profil = await requireAdmin();
  if (!input.fournisseurId) return { ok: false, erreur: "Choisis un fournisseur." };
  const supabase = await createClient();
  const champs = { ...champsSaisis(input), brouillon: true, redacteur: profil.name };
  const { data, error } = input.brouillonId
    ? await supabase.from("commandes_fournisseur").update(champs).eq("id", input.brouillonId).eq("brouillon", true).select("id").single()
    : await supabase.from("commandes_fournisseur").insert({ ...champs, numero: "" }).select("id").single();
  if (error || !data) return { ok: false, erreur: error?.message ?? "Commande en cours introuvable." };
  revalidatePath("/commandes-fournisseur");
  if (input.devisId) revalidatePath(`/devis/${input.devisId}/statut`);
  return { ok: true, id: data.id };
}

export async function apercuCommande(input: NouvelleCommandeInput): Promise<ActionResult & { pdf?: string }> {
  const profil = await requireAdmin();
  if (!input.fournisseurId) return { ok: false, erreur: "Choisis un fournisseur." };
  const supabase = await createClient();
  const [{ data: fournisseur }, { data: devis }] = await Promise.all([
    supabase.from("fournisseurs").select("*").eq("id", input.fournisseurId).single(),
    input.devisId ? supabase.from("devis").select("*").eq("id", input.devisId).single() : Promise.resolve({ data: null }),
  ]);
  if (!fournisseur) return { ok: false, erreur: "Fournisseur introuvable." };
  const commande = {
    ...champsSaisis(input),
    id: "",
    numero: "(aperçu)",
    brouillon: true,
    redacteur: profil.name,
    date_commande: new Date().toLocaleDateString("fr-FR"),
  } as unknown as Tables<"commandes_fournisseur">;
  try {
    const pdf = await genererPdfCommande({ commande, devis, fournisseur, annexes: await chargerAnnexesCommande(supabase, commande.annexes), site: await chargerSiteCommande(supabase, devis?.site_id) });
    return { ok: true, pdf: Buffer.from(pdf).toString("base64") };
  } catch (e) {
    return { ok: false, erreur: e instanceof Error ? e.message : "Aperçu indisponible." };
  }
}

/// Crée une commande fournisseur, numéro attribué à l'enregistrement
/// (même principe que les devis : retry si collision de chrono).
export async function creerCommandeFournisseur(input: NouvelleCommandeInput): Promise<ActionResult & { id?: string; numero?: string }> {
  const profil = await requireAdmin();
  if (!input.fournisseurId) return { ok: false, erreur: "Choisis un fournisseur." };
  const lignesValides = input.lignes.filter((l) => l.designation.trim());
  if (lignesValides.length === 0) return { ok: false, erreur: "Ajoute au moins une ligne d'article." };
  if (!input.adresseLivraison.trim()) return { ok: false, erreur: "Renseigne l'adresse de livraison." };

  const supabase = await createClient();
  let pieces: ReturnType<typeof piecesDepuisNumeroDevis> = null;
  if (input.devisId) {
    const { data: devis } = await supabase.from("devis").select("numero").eq("id", input.devisId).single();
    if (!devis) return { ok: false, erreur: "Devis introuvable." };
    pieces = piecesDepuisNumeroDevis(devis.numero);
    if (!pieces) return { ok: false, erreur: "Ce devis n'a pas de numéro exploitable pour numéroter la commande." };
  }

  const { data: fournisseur } = await supabase.from("fournisseurs").select("nom, code_commande").eq("id", input.fournisseurId).single();
  if (!fournisseur) return { ok: false, erreur: "Fournisseur introuvable." };
  const initialesFournisseur = fournisseur.code_commande.trim().toUpperCase();
  if (!initialesFournisseur) {
    return {
      ok: false,
      erreur: `${fournisseur.nom} n'a pas de code commande (ex. FRA, MCF) : renseigne-le dans sa fiche du Répertoire fournisseurs.`,
    };
  }
  const initiales = initialesDe(profil.name);
  const dateCommande = new Date().toLocaleDateString("fr-FR");
  const annee = aujourdhuiReunion().slice(2, 4);

  for (let essai = 0; essai < ESSAIS_NUMERO; essai++) {
    const { data: existantes } = await supabase
      .from("commandes_fournisseur")
      .select("chrono_fournisseur")
      .eq("code_fournisseur", initialesFournisseur)
      .eq("annee_chrono", annee)
      .order("chrono_fournisseur", { ascending: false })
      .limit(1);
    const dernier = Math.max(existantes?.[0]?.chrono_fournisseur ?? 0, DERNIERS_CHRONOS_EXCEL[annee]?.[initialesFournisseur] ?? 0);
    const chrono = dernier + 1 + essai;
    const numero = pieces
      ? formaterNumeroCommande({
          initiales,
          annee,
          client: pieces.client,
          site: pieces.site,
          nature: pieces.nature,
          initialesFournisseur,
          chrono,
        })
      : formaterNumeroConsommables({
          initiales,
          annee,
          initialesFournisseur,
          chrono,
        });

    const valeurs = {
      ...champsSaisis(input),
      numero,
      brouillon: false,
      chrono_fournisseur: chrono,
      code_fournisseur: initialesFournisseur,
      annee_chrono: annee,
      redacteur: profil.name,
      date_commande: dateCommande,
    };
    const { data, error } = input.brouillonId
      ? await supabase.from("commandes_fournisseur").update(valeurs).eq("id", input.brouillonId).eq("brouillon", true).select("id").single()
      : await supabase.from("commandes_fournisseur").insert(valeurs).select("id").single();
    if (!error && data) {
      revalidatePath("/commandes-fournisseur");
      if (input.devisId) revalidatePath(`/devis/${input.devisId}/statut`);
      return { ok: true, id: data.id, numero };
    }
    if (error && error.code !== ERREUR_DOUBLON) return { ok: false, erreur: error.message };
  }
  return { ok: false, erreur: "Impossible d'attribuer un numéro, réessaie." };
}

/// Lit le devis fournisseur envoyé (PDF/photo) et renvoie les lignes
/// d'articles détectées — à relire par le bureau, jamais appliqué
/// directement (voir extraireLignesDevisFournisseur).
export async function analyserDevisFournisseur(
  formData: FormData,
): Promise<{ ok: true; resultat: DevisExtraitResultat } | { ok: false; erreur: string }> {
  await requireAdmin();

  const fichier = formData.get("fichier");
  if (!(fichier instanceof File) || fichier.size === 0) {
    return { ok: false, erreur: "Aucun fichier sélectionné." };
  }
  const typesAcceptes = ["application/pdf", "image/png", "image/jpeg", "image/webp"];
  if (!typesAcceptes.includes(fichier.type)) {
    return { ok: false, erreur: "Fichier non pris en charge — envoie un PDF ou une photo (PNG/JPEG)." };
  }

  return lireDevisFournisseur(Buffer.from(await fichier.arrayBuffer()), fichier.type);
}

async function lireDevisFournisseur(
  bytes: Buffer,
  mimeType: string,
): Promise<{ ok: true; resultat: DevisExtraitResultat } | { ok: false; erreur: string }> {
  try {
    const resultat = await extraireDevisFournisseur({ bytes, mimeType });
    if (resultat.lignes.length === 0) return { ok: false, erreur: "Aucun article détecté sur ce fichier." };
    return { ok: true, resultat };
  } catch (e) {
    return { ok: false, erreur: e instanceof Error ? e.message : "Échec de la lecture automatique." };
  }
}

export async function analyserDevisFournisseurStocke(
  devisId: string,
  chemin: string,
): Promise<{ ok: true; resultat: DevisExtraitResultat } | { ok: false; erreur: string }> {
  await requireAdmin();
  const supabase = await createClient();
  const { data: devis } = await supabase.from("devis").select("devis_fournisseurs").eq("id", devisId).single();
  const fichier = fichiersDevisFournisseurs(devis?.devis_fournisseurs).find((f) => f.chemin === chemin);
  if (!fichier) return { ok: false, erreur: "Fichier introuvable sur ce devis." };
  const { data } = await supabase.storage.from(BUCKET_COMMANDES).download(chemin);
  if (!data) return { ok: false, erreur: "Impossible de récupérer le fichier." };
  return lireDevisFournisseur(Buffer.from(await data.arrayBuffer()), fichier.type);
}

export type SuiviCommandeInput = {
  date_livraison_prevue: string;
  livre: boolean;
  ar_fournisseur: string;
  relance: string;
  observations: string;
};

export async function modifierSuiviCommande(id: string, input: SuiviCommandeInput): Promise<ActionResult> {
  await requireAdmin();
  const supabase = await createClient();
  const { error } = await supabase.from("commandes_fournisseur").update(input).eq("id", id);
  if (error) return { ok: false, erreur: error.message };

  revalidatePath("/commandes-fournisseur");
  revalidatePath(`/commandes-fournisseur/${id}`);
  return { ok: true };
}

export async function supprimerCommandeFournisseur(id: string): Promise<ActionResult> {
  await requireAdmin();
  const supabase = await createClient();
  const { error } = await supabase.from("commandes_fournisseur").delete().eq("id", id);
  if (error) return { ok: false, erreur: error.message };

  revalidatePath("/commandes-fournisseur");
  return { ok: true };
}

export async function envoyerCommandeParEmail(id: string, destinataires: string[]): Promise<ActionResult> {
  await requireAdmin();
  const choix = validerDestinataires(destinataires);
  if (!choix.ok) return choix;
  const supabase = await createClient();

  const { data: commande, error } = await supabase.from("commandes_fournisseur").select("*").eq("id", id).single();
  if (error || !commande) return { ok: false, erreur: "Commande introuvable." };
  const interlocuteur = (commande.interlocuteur as unknown as Interlocuteur | null) ?? { nom: "", tel: "", portable: "", email: "" };

  const [{ data: devis }, { data: fournisseur }] = await Promise.all([
    commande.devis_id
      ? supabase.from("devis").select("*").eq("id", commande.devis_id).single()
      : Promise.resolve({ data: null }),
    supabase.from("fournisseurs").select("*").eq("id", commande.fournisseur_id).single(),
  ]);
  if ((commande.devis_id && !devis) || !fournisseur) return { ok: false, erreur: "Devis ou fournisseur introuvable." };

  let pdfBytes: Buffer;
  try {
    pdfBytes = await genererPdfCommande({ commande, devis, fournisseur, annexes: await chargerAnnexesCommande(supabase, commande.annexes), site: await chargerSiteCommande(supabase, devis?.site_id) });
  } catch (e) {
    return { ok: false, erreur: e instanceof Error ? e.message : "PDF de la commande impossible à générer." };
  }

  try {
    await envoyerCommandeFournisseur({ commande, fournisseur, interlocuteur, destinataires: choix.emails, pdfBytes });
  } catch (e) {
    return { ok: false, erreur: e instanceof Error ? e.message : "Échec de l'envoi." };
  }

  await supabase
    .from("commandes_fournisseur")
    .update({ envoyee_le: new Date().toLocaleDateString("fr-FR") })
    .eq("id", id);
  revalidatePath(`/commandes-fournisseur/${id}`);
  return { ok: true };
}
