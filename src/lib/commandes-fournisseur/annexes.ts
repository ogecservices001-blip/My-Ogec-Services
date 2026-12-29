import type { SupabaseClient } from "@supabase/supabase-js";
import { BUCKET_COMMANDES } from "@/lib/devis/commande-client";
import { fichiersDevisFournisseurs } from "@/lib/devis/devis-fournisseurs";
import type { AnnexeCommande, SiteCommande } from "./pdf";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function chargerAnnexesCommande(supabase: SupabaseClient<any>, valeur: unknown): Promise<AnnexeCommande[]> {
  const annexes: AnnexeCommande[] = [];
  for (const f of fichiersDevisFournisseurs(valeur)) {
    const { data, error } = await supabase.storage.from(BUCKET_COMMANDES).download(f.chemin);
    if (error || !data) throw new Error(`Pièce jointe « ${f.nom} » introuvable : ${error?.message ?? "fichier absent"}.`);
    annexes.push({ donnees: new Uint8Array(await data.arrayBuffer()), type: f.type, nom: f.nom });
  }
  return annexes;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function chargerSiteCommande(supabase: SupabaseClient<any>, siteId: string | null | undefined): Promise<SiteCommande> {
  if (!siteId) return null;
  const { data } = await supabase.from("sites").select("nom, site, n_affaire").eq("id", siteId).single();
  return data ? { nom: data.nom ?? "", site: data.site ?? "", n_affaire: data.n_affaire ?? null } : null;
}
