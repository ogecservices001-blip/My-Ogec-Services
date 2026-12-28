import type { createClient } from "@/lib/supabase/server";
import { FAMILLES_TECHNICIEN } from "@/lib/gmao/realisation";
import { groupeEntretien } from "@/lib/bi/constants";

type Client = Awaited<ReturnType<typeof createClient>>;

export async function sitesTechnicienRequis(supabase: Client, siteIds?: string[]): Promise<Set<string>> {
  const resultat = new Set<string>();
  if (siteIds && siteIds.length === 0) return resultat;
  const taille = 1000;
  for (let debut = 0; ; debut += taille) {
    let requete = supabase
      .from("equipements")
      .select("site_id")
      .in("type_equipement_id", FAMILLES_TECHNICIEN)
      .eq("hors_contrat", false)
      .order("id")
      .range(debut, debut + taille - 1);
    if (siteIds) requete = requete.in("site_id", siteIds);
    const { data, error } = await requete;
    if (error) throw new Error(error.message);
    for (const l of data ?? []) if (l.site_id) resultat.add(l.site_id as string);
    if (!data || data.length < taille) break;
  }
  return resultat;
}

export async function groupesTechnicienRequis(supabase: Client, siteIds: string[]): Promise<Set<string>> {
  const resultat = new Set<string>();
  if (siteIds.length === 0) return resultat;
  const { data, error } = await supabase
    .from("equipements")
    .select("site_id, groupe")
    .in("type_equipement_id", FAMILLES_TECHNICIEN)
    .eq("hors_contrat", false)
    .in("site_id", siteIds);
  if (error) throw new Error(error.message);
  for (const l of data ?? []) if (l.site_id) resultat.add(`${l.site_id}|${groupeEntretien((l.groupe as string) ?? "")}`);
  return resultat;
}
