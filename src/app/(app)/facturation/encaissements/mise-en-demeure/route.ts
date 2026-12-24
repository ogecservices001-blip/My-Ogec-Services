import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { genererMiseEnDemeure } from "@/lib/facturation/pdf-mise-en-demeure";

export async function POST(req: Request) {
  await requireAdmin();
  const corps = (await req.json().catch(() => null)) as { facture_ids?: unknown; texte?: unknown } | null;
  const ids = Array.isArray(corps?.facture_ids) ? corps.facture_ids.filter((x): x is string => typeof x === "string") : [];
  const texte = typeof corps?.texte === "string" ? corps.texte : "";
  const r = await genererMiseEnDemeure(await createClient(), ids, texte);
  if ("erreur" in r) return new NextResponse(r.erreur, { status: 400 });
  return new NextResponse(new Uint8Array(r.pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(r.nomFichier)}`,
      "Cache-Control": "no-store",
    },
  });
}
