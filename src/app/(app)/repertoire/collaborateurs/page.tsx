import { createClient } from "@/lib/supabase/server";
import { getCurrentProfile } from "@/lib/profile";
import type { Profil } from "@/lib/types";
import { CollaborateursListe } from "./collaborateurs-liste";

export default async function CollaborateursPage() {
  const supabase = await createClient();
  const profile = await getCurrentProfile();

  const { data } = await supabase.from("profiles").select("*").order("name");
  const isAdmin = profile?.role === "admin";
  const { data: connexions } = isAdmin ? await supabase.rpc("dernieres_connexions") : { data: null };
  const dernieresConnexions: Record<string, { derniere: string | null; appareil: string | null }> = {};
  for (const c of connexions ?? []) dernieresConnexions[c.user_id] = { derniere: c.derniere, appareil: c.appareil };

  return (
    <CollaborateursListe
      profils={(data as Profil[]) ?? []}
      isAdmin={isAdmin}
      dernieresConnexions={dernieresConnexions}
    />
  );
}
