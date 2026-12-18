import { NextResponse, type NextRequest } from "next/server";
import { accesClient } from "@/lib/espace-client/session-site";
import { reponsePdf } from "@/lib/espace-client/pdf";
import { anneeClient, libellesSites, nomClient, previsionnelClient } from "@/lib/espace-client/previsionnel";
import { genererPdfPrevisionnel } from "@/lib/planning/previsionnel-pdf";

export async function GET(request: NextRequest) {
  const { admin, sites } = await accesClient();
  if (sites.length === 0) return NextResponse.json({ erreur: "Aucun site." }, { status: 404 });
  const annee = anneeClient(request.nextUrl.searchParams.get("an"));
  const p = await previsionnelClient(admin, sites, annee);
  const pdf = await genererPdfPrevisionnel(p, nomClient(sites), libellesSites(sites).map((s) => s.libelle));
  return reponsePdf(new Uint8Array(pdf), `Planning previsionnel ${annee}.pdf`);
}
