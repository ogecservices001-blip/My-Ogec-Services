import { readFile } from "fs/promises";
import path from "path";
import ExcelJS from "exceljs";
import { LIGNES_MAX_FACTURE, nombreDe, type FacturePreparee } from "./facture-preparee";

const PREMIERE_LIGNE = 27;

function dateExcel(iso: string): Date | string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  return m ? new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]))) : "";
}

function nombreOuTexte(v: string): number | string {
  const n = nombreDe(v);
  return n === null ? v.trim() : n;
}

export async function genererExcelFacture(f: FacturePreparee, numeroFacture = ""): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  const modele = await readFile(path.join(process.cwd(), "public", "modele-facture.xlsx"));
  await wb.xlsx.load(modele.buffer.slice(modele.byteOffset, modele.byteOffset + modele.byteLength) as ArrayBuffer);
  const ws = wb.worksheets[0];

  ws.eachRow({ includeEmpty: true }, (row) =>
    row.eachCell({ includeEmpty: true }, (cell) => {
      const fill = cell.fill as ExcelJS.FillPattern | undefined;
      if (fill?.type === "pattern" && (fill.fgColor as { indexed?: number } | undefined)?.indexed === 58) cell.fill = { type: "pattern", pattern: "none" };
    }),
  );

  ws.getCell("I57").style = { ...ws.getCell("I57").style, fill: ws.getCell("L27").fill };

  // Modes de paiement : liste déroulante gardée, mais écrite dans la validation
  // et non plus dans la colonne A visible.
  for (const adresse of ["C53", "C119"]) {
    const cell = ws.getCell(adresse);
    if (cell.dataValidation?.type === "list") cell.dataValidation = { ...cell.dataValidation, formulae: ['"Chèque,Crédit,Autre"'] };
  }
  for (const adresse of ["A2", "A3", "A4", "A65", "A66", "A67", "A68"]) ws.getCell(adresse).value = null;
  ws.getColumn("A").hidden = true;

  // Deux pages imprimées : la facture, puis la clause de réserve de propriété.
  ws.pageSetup.printArea = "B2:L112";
  ws.getRow(62).addPageBreak();
  for (let ligne = 63; ligne <= 85; ligne++) {
    const cellule = ws.getCell(`B${ligne}`);
    if (!cellule.fill) cellule.fill = { type: "pattern", pattern: "none" };
    ws.getRow(ligne).hidden = true;
  }
  for (const colonne of ["B", "C", "D", "E", "F", "G", "H", "I", "J", "K", "L"]) {
    const cellule = ws.getCell(`${colonne}62`);
    cellule.border = { ...cellule.border, bottom: { style: "hair" } };
  }
  ws.pageSetup.verticalCentered = false;
  ws.headerFooter.oddFooter = '&C&"Arial"&9Page &P/&N';
  ws.pageSetup.margins = { ...ws.pageSetup.margins!, footer: 0.2 };
  let hauteurFacture = 0;
  for (let ligne = 2; ligne <= 62; ligne++) hauteurFacture += ws.getRow(ligne).height ?? 15;
  for (let ligne = 86; ligne <= 112; ligne++) ws.getRow(ligne).height = (hauteurFacture * 0.93) / 27;
  const clause = ws.getCell("B87");
  clause.alignment = { ...clause.alignment, vertical: "middle" };
  for (const ligne of [12, 13]) {
    ws.unMergeCells(`C${ligne}:D${ligne}`);
    ws.mergeCells(`C${ligne}:E${ligne}`);
  }
  const policeLigne = { ...ws.getCell("C28").font };
  const policeCellule = (adresse: string, font: Partial<ExcelJS.Font>) => {
    const cell = ws.getCell(adresse);
    cell.style = { ...cell.style, font: { ...font } };
  };
  for (let r = PREMIERE_LIGNE; r < PREMIERE_LIGNE + LIGNES_MAX_FACTURE; r++) policeCellule(`C${r}`, policeLigne);

  const ecrire = (adresse: string, valeur: ExcelJS.CellValue) => {
    ws.getCell(adresse).value = valeur === "" ? null : valeur;
  };

  ecrire("C10", f.numeroClient);
  ecrire("C11", f.contrat);
  ecrire("C12", f.numeroBi);
  ecrire("C13", f.devis);
  ecrire("C14", dateExcel(f.date));
  ecrire("C15", f.ordreService);
  ecrire("C16", f.tel);
  f.adresse.slice(0, 5).forEach((l, i) => ecrire(`G${10 + i}`, l));

  const [site, ...reste] = f.titre.split(" - ");
  const policeTitre = { ...ws.getCell("C19").font };
  ws.getCell("C19").value = f.titre.trim()
    ? {
        richText: [
          { text: site, font: { ...policeTitre, bold: true } },
          ...(reste.length ? [{ text: ` - ${reste.join(" - ")}`, font: { ...policeTitre, bold: false } }] : []),
        ],
      }
    : null;

  f.references.slice(0, 3).forEach((r, i) => {
    const cell = ws.getCell(`C${23 + i}`);
    cell.value = r || null;
    if (i === 0 && r) policeCellule(`C${23 + i}`, { ...cell.font, bold: true });
  });

  f.lignes.slice(0, LIGNES_MAX_FACTURE).forEach((l, i) => {
    const r = PREMIERE_LIGNE + i;
    ecrire(`B${r}`, l.quantite.trim() ? nombreOuTexte(l.quantite) : "");
    ecrire(`C${r}`, l.designation);
    if (!l.quantite.trim() && !l.pu.trim()) policeCellule(`C${r}`, { ...policeLigne, bold: true });
    ecrire(`K${r}`, l.pu.trim() ? nombreOuTexte(l.pu) : "");
  });

  ecrire("C54", f.reglement);
  if (numeroFacture.trim()) ws.getCell("J2").value = `Facture n° ${numeroFacture.trim()}`;

  return Buffer.from(await wb.xlsx.writeBuffer());
}
