import { NextResponse, type NextRequest } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { chargerPrevisionnel } from "@/lib/planning/previsionnel";
import { genererPdfPrevisionnel } from "@/lib/planning/previsionnel-pdf";
import { resoudreCiblePrevisionnel } from "@/lib/planning/previsionnel-cible";
import { filtrerLignes, libelleFiltre, lireFiltre, sitesFiltres } from "@/lib/planning/previsionnel-filtre";

export async function GET(request: NextRequest) {
  await requireAdmin();
  const params = request.nextUrl.searchParams;
  const annee = Number(params.get("annee"));
  if (!Number.isInteger(annee) || annee < 2020 || annee > 2100) return NextResponse.json({ erreur: "Année invalide." }, { status: 400 });
  const supabase = await createClient();
  const cible = await resoudreCiblePrevisionnel(supabase, { siteId: params.get("site") ?? undefined, groupe: params.get("groupe") ?? undefined });
  if (!cible) return NextResponse.json({ erreur: "Aucun site sous contrat." }, { status: 404 });
  const filtre = lireFiltre(params);
  const p = await chargerPrevisionnel(supabase, cible.sites, annee);
  const lignes = filtrerLignes(p.lignes, filtre);
  const sites = sitesFiltres(cible.sites, filtre, lignes);
  const pdf = await genererPdfPrevisionnel({ ...p, lignes }, cible.client, sites.map((s) => s.libelle), libelleFiltre(filtre));
  const nom = `Planning previsionnel ${annee} ${cible.client}${sites.length === 1 ? ` ${sites[0].libelle}` : ""}`.normalize("NFD").replace(/[^\w -]+/g, "").trim();
  return new NextResponse(new Uint8Array(pdf), {
    headers: { "Content-Type": "application/pdf", "Content-Disposition": `inline; filename="${nom}.pdf"` },
  });
}
