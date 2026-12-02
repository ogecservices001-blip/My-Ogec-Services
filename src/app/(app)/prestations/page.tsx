import { requireProfile } from "@/lib/auth";
import { chargerLignesPrestations } from "@/lib/prestations/charger-lignes";
import { PrestationsListe } from "./liste";

export default async function PrestationsPage() {
  const profile = await requireProfile();
  const lignes = await chargerLignesPrestations();

  const isAdmin = profile.role === "admin";

  return <PrestationsListe lignes={isAdmin ? lignes : lignes.map((l) => ({ ...l, montant: null }))} isAdmin={isAdmin} vue="a_realiser" />;
}
