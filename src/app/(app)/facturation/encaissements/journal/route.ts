import ExcelJS from "exceljs";
import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { finaliserFeuille, nomFichierAvecDate } from "@/lib/excel-export";
import { labelPole } from "@/lib/bi/constants";
import { COLONNES_ENCAISSEMENT, COLONNES_FACTURE, MODES_ENCAISSEMENT, arrondi, type Encaissement, type FactureRegistre } from "@/lib/facturation/registre";

const fr = (iso: string) => (iso ? iso.slice(0, 10).split("-").reverse().join("/") : "");

export async function GET(req: Request) {
  await requireAdmin();
  const moisParam = new URL(req.url).searchParams.get("mois") ?? "";
  const mois = /^\d{4}-\d{2}$/.test(moisParam) ? moisParam : "";
  const supabase = await createClient();
  let requete = supabase.from("encaissements").select(COLONNES_ENCAISSEMENT).order("date_encaissement").order("created_at");
  if (mois) {
    const [a, m] = mois.split("-").map(Number);
    const suivant = m === 12 ? `${a + 1}-01-01` : `${a}-${String(m + 1).padStart(2, "0")}-01`;
    requete = requete.gte("date_encaissement", `${mois}-01`).lt("date_encaissement", suivant);
  }
  const [{ data: e, error: errE }, { data: f, error: errF }] = await Promise.all([requete, supabase.from("factures").select(COLONNES_FACTURE)]);
  if (errE || errF) return new NextResponse(`Journal illisible : ${(errE ?? errF)?.message}`, { status: 500 });
  const encaissements = (e ?? []) as unknown as Encaissement[];
  const factures = new Map(((f ?? []) as unknown as FactureRegistre[]).map((x) => [x.id, x]));

  const workbook = new ExcelJS.Workbook();
  const feuille = workbook.addWorksheet("Journal des encaissements");
  feuille.addRow(["Date", "N° facture", "Client", "Site", "N° affaire", "Pôle", "Montant", "Mode", "Banque", "Référence", "Saisi par"]);
  for (const x of encaissements) {
    const fa = factures.get(x.facture_id);
    feuille.addRow([
      fr(x.date_encaissement),
      fa?.numero ?? "",
      fa?.client_nom ?? "",
      fa?.site_nom ?? "",
      fa?.n_affaire ?? "",
      fa ? `${fa.pole} · ${labelPole(fa.pole)}` : "",
      Number(x.montant),
      MODES_ENCAISSEMENT[x.mode] ?? x.mode,
      x.banque,
      x.reference,
      x.saisi_par,
    ]);
  }
  feuille.addRow(["Total", "", "", "", "", "", arrondi(encaissements.reduce((t, x) => t + Number(x.montant), 0))]).font = { bold: true };
  finaliserFeuille(feuille);
  const tampon = await workbook.xlsx.writeBuffer();
  const nom = nomFichierAvecDate(`Journal encaissements ${mois ? mois.split("-").reverse().join("-") : "tous"}.xlsx`);
  return new NextResponse(new Uint8Array(tampon as ArrayBuffer), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(nom)}`,
      "Cache-Control": "no-store",
    },
  });
}
