import { NextResponse, type NextRequest } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { nomFichierAvecDate } from "@/lib/excel-export";
import { aujourdhuiReunion, construireClasseurVisites } from "@/lib/planning/visites-excel";

export async function GET(request: NextRequest) {
  await requireAdmin();
  const params = request.nextUrl.searchParams;
  const demandee = Number(params.get("annee"));
  const annee = Number.isInteger(demandee) && demandee >= 2020 && demandee <= 2100 ? demandee : aujourdhuiReunion().annee;
  const client = params.get("client") ?? "";
  const site = params.get("site") ?? "";
  const workbook = await construireClasseurVisites(await createClient(), annee, { client, site });
  const nom = (site || client).normalize("NFD").replace(/[^\w-]+/g, "_").slice(0, 60);
  return new NextResponse(await workbook.xlsx.writeBuffer(), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${nomFichierAvecDate(`Visites_a_planifier_${annee}${nom ? `_${nom}` : ""}.xlsx`)}"`,
    },
  });
}
