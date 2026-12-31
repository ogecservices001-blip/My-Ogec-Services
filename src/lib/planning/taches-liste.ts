import type { createClient } from "@/lib/supabase/server";
import type { TacheAccueil } from "@/app/(app)/tuile-taches";
import { lundiDeLaSemaine } from "@/lib/planning/dates";

type Client = Awaited<ReturnType<typeof createClient>>;

export async function chargerTaches(supabase: Client): Promise<TacheAccueil[]> {
  const { data } = await supabase
    .from("creneaux_planning")
    .select("id, date, tache_type, tache_description, client_nom, site, tache_faite_le, tache_faite_par, tache_commentaire, creneau_techniciens(technicien_id, profiles(id, name))")
    .neq("tache_type", "")
    .eq("annule", false)
    .order("date");
  return (data ?? []).map((c) => {
    const cible = [c.client_nom, c.site].filter(Boolean).join(" — ");
    return {
      id: c.id,
      date: c.date,
      type: c.tache_type,
      cible,
      description: c.tache_description,
      titre: [c.tache_type, c.client_nom || c.tache_description].filter(Boolean).join(" — "),
      techniciens: (c.creneau_techniciens ?? []).flatMap((ct) =>
        (Array.isArray(ct.profiles) ? ct.profiles : ct.profiles ? [ct.profiles] : []) as { id: string; name: string }[],
      ),
      faiteLe: c.tache_faite_le,
      faitePar: c.tache_faite_par,
      commentaire: c.tache_commentaire,
      lien: `/planning?semaine=${lundiDeLaSemaine(c.date)}&creneau=${c.id}`,
    };
  });
}
