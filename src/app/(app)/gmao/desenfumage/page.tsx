import { requireAdminOuAccueil } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { chargerSuiviDesenfumage } from "@/lib/gmao/desenfumage";
import { TableauDesenfumage } from "./tableau";

export const dynamic = "force-dynamic";

export default async function ControlesDesenfumagePage() {
  await requireAdminOuAccueil();
  const supabase = await createClient();
  const suivi = await chargerSuiviDesenfumage(supabase);
  return <TableauDesenfumage suivi={suivi} />;
}
