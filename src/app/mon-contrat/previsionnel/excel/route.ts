import ExcelJS from "exceljs";
import { NextResponse, type NextRequest } from "next/server";
import { accesClient } from "@/lib/espace-client/session-site";
import { anneeClient, previsionnelClient } from "@/lib/espace-client/previsionnel";
import { filtrerLignes, lireFiltre } from "@/lib/planning/previsionnel-filtre";
import { formaterDate } from "@/lib/format";

export async function GET(request: NextRequest) {
  const { admin, sites } = await accesClient();
  if (sites.length === 0) return NextResponse.json({ erreur: "Aucun site." }, { status: 404 });
  const params = request.nextUrl.searchParams;
  const annee = anneeClient(params.get("an"));
  const p = await previsionnelClient(admin, sites, annee);
  const lignes = [...filtrerLignes(p.lignes, lireFiltre(params))].sort(
    (a, b) => a.region.localeCompare(b.region, "fr") || a.site.localeCompare(b.site, "fr") || a.tri.localeCompare(b.tri),
  );

  const wb = new ExcelJS.Workbook();
  const f = wb.addWorksheet("Planning prévisionnel", { views: [{ state: "frozen", ySplit: 1 }] });
  f.columns = [
    { header: "Zone", width: 14 },
    { header: "Site", width: 40 },
    { header: "Visite", width: 14 },
    { header: "Date", width: 36 },
  ];
  f.getRow(1).font = { bold: true };
  for (const l of lignes) {
    const dates = l.confirme
      ? l.datesIso.map((d) => formaterDate(d)).join(" · ")
      : l.semaines
        ? `Semaine ${l.semaines.replace(/^S0?/, "")} (${l.periode}) — date à confirmer`
        : `À confirmer (${l.periode})`;
    f.addRow([l.region, l.site, l.visites, dates]);
  }
  f.autoFilter = { from: "A1", to: "D1" };

  return new NextResponse(await wb.xlsx.writeBuffer(), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="Planning_previsionnel_${annee}.xlsx"`,
      "Cache-Control": "no-store",
    },
  });
}
