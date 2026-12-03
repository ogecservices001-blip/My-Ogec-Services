import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const { id } = await params;
  const supabase = await createClient();
  const { data: c } = await supabase.from("courriers").select("fichier_path, fichier_nom").eq("id", id).single();
  if (!c) return NextResponse.json({ erreur: "Courrier introuvable." }, { status: 404 });
  const { data } = await supabase.storage.from("courriers").download(c.fichier_path);
  if (!data) return NextResponse.json({ erreur: "Fichier introuvable." }, { status: 404 });
  return new NextResponse(new Uint8Array(await data.arrayBuffer()), {
    headers: {
      "Content-Type": data.type || "application/pdf",
      "Content-Disposition": `inline; filename*=UTF-8''${encodeURIComponent(c.fichier_nom || "courrier.pdf")}`,
    },
  });
}
