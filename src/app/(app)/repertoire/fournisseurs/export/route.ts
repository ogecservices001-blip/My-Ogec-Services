import ExcelJS from "exceljs";
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { requireAdmin } from "@/lib/auth";
import { finaliserFeuille, nomFichierAvecDate } from "@/lib/excel-export";
import { tvaSurFacture, type Interlocuteur } from "@/lib/validation/fournisseur";
import { telInternational, indicatifTel } from "@/lib/format";
import type { Fournisseur } from "@/lib/types";

const ENTETES = [
  "Noms Fournisseurs",
  "Nature Fourniture",
  "Interlocuteurs",
  "Tel",
  "Portable",
  "email",
  "Adresse",
  "Complément d'adresse",
  "Code postal",
  "Ville",
  "Localisation",
  "Raison sociale exacte",
  "Forme juridique",
  "SIREN (9 chiffres)",
  "SIRET (14 chiffres)",
  "N° TVA intracom.",
  "RCS / RM (ville)",
  "TVA sur facture",
  "Délai de paiement",
  "Mode de règlement",
  "CGV reçues",
  "IBAN",
  "BIC / SWIFT",
  "Fiche mise à jour le",
  "Code commande",
];

/// Exporte tous les fournisseurs, une ligne par interlocuteur (un
/// fournisseur sans interlocuteur donne une seule ligne vide côté
/// contact) — même disposition que le classeur "Base Fournisseurs" du
/// bureau, réimportable tel quel via /repertoire/fournisseurs/importer.
export async function GET() {
  await requireAdmin();

  const supabase = await createClient();
  const { data, error } = await supabase.from("fournisseurs").select("*").order("nom");
  if (error) {
    return NextResponse.json({ erreur: error.message }, { status: 500 });
  }
  const fournisseurs = (data ?? []) as Fournisseur[];

  const workbook = new ExcelJS.Workbook();
  const feuille = workbook.addWorksheet("Base Fournisseurs");
  feuille.addRow(ENTETES);

  for (const f of fournisseurs) {
    const interlocuteurs = (f.interlocuteurs as unknown as Interlocuteur[] | null) ?? [];
    const lignes = interlocuteurs.length > 0 ? interlocuteurs : [{ nom: "", tel: "", portable: "", email: "" }];
    const indicatif = indicatifTel(f.localisation);
    for (const it of lignes) {
      feuille.addRow([
        f.nom,
        f.nature_fourniture,
        it.nom,
        telInternational(it.tel, indicatif),
        telInternational(it.portable, indicatif),
        it.email,
        f.adresse,
        f.complement_adresse,
        f.code_postal,
        f.commune,
        f.localisation,
        f.raison_sociale_exacte,
        f.forme_juridique,
        f.siren,
        f.siret,
        f.tva_intracom,
        f.rcs_rm,
        tvaSurFacture(f.localisation),
        f.delai_paiement,
        f.mode_reglement,
        f.cgv_recues,
        f.iban,
        f.bic,
        f.fiche_maj_le,
        f.code_commande,
      ]);
    }
  }

  finaliserFeuille(feuille);

  const buffer = await workbook.xlsx.writeBuffer();
  return new NextResponse(buffer, {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${nomFichierAvecDate("fournisseurs.xlsx")}"`,
    },
  });
}
