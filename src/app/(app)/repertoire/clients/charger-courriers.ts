import type { SupabaseClient } from "@supabase/supabase-js";
import type { CourrierLigne } from "./courriers-vue";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function chargerCourriers(supabase: SupabaseClient<any>, sites: { id: string; site: string }[]): Promise<CourrierLigne[]> {
  if (sites.length === 0) return [];
  const nomSite = new Map(sites.map((s) => [s.id, s.site]));
  const { data } = await supabase
    .from("courriers")
    .select("id, numero, site_id, sens, date_courrier, objet, correspondant, fichier_nom, created_at")
    .in("site_id", sites.map((s) => s.id))
    .order("date_courrier", { ascending: false, nullsFirst: false })
    .order("created_at", { ascending: false });
  return (data ?? []).map((c) => ({
    id: c.id,
    numero: c.numero ?? "",
    siteId: c.site_id,
    site: nomSite.get(c.site_id) ?? "",
    sens: c.sens as CourrierLigne["sens"],
    dateCourrier: c.date_courrier ?? "",
    objet: c.objet,
    correspondant: c.correspondant,
    fichierNom: c.fichier_nom,
    archiveLe: c.created_at,
  }));
}
