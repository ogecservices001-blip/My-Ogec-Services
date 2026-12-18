import ExcelJS from "exceljs";
import { NextResponse, type NextRequest } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { finaliserFeuille, nomFichierAvecDate } from "@/lib/excel-export";
import { chargerPrevFacturation, lireMode, MODES_ECHEANCES } from "@/lib/facturation/previsionnel-contrats";

const MOIS = ["Janvier", "Février", "Mars", "Avril", "Mai", "Juin", "Juillet", "Août", "Septembre", "Octobre", "Novembre", "Décembre"];

export async function GET(request: NextRequest) {
  await requireAdmin();
  const params = request.nextUrl.searchParams;
  const annee = Number(params.get("annee"));
  if (!Number.isInteger(annee) || annee < 2020 || annee > 2100) return NextResponse.json({ erreur: "Année invalide." }, { status: 400 });
  const p = await chargerPrevFacturation(await createClient(), annee, lireMode(params.get("mode")));
  const wb = new ExcelJS.Workbook();
  const f = wb.addWorksheet("Prévisionnel", { views: [{ state: "frozen", ySplit: 1 }] });
  f.addRow(["N° affaire", "Client", "Site", "Montant annuel", "Échéances", ...MOIS, "Total", "Remarque"]).font = { bold: true };
  for (const l of p.lignes) f.addRow([l.nAffaire, l.client, l.site, l.montant, l.echeances, ...l.mois.map((x) => x || null), l.total, l.remarque]);
  const totaux = Array.from({ length: 12 }, (_, i) => Math.round(p.lignes.reduce((t, l) => t + l.mois[i], 0) * 100) / 100);
  f.addRow(["", "TOTAL", "", "", "", ...totaux, Math.round(totaux.reduce((t, x) => t + x, 0) * 100) / 100, ""]).font = { bold: true };
  for (let c = 4; c <= 18; c++) if (c !== 5) f.getColumn(c).numFmt = '#,##0.00 "€"';
  finaliserFeuille(f);
  const a = wb.addWorksheet("À compléter");
  a.addRow(["N° affaire", "Client", "Site", "Manque"]).font = { bold: true };
  for (const c of p.aCompleter) a.addRow([c.nAffaire, c.client, c.site, c.manque]);
  finaliserFeuille(a);
  const mode = MODES_ECHEANCES.find((m) => m.valeur === p.mode)!.libelle.normalize("NFD").replace(/[^\w]+/g, "_");
  return new NextResponse(await wb.xlsx.writeBuffer(), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${nomFichierAvecDate(`Previsionnel_facturation_${annee}_${mode}.xlsx`)}"`,
    },
  });
}
