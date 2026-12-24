import type { SupabaseClient } from "@supabase/supabase-js";

export type SensCorrespondance = "envoi" | "reception";

export type LigneCorrespondance = {
  id: string;
  numero: string;
  siteId: string;
  client: string;
  site: string;
  dateCourrier: string;
  objet: string;
  correspondant: string;
  archiveLe: string;
};

export async function chargerCorrespondance(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  supabase: SupabaseClient<any>,
  sens: SensCorrespondance,
  ids?: string[],
): Promise<LigneCorrespondance[]> {
  let requete = supabase
    .from("courriers")
    .select("id, numero, site_id, date_courrier, objet, correspondant, created_at, sites!courriers_site_id_fkey(nom, site)")
    .eq("sens", sens)
    .order("date_courrier", { ascending: false, nullsFirst: false })
    .order("created_at", { ascending: false });
  if (ids) requete = requete.in("id", ids.length ? ids : ["00000000-0000-0000-0000-000000000000"]);
  const { data, error } = await requete;
  if (error) throw new Error(`Courriers illisibles : ${error.message}`);
  return (data ?? []).map((c) => {
    const s = (Array.isArray(c.sites) ? c.sites[0] : c.sites) as { nom: string; site: string } | null;
    return {
      id: c.id as string,
      numero: (c.numero as string) ?? "",
      siteId: c.site_id as string,
      client: s?.nom ?? "",
      site: s?.site ?? "",
      dateCourrier: (c.date_courrier as string | null) ?? "",
      objet: (c.objet as string) ?? "",
      correspondant: (c.correspondant as string) ?? "",
      archiveLe: (c.created_at as string) ?? "",
    };
  });
}
