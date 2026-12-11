import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { chargerCaFacturable } from "@/lib/facturation/ca-facturable";
import { cleObjets, factureValide, lireObjets, preparerFacture } from "@/lib/facturation/facture-preparee";
import { FormulaireFacture } from "./formulaire";

export default async function PreparerFacturePage({ searchParams }: { searchParams: Promise<{ objets?: string }> }) {
  await requireAdmin();
  const objets = lireObjets((await searchParams).objets);
  if (!objets) notFound();
  const supabase = await createClient();
  const cle = cleObjets(objets);

  const [depuisAppli, { data: enregistree }, lignesCa] = await Promise.all([
    preparerFacture(supabase, objets),
    supabase.from("factures_preparees").select("contenu, modifie_par, updated_at").eq("cle", cle).maybeSingle(),
    chargerCaFacturable(supabase),
  ]);
  if (!depuisAppli) notFound();
  const lignes = objets.map((o) => lignesCa.find((l) => l.type === o.type && l.id === o.id)).filter((l) => l !== undefined);
  const sauvee = enregistree && factureValide(enregistree.contenu) ? enregistree.contenu : null;

  return (
    <FormulaireFacture
      key={enregistree?.updated_at ?? "appli"}
      objets={cle}
      initiale={sauvee ?? depuisAppli}
      modifiee={sauvee ? { par: enregistree!.modifie_par, le: enregistree!.updated_at } : null}
      lignes={lignes}
    />
  );
}
