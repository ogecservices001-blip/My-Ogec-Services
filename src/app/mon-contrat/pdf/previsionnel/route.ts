import { NextResponse, type NextRequest } from "next/server";
import { accesClient } from "@/lib/espace-client/session-site";
import { reponsePdf } from "@/lib/espace-client/pdf";
import { anneeClient, libellesSites, nomClient, previsionnelClient } from "@/lib/espace-client/previsionnel";
import { genererPdfPrevisionnel } from "@/lib/planning/previsionnel-pdf";
import { filtrerLignes, libelleFiltre, lireFiltre, sitesFiltres } from "@/lib/planning/previsionnel-filtre";

export async function GET(request: NextRequest) {
  const { admin, sites } = await accesClient();
  if (sites.length === 0) return NextResponse.json({ erreur: "Aucun site." }, { status: 404 });
  const params = request.nextUrl.searchParams;
  const annee = anneeClient(params.get("an"));
  const filtre = lireFiltre(params);
  const p = await previsionnelClient(admin, sites, annee);
  const lignes = filtrerLignes(p.lignes, filtre);
  const libelles = sitesFiltres(libellesSites(sites), filtre, lignes).map((s) => s.libelle);
  const pdf = await genererPdfPrevisionnel({ ...p, lignes }, nomClient(sites), libelles, libelleFiltre(filtre));
  return reponsePdf(new Uint8Array(pdf), `Planning previsionnel ${annee}.pdf`);
}
