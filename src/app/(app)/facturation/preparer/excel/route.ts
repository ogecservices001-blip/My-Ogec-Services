import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { cleObjets, factureValide, lireObjets, preparerFacture } from "@/lib/facturation/facture-preparee";
import { genererExcelFacture } from "@/lib/facturation/excel-facture";

export async function GET(req: Request) {
  await requireAdmin();
  const objets = lireObjets(new URL(req.url).searchParams.get("objets") ?? undefined);
  if (!objets) return new NextResponse("Facture introuvable", { status: 404 });
  const supabase = await createClient();
  const { data: enregistree } = await supabase.from("factures_preparees").select("contenu").eq("cle", cleObjets(objets)).maybeSingle();
  const facture = enregistree && factureValide(enregistree.contenu) ? enregistree.contenu : await preparerFacture(supabase, objets);
  if (!facture) return new NextResponse("Facture introuvable", { status: 404 });

  const premier = objets[0];
  const { data: ligne } = await supabase
    .from(premier.type === "devis" ? "devis" : "bons_intervention")
    .select("facture_numero")
    .eq("id", premier.id)
    .maybeSingle();
  const buffer = await genererExcelFacture(facture, String(ligne?.facture_numero ?? ""));
  return new NextResponse(new Uint8Array(buffer), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(facture.nomFichier)}`,
      "Cache-Control": "no-store",
    },
  });
}
