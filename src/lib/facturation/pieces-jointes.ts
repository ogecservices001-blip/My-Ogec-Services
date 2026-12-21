import type { SupabaseClient } from "@supabase/supabase-js";
import { PDFDocument } from "pdf-lib";
import type { Tables } from "@/lib/types";
import { genererPdfAvecPhotos, genererPdfBiEtPhotos } from "@/lib/bi/archive";
import { genererPdfDevis, type AnnexeCommande } from "@/lib/devis/pdf";
import { BUCKET_COMMANDES, fichiersCommandeClient } from "@/lib/devis/commande-client";
import { fichiersDevisFournisseurs } from "@/lib/devis/devis-fournisseurs";
import { messageErreur, signalerIncident } from "@/lib/incidents";
import { STATUTS_BI_REALISE } from "@/app/(app)/devis/statut";
import type { ObjetFacture } from "./facture-preparee";
import { chargerRapportVisite, genererPdfRapportVisite } from "@/lib/gmao/rapport-visite";

export type PiecesJointes = { pdf: Buffer; manquants: string[] };

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Client = SupabaseClient<any>;

async function telecharger(supabase: Client, chemins: { chemin: string; type: string; nom: string }[], manquants: string[]): Promise<AnnexeCommande[]> {
  const annexes: AnnexeCommande[] = [];
  for (const f of chemins) {
    const { data } = await supabase.storage.from(BUCKET_COMMANDES).download(f.chemin);
    if (data) annexes.push({ type: f.type, bytes: Buffer.from(await data.arrayBuffer()) });
    else manquants.push(`Fichier introuvable : ${f.nom}`);
  }
  return annexes;
}

async function pdfDuBi(supabase: Client, bon: Tables<"bons_intervention">): Promise<Buffer> {
  if (bon.pdf_storage_path) {
    const { data } = await supabase.storage.from("bi-archives").download(bon.pdf_storage_path);
    if (data) return Buffer.from(await data.arrayBuffer());
  }
  return genererPdfAvecPhotos(supabase, bon);
}

async function piecesDevis(supabase: Client, id: string): Promise<PiecesJointes | null> {
  const { data: devis } = await supabase.from("devis").select("*").eq("id", id).maybeSingle();
  if (!devis) return null;
  const manquants: string[] = [];
  const [{ data: site }, { data: bons }] = await Promise.all([
    supabase.from("sites").select("nom, site").eq("id", devis.site_id).maybeSingle(),
    supabase.from("bons_intervention").select("*").eq("devis_id", id).order("created_at"),
  ]);
  const bonsRealises = (bons ?? []).filter((b) => STATUTS_BI_REALISE.has(b.statut));
  const bonsIntervention = await Promise.all(bonsRealises.map((b) => genererPdfBiEtPhotos(supabase, b)));
  const fichiersCommande = fichiersCommandeClient(devis.commande_client);
  const fichiersBiPapier = fichiersDevisFournisseurs(devis.bi_papier);
  if (fichiersCommande.length === 0) manquants.push("Pas de commande client sur ce devis");
  if (bonsRealises.length === 0 && fichiersBiPapier.length === 0) manquants.push("Pas de BI validé ni de BI papier sur ce devis");
  const commandeClient = await telecharger(supabase, fichiersCommande, manquants);
  const biPapier = await telecharger(supabase, fichiersBiPapier, manquants);
  const pdf = await genererPdfDevis({ devis, site: site ?? null, commandeClient, bonsIntervention, biPapier });
  return { pdf, manquants };
}

async function piecesBis(supabase: Client, ids: string[], avecReleves: boolean): Promise<PiecesJointes | null> {
  const { data } = await supabase.from("bons_intervention").select("*").in("id", ids);
  const bons = (data ?? []).sort((a, b) => a.numero.localeCompare(b.numero));
  if (bons.length === 0) return null;
  const manquants: string[] = [];
  const document = await PDFDocument.create();
  for (const bon of bons) {
    try {
      const source = await PDFDocument.load(await pdfDuBi(supabase, bon));
      for (const page of await document.copyPages(source, source.getPageIndices())) document.addPage(page);
      if (avecReleves) {
        const rapport = await chargerRapportVisite(supabase, bon.id);
        if (rapport.ok) {
          const releves = await PDFDocument.load(await genererPdfRapportVisite(rapport.donnees));
          for (const page of await document.copyPages(releves, releves.getPageIndices())) document.addPage(page);
        } else manquants.push(`Relevés du ${bon.numero || "BI"} : ${rapport.erreur}`);
      }
    } catch (e) {
      manquants.push(`PDF du ${bon.numero || "BI"} impossible à produire`);
      await signalerIncident({ source: "archive_bi", titre: `PDF du ${bon.numero} pour la pièce jointe de facture`, detail: messageErreur(e), objetType: "bi", objetId: bon.id, lien: `/bi/${bon.id}` });
    }
  }
  if (bons.length < ids.length) manquants.push(`${ids.length - bons.length} BI introuvable(s)`);
  return { pdf: Buffer.from(await document.save()), manquants };
}

export async function preparerPiecesJointes(supabase: Client, objets: ObjetFacture[], avecReleves = false): Promise<PiecesJointes | null> {
  if (objets.length === 1 && objets[0].type === "devis") return piecesDevis(supabase, objets[0].id);
  return piecesBis(supabase, objets.map((o) => o.id), avecReleves);
}
