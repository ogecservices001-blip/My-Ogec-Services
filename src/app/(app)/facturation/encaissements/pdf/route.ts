import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { telechargerPdfFacture } from "@/lib/facturation/pdf-facture";

export async function GET(req: Request) {
  await requireAdmin();
  const params = new URL(req.url).searchParams;
  const id = params.get("id") ?? "";
  const numero = params.get("numero") ?? "";
  if (!id && !numero) return new NextResponse("Facture non précisée.", { status: 400 });
  const supabase = await createClient();
  const requete = supabase.from("factures").select("numero, pdf_path");
  const { data } = await (id ? requete.eq("id", id) : requete.eq("numero", numero)).maybeSingle();
  if (!data) return new NextResponse("Facture introuvable.", { status: 404 });
  if (!data.pdf_path) return new NextResponse(`La facture ${data.numero} n'a pas encore de PDF. Génère-le depuis le Suivi Encaissement.`, { status: 404 });
  const pdf = await telechargerPdfFacture(supabase, data.pdf_path);
  if (!pdf) return new NextResponse(`Le PDF de la facture ${data.numero} est introuvable dans le stockage.`, { status: 404 });
  return new NextResponse(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename*=UTF-8''${encodeURIComponent(`${data.numero}.pdf`)}`,
      "Cache-Control": "no-store",
    },
  });
}
