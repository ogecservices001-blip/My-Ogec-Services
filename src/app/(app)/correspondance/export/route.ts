import ExcelJS from "exceljs";
import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { finaliserFeuille, nomFichierAvecDate } from "@/lib/excel-export";
import { chargerCorrespondance, type SensCorrespondance } from "../charger";

const fr = (iso: string) => (iso ? iso.slice(0, 10).split("-").reverse().join("/") : "");

export async function POST(req: Request) {
  await requireAdmin();
  const corps = (await req.json().catch(() => null)) as { sens?: unknown; ids?: unknown } | null;
  const sens: SensCorrespondance = corps?.sens === "reception" ? "reception" : "envoi";
  const ids = Array.isArray(corps?.ids) ? corps.ids.filter((x): x is string => typeof x === "string") : [];
  const courriers = await chargerCorrespondance(await createClient(), sens, ids);

  const workbook = new ExcelJS.Workbook();
  const feuille = workbook.addWorksheet(sens === "envoi" ? "Courriers envoyés" : "Courriers reçus");
  feuille.addRow(["N°", "Date du courrier", "Client", "Site", "Objet", sens === "envoi" ? "Destinataire" : "Expéditeur", "Archivé le"]);
  for (const c of courriers) feuille.addRow([c.numero, fr(c.dateCourrier), c.client, c.site, c.objet, c.correspondant, fr(c.archiveLe)]);
  finaliserFeuille(feuille);
  const tampon = await workbook.xlsx.writeBuffer();
  const nom = nomFichierAvecDate(sens === "envoi" ? "Correspondance envoyée.xlsx" : "Correspondance reçue.xlsx");
  return new NextResponse(new Uint8Array(tampon as ArrayBuffer), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(nom)}`,
      "Cache-Control": "no-store",
    },
  });
}
