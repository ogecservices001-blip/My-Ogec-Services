import type { SupabaseClient } from "@supabase/supabase-js";
import { recupererToutesLesLignes } from "@/lib/supabase/pagination";

export const FAMILLES_DESENFUMAGE = ["mod_ext_def", "mod_trap_def"];
export const JOURS_ALERTE = 30;

export type EtatDesenfumage = "retard" | "bientot" | "a_jour" | "a_completer";

export type SuiviDesenfumage = {
  siteId: string;
  client: string;
  site: string;
  nAffaire: string;
  nbEquipements: number;
  dernier: string | null;
  prochain: string | null;
  etat: EtatDesenfumage;
};

export const LIBELLE_ETAT_DESENFUMAGE: Record<EtatDesenfumage, string> = {
  retard: "En retard",
  bientot: "À faire dans le mois",
  a_jour: "À jour",
  a_completer: "Date à saisir",
};

export const aujourdhuiReunion = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Indian/Reunion" }).format(new Date());

export function ajouterUnAn(iso: string): string {
  const [a, m, j] = iso.split("-").map(Number);
  const d = new Date(Date.UTC(a + 1, m - 1, 1));
  const dernier = new Date(Date.UTC(a + 1, m, 0)).getUTCDate();
  d.setUTCDate(Math.min(j, dernier));
  return d.toISOString().slice(0, 10);
}

function ajouterJours(iso: string, jours: number): string {
  return new Date(Date.parse(`${iso}T00:00:00Z`) + jours * 86_400_000).toISOString().slice(0, 10);
}

export function etatDesenfumage(dernier: string | null, jour: string = aujourdhuiReunion()): { prochain: string | null; etat: EtatDesenfumage } {
  if (!dernier) return { prochain: null, etat: "a_completer" };
  const prochain = ajouterUnAn(dernier);
  if (prochain < jour) return { prochain, etat: "retard" };
  if (prochain <= ajouterJours(jour, JOURS_ALERTE)) return { prochain, etat: "bientot" };
  return { prochain, etat: "a_jour" };
}

export const isoVersFr = (iso: string) => iso.split("-").reverse().join("/");

export function frVersIso(valeur: string): string {
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec((valeur ?? "").trim());
  return m ? `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}` : "";
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Client = SupabaseClient<any>;

export async function chargerSuiviDesenfumage(supabase: Client, jour: string = aujourdhuiReunion()): Promise<SuiviDesenfumage[]> {
  const equipements = await recupererToutesLesLignes<{ site_id: string }>((debut, fin) =>
    supabase.from("equipements").select("site_id").in("type_equipement_id", FAMILLES_DESENFUMAGE).order("id").range(debut, fin),
  );
  const nbParSite = new Map<string, number>();
  for (const e of equipements) nbParSite.set(e.site_id, (nbParSite.get(e.site_id) ?? 0) + 1);
  const ids = [...nbParSite.keys()];
  if (ids.length === 0) return [];
  const { data: sites } = await supabase
    .from("sites")
    .select("id, nom, site, n_affaire, date_dernier_controle_desenfumage")
    .in("id", ids);
  return (sites ?? [])
    .map((s) => {
      const dernier = (s.date_dernier_controle_desenfumage as string | null) ?? null;
      return {
        siteId: s.id,
        client: s.nom,
        site: s.site,
        nAffaire: s.n_affaire,
        nbEquipements: nbParSite.get(s.id) ?? 0,
        dernier,
        ...etatDesenfumage(dernier, jour),
      };
    })
    .sort((a, b) => (a.prochain ?? "0000").localeCompare(b.prochain ?? "0000") || a.client.localeCompare(b.client, "fr"));
}

/// Enregistre la date du dernier contrôle d'un site et la recopie (dernier
/// et prochain, au format JJ/MM/AAAA) sur tous ses équipements de
/// désenfumage. Renvoie un message d'erreur, ou null si tout est passé.
export async function enregistrerControleDesenfumageSite(supabase: Client, siteId: string, dateIso: string | null): Promise<string | null> {
  const maj = await supabase.from("sites").update({ date_dernier_controle_desenfumage: dateIso }).eq("id", siteId);
  if (maj.error) return maj.error.message;
  const { data: equipements, error } = await supabase
    .from("equipements")
    .select("id, champs_en_tete")
    .eq("site_id", siteId)
    .in("type_equipement_id", FAMILLES_DESENFUMAGE);
  if (error) return error.message;
  const dernier = dateIso ? isoVersFr(dateIso) : "";
  const prochain = dateIso ? isoVersFr(ajouterUnAn(dateIso)) : "";
  for (const e of equipements ?? []) {
    const champs = { ...((e.champs_en_tete ?? {}) as Record<string, unknown>), dateDernierControleDesenfumage: dernier, dateProchainControleDesenfumage: prochain };
    const r = await supabase.from("equipements").update({ champs_en_tete: champs }).eq("id", e.id);
    if (r.error) return r.error.message;
  }
  return null;
}
