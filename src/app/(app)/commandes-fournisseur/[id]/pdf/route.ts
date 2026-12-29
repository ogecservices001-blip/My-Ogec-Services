import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { requireAdmin } from "@/lib/auth";
import { genererPdfCommande } from "@/lib/commandes-fournisseur/pdf";
import { chargerAnnexesCommande, chargerSiteCommande } from "@/lib/commandes-fournisseur/annexes";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const { id } = await params;
  const supabase = await createClient();

  const { data: commande, error } = await supabase.from("commandes_fournisseur").select("*").eq("id", id).single();
  if (error || !commande) return NextResponse.json({ erreur: "Commande introuvable." }, { status: 404 });

  const [{ data: devis }, { data: fournisseur }] = await Promise.all([
    commande.devis_id
      ? supabase.from("devis").select("*").eq("id", commande.devis_id).single()
      : Promise.resolve({ data: null }),
    supabase.from("fournisseurs").select("*").eq("id", commande.fournisseur_id).single(),
  ]);
  if ((commande.devis_id && !devis) || !fournisseur) return NextResponse.json({ erreur: "Devis ou fournisseur introuvable." }, { status: 404 });

  let pdfBytes: Buffer;
  try {
    pdfBytes = await genererPdfCommande({ commande, devis, fournisseur, annexes: await chargerAnnexesCommande(supabase, commande.annexes), site: await chargerSiteCommande(supabase, devis?.site_id) });
  } catch (e) {
    return new NextResponse(e instanceof Error ? e.message : "PDF impossible à générer.", { status: 500 });
  }
  return new NextResponse(new Uint8Array(pdfBytes), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${commande.numero || "commande-fournisseur"}.pdf"`,
    },
  });
}
