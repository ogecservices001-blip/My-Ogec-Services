import type { SupabaseClient } from "@supabase/supabase-js";
import type { DemandeClientMail } from "./demande-client-email";

type Profil = { name: string; portable: string };

export async function demandeClientDesCreneaux(supabase: SupabaseClient, ids: string[]): Promise<DemandeClientMail | null> {
  if (ids.length === 0) return null;
  const { data } = await supabase
    .from("creneaux_planning")
    .select("demande_nature, demande_objet, creneau_techniciens(profiles(name, portable))")
    .in("id", ids)
    .order("date");
  const lignes = (data ?? []) as { demande_nature: string; demande_objet: string; creneau_techniciens: { profiles: Profil | Profil[] | null }[] }[];
  const premiere = lignes.find((l) => l.demande_nature);
  if (!premiere) return null;
  const intervenants: { nom: string; portable: string }[] = [];
  for (const l of lignes) {
    for (const ct of l.creneau_techniciens ?? []) {
      const p = Array.isArray(ct.profiles) ? ct.profiles[0] : ct.profiles;
      if (p?.name && !intervenants.some((i) => i.nom === p.name)) intervenants.push({ nom: p.name, portable: p.portable ?? "" });
    }
  }
  return { nature: premiere.demande_nature, objet: premiere.demande_objet ?? "", intervenants };
}
