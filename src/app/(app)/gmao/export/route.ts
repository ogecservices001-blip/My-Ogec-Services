import ExcelJS from "exceljs";
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { requireAdmin } from "@/lib/auth";
import type { Equipement, TypeEquipement } from "@/lib/gmao/types";
import { COLONNES_SOMMAIRE, ligneSommaire, trierPourExport } from "@/lib/gmao/equipement-export";
import { finaliserFeuille, nomFichierAvecDate } from "@/lib/excel-export";
import { recupererToutesLesLignes } from "@/lib/supabase/pagination";

/// Exporte le parc GMAO — tous clients confondus si `horsContrat` est
/// absent, sinon filtré (même périmètre que l'écran "Clients sous
/// contrat" / "Clients hors contrat").
export async function GET(request: Request) {
  await requireAdmin();

  const parametres = new URL(request.url).searchParams;
  const horsContratParam = parametres.get("horsContrat");
  const numeros = (parametres.get("numeros") ?? "")
    .split(",")
    .map((n) => n.trim())
    .filter((n) => /^\d+$/.test(n));

  const nomClient = (parametres.get("client") ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-zA-Z0-9]+/g, "_").replace(/^_+|_+$/g, "");

  const supabase = await createClient();
  let requeteSites = supabase.from("sites_view").select("id, nom, site, n_affaire, hors_contrat");
  if (horsContratParam !== null) requeteSites = requeteSites.eq("hors_contrat", horsContratParam === "1");
  if (numeros.length) requeteSites = requeteSites.or(numeros.map((n) => `n_affaire.like.${n}-%`).join(","));
  const [{ data: sites, error: errSites }, { data: types }] = await Promise.all([
    requeteSites,
    supabase.from("types_equipement").select("*"),
  ]);
  if (errSites) return NextResponse.json({ erreur: errSites.message }, { status: 500 });

  let equipements: Equipement[];
  try {
    equipements = await recupererToutesLesLignes<Equipement>((debut, fin) =>
      supabase.from("equipements").select("*").order("nom").order("id").range(debut, fin),
    );
  } catch (e) {
    return NextResponse.json({ erreur: e instanceof Error ? e.message : String(e) }, { status: 500 });
  }

  const sitesById: Record<string, { nom: string; site: string; n_affaire: string }> = {};
  for (const s of sites ?? []) sitesById[s.id] = { nom: s.nom, site: s.site, n_affaire: s.n_affaire };
  const typesById: Record<string, TypeEquipement> = {};
  for (const t of (types ?? []) as TypeEquipement[]) typesById[t.id] = t;

  const workbook = new ExcelJS.Workbook();
  const feuille = workbook.addWorksheet("Sommaire");
  feuille.addRow(COLONNES_SOMMAIRE);
  for (const eq of trierPourExport(equipements, sitesById)) {
    const site = sitesById[eq.site_id];
    if (!site) continue;
    feuille.addRow(ligneSommaire(eq, site, typesById));
  }

  finaliserFeuille(feuille);

  const buffer = await workbook.xlsx.writeBuffer();
  return new NextResponse(buffer, {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${nomFichierAvecDate(numeros.length ? `GMAO_${[nomClient, ...numeros].filter(Boolean).join("_")}_equipements.xlsx` : "GMAO_tous_clients_equipements.xlsx")}"`,
    },
  });
}
