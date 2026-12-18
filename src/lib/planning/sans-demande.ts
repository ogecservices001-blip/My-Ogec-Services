import type { SupabaseClient } from "@supabase/supabase-js";
import { cleIntervention } from "./intervention";
import { libelleSeries, seriesDe } from "./series-visite";
import { chargerEtatsValidation } from "./validation";
import type { JourDemande } from "./periode";

export type InterventionSansDemande = {
  cle: string;
  premierCreneauId: string;
  siteId: string;
  client_nom: string;
  site: string;
  objet: string;
  jours: JourDemande[];
  techniciens: string[];
};

type Ligne = {
  id: string;
  site_id: string | null;
  devis_id: string | null;
  visite_numero: number | null;
  demande_nature: string;
  demande_objet: string;
  visite_total: number | null;
  visite_annee: number | null;
  autres_series: unknown;
  date: string;
  heure_debut: string | null;
  client_nom: string;
  site: string;
  creneau_techniciens: { profiles: { name: string } | { name: string }[] | null }[] | null;
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function interventionsSansDemande(supabase: SupabaseClient<any>, aujourdhui: string): Promise<InterventionSansDemande[]> {
  const { data } = await supabase
    .from("creneaux_planning")
    .select("id, site_id, devis_id, visite_numero, visite_total, visite_annee, autres_series, demande_nature, demande_objet, date, heure_debut, client_nom, site, creneau_techniciens(profiles(name))")
    .gte("date", aujourdhui)
    .eq("annule", false)
    .not("site_id", "is", null)
    .order("date")
    .limit(3000);
  const lignes = (data ?? []) as Ligne[];
  if (lignes.length === 0) return [];
  const etats = await chargerEtatsValidation(supabase, lignes.map((l) => l.id));
  const sans = lignes.filter((l) => !etats.has(l.id));
  const devisIds = [...new Set(sans.map((l) => l.devis_id).filter((x): x is string => Boolean(x)))];
  const { data: devis } = devisIds.length ? await supabase.from("devis").select("id, numero, libelle").in("id", devisIds) : { data: [] };
  const devisParId = new Map(((devis ?? []) as { id: string; numero: string; libelle: string }[]).map((d) => [d.id, d]));

  const groupes = new Map<string, InterventionSansDemande>();
  for (const l of sans) {
    const cle = cleIntervention(l);
    let g = groupes.get(cle);
    if (!g) {
      const dv = l.devis_id ? devisParId.get(l.devis_id) : null;
      const objet = dv
        ? `Travaux — devis ${[dv.numero, dv.libelle].filter(Boolean).join(" — ")}`
        : l.demande_nature
          ? `${l.demande_nature} — ${l.demande_objet}`
          : l.visite_numero
            ? `Visite d'entretien ${libelleSeries(seriesDe(l))} — ${l.visite_annee ?? ""}`
            : "Intervention";
      g = { cle, premierCreneauId: l.id, siteId: l.site_id ?? "", client_nom: l.client_nom, site: l.site, objet, jours: [], techniciens: [] };
      groupes.set(cle, g);
    }
    if (!g.jours.some((j) => j.date === l.date)) g.jours.push({ date: l.date, heure: l.heure_debut });
    for (const ct of l.creneau_techniciens ?? []) {
      const profils = Array.isArray(ct.profiles) ? ct.profiles : ct.profiles ? [ct.profiles] : [];
      for (const p of profils) if (!g.techniciens.includes(p.name)) g.techniciens.push(p.name);
    }
  }
  return [...groupes.values()];
}
