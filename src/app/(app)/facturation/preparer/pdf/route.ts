import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { lireObjets } from "@/lib/facturation/facture-preparee";
import { preparerPiecesJointes } from "@/lib/facturation/pieces-jointes";

export const maxDuration = 60;

export async function GET(req: Request) {
  await requireAdmin();
  const params = new URL(req.url).searchParams;
  const objets = lireObjets(params.get("objets") ?? undefined);
  if (!objets) return new NextResponse("Facture introuvable", { status: 404 });
  const supabase = await createClient();
  const pieces = await preparerPiecesJointes(supabase, objets, params.get("releves") === "1", (params.get("cerfas") ?? "").split(",").filter(Boolean));
  if (!pieces) return new NextResponse("Facture introuvable", { status: 404 });
  return new NextResponse(new Uint8Array(pieces.pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": "attachment; filename=\"pieces-jointes.pdf\"",
      "X-Manquants": encodeURIComponent(JSON.stringify(pieces.manquants)),
      "Cache-Control": "no-store",
    },
  });
}
