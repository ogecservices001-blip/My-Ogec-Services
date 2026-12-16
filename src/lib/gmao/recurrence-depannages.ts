import type { SupabaseClient } from "@supabase/supabase-js";
import { Poles, Statuts } from "@/lib/bi/constants";

/// Un dépannage sur un équipement : une demande de dépannage (bureau ou QR),
/// ou un BI de dépannage fait sans demande (technicien sur place). Un BI lié
/// à une demande n'est compté qu'une fois, via la demande, mais sur les
/// équipements du BI : le technicien corrige sur place l'équipement annoncé.
export type DepannageEquipement = {
  cle: string;
  equipementId: string;
  siteId: string | null;
  equipementNom: string;
  client: string;
  site: string;
  /// AAAA-MM-JJ
  date: string;
  numero: string;
};

type BiEquipements = { equipement_id: string | null; equipement_nom: string; interventions_supplementaires: unknown };

/// Équipements d'un BI : le principal et ceux ajoutés par « Autre équipement ».
export function equipementsDuBi(b: BiEquipements): Map<string, string> {
  const equipements = new Map<string, string>();
  if (b.equipement_id) equipements.set(b.equipement_id, b.equipement_nom);
  for (const i of (b.interventions_supplementaires as { equipement_id?: string | null; equipement_nom?: string }[] | null) ?? []) {
    if (i.equipement_id && !equipements.has(i.equipement_id)) equipements.set(i.equipement_id, i.equipement_nom ?? "");
  }
  return equipements;
}

function isoDepuisFr(d: string): string {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})/.exec((d ?? "").trim());
  return m ? `${m[3]}-${m[2]}-${m[1]}` : "";
}

function equipementsDeLaDemande(d: { equipement_id: string | null; equipements_supplementaires: string[] | null; equipement_nom: string }): Map<string, string> {
  const ids = [d.equipement_id, ...(d.equipements_supplementaires ?? [])].filter((x): x is string => Boolean(x));
  const noms = d.equipement_nom.split(", ");
  return new Map(ids.map((id, i) => [id, noms.length === ids.length ? noms[i] : d.equipement_nom]));
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function chargerDepannagesEquipements(supabase: SupabaseClient<any>, siteId?: string): Promise<DepannageEquipement[]> {
  let reqDemandes = supabase
    .from("demandes_depannage")
    .select("id, numero, equipement_id, equipements_supplementaires, site_id, equipement_nom, client_nom, client_site, date_creation, bon_intervention_id")
    .is("sans_suite_le", null);
  let reqBons = supabase
    .from("bons_intervention")
    .select("id, numero, equipement_id, equipement_nom, site_id, client_nom, site, date_intervention, date_debut, created_at, interventions_supplementaires")
    .eq("pole", Poles.depannage)
    .neq("statut", Statuts.brouillon)
    .is("depannage_id", null);
  if (siteId) {
    reqDemandes = reqDemandes.eq("site_id", siteId);
    reqBons = reqBons.eq("site_id", siteId);
  }
  const [{ data: demandes }, { data: bons }] = await Promise.all([reqDemandes, reqBons]);
  const idsBi = (demandes ?? []).map((d) => d.bon_intervention_id).filter((x): x is string => Boolean(x));
  const { data: bisLies } = idsBi.length
    ? await supabase
        .from("bons_intervention")
        .select("id, equipement_id, equipement_nom, interventions_supplementaires")
        .in("id", idsBi)
        .neq("statut", Statuts.brouillon)
    : { data: [] };
  const biParId = new Map(((bisLies ?? []) as (BiEquipements & { id: string })[]).map((b) => [b.id, equipementsDuBi(b)]));

  const resultat: DepannageEquipement[] = [];
  for (const d of demandes ?? []) {
    const duBi = d.bon_intervention_id ? biParId.get(d.bon_intervention_id) : undefined;
    const equipements = duBi && duBi.size > 0 ? duBi : equipementsDeLaDemande(d);
    for (const [equipementId, nom] of equipements) {
      resultat.push({
        cle: `dem-${d.id}-${equipementId}`,
        equipementId,
        siteId: d.site_id,
        equipementNom: nom,
        client: d.client_nom,
        site: d.client_site,
        date: String(d.date_creation).slice(0, 10),
        numero: `N°${d.numero}`,
      });
    }
  }
  for (const b of bons ?? []) {
    const date = isoDepuisFr(b.date_intervention || b.date_debut) || String(b.created_at).slice(0, 10);
    for (const [equipementId, nom] of equipementsDuBi(b)) {
      resultat.push({
        cle: `bi-${b.id}-${equipementId}`,
        equipementId,
        siteId: b.site_id,
        equipementNom: nom,
        client: b.client_nom,
        site: b.site,
        date,
        numero: b.numero,
      });
    }
  }
  return resultat;
}

/// Date d'il y a 12 mois (AAAA-MM-JJ).
export function ilYaDouzeMois(): string {
  const d = new Date();
  d.setUTCFullYear(d.getUTCFullYear() - 1);
  return d.toISOString().slice(0, 10);
}
