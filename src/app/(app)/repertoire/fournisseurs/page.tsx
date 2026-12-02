import { createClient } from "@/lib/supabase/server";
import { getCurrentProfile } from "@/lib/profile";
import type { Fournisseur } from "@/lib/types";
import { FournisseursListe } from "./fournisseurs-liste";

export default async function FournisseursListePage() {
  const supabase = await createClient();
  const profile = await getCurrentProfile();

  const isAdmin = profile?.role === "admin";

  // Technicien : les coordonnées seulement (ni IBAN, ni infos juridiques).
  const { data } = await supabase
    .from("fournisseurs")
    .select(isAdmin ? "*" : "id, nom, nature_fourniture, localisation, adresse, complement_adresse, code_postal, commune, interlocuteurs")
    .order("nom");

  return (
    <FournisseursListe
      fournisseurs={(data as unknown as Fournisseur[]) ?? []}
      isAdmin={isAdmin}
    />
  );
}
