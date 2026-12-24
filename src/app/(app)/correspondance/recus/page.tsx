import { requireAdminOuAccueil } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { chargerCorrespondance } from "../charger";
import { ListeCorrespondance } from "../liste";

export default async function Page() {
  await requireAdminOuAccueil();
  const courriers = await chargerCorrespondance(await createClient(), "reception");
  return <ListeCorrespondance sens="reception" courriers={courriers} />;
}
