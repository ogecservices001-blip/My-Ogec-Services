import ExcelJS from "exceljs";
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { requireAdmin } from "@/lib/auth";
import { finaliserFeuille, nomFichierAvecDate } from "@/lib/excel-export";
import { labelPole } from "@/lib/bi/constants";
import { aujourdhuiReunion } from "@/lib/devis/suivi-commercial";
import {
  COLONNES_ENCAISSEMENT,
  COLONNES_FACTURE,
  LIBELLES_ANCIENNETE,
  MODES_ENCAISSEMENT,
  ancienneteDe,
  calculerSoldes,
  type Encaissement,
  type FactureRegistre,
} from "@/lib/facturation/registre";
import { CANAUX_RELANCE, COLONNES_RELANCE, LIBELLES_NIVEAU, type RelanceFacture } from "@/lib/facturation/relances";

const ENTETES = [
  "N° facture",
  "Type",
  "Date facture",
  "Échéance",
  "Client",
  "Site",
  "N° affaire",
  "Pôle",
  "Libellé",
  "Montant HT",
  "TVA %",
  "Montant TTC",
  "Retenue garantie",
  "Net à payer",
  "Réglé",
  "Avoirs déduits",
  "Reste dû",
  "Statut",
  "Retard (jours)",
  "Dernier encaissement",
  "Encaissements (date · montant · mode · banque · réf.)",
  "Dernière relance",
  "Facture d'origine (avoir)",
  "Observations",
];

export async function GET() {
  await requireAdmin();
  const supabase = await createClient();
  const [{ data: f }, { data: e }, { data: rl }] = await Promise.all([
    supabase.from("factures").select(COLONNES_FACTURE).order("annee").order("chrono"),
    supabase.from("encaissements").select(COLONNES_ENCAISSEMENT).order("date_encaissement"),
    supabase.from("relances_factures").select(COLONNES_RELANCE).order("relance_le"),
  ]);
  const relances = (rl ?? []) as unknown as RelanceFacture[];
  const factures = (f ?? []) as unknown as FactureRegistre[];
  const encaissements = (e ?? []) as unknown as Encaissement[];
  const soldes = calculerSoldes(factures, encaissements);
  const aujourdhui = aujourdhuiReunion();

  const workbook = new ExcelJS.Workbook();
  const feuille = workbook.addWorksheet("Suivi encaissement");
  feuille.addRow(ENTETES);
  for (const x of factures) {
    const s = soldes.get(x.id)!;
    const a = ancienneteDe(x.echeance, aujourdhui);
    const detail = encaissements
      .filter((en) => en.facture_id === x.id)
      .map((en) => [en.date_encaissement.split("-").reverse().join("/"), Number(en.montant).toFixed(2), MODES_ENCAISSEMENT[en.mode] ?? en.mode, en.banque, en.reference].filter(Boolean).join(" · "))
      .join(" | ");
    feuille.addRow([
      x.numero,
      x.type === "avoir" ? "Avoir" : "Facture",
      x.date_facture,
      x.echeance,
      x.client_nom,
      x.site_nom,
      x.n_affaire,
      `${x.pole} · ${labelPole(x.pole)}`,
      x.libelle,
      Number(x.montant_ht),
      Number(x.taux_tva),
      Number(x.montant_ttc),
      Number(x.retenue_garantie),
      Number(x.net_a_payer),
      s.regle,
      s.avoirs,
      s.reste,
      s.solde ? "Soldée" : LIBELLES_ANCIENNETE[a.tranche],
      s.solde ? "" : a.retard,
      s.dernierEncaissement,
      detail,
      (() => {
        const r = relances.filter((y) => y.facture_id === x.id).at(-1);
        return r ? `${LIBELLES_NIVEAU[r.niveau]} le ${r.relance_le.split("-").reverse().join("/")} (${CANAUX_RELANCE[r.canal] ?? r.canal})` : "";
      })(),
      x.facture_origine_numero,
      x.observations,
    ]);
  }
  for (const col of [10, 12, 13, 14, 15, 16, 17]) feuille.getColumn(col).numFmt = '#,##0.00 "€"';
  feuille.getRow(1).font = { bold: true };
  feuille.views = [{ state: "frozen", ySplit: 1 }];
  finaliserFeuille(feuille);

  const buffer = await workbook.xlsx.writeBuffer();
  return new NextResponse(buffer, {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${nomFichierAvecDate("suivi_encaissement.xlsx")}"`,
    },
  });
}
