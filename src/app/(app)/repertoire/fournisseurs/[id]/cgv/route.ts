import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { requireAdmin } from "@/lib/auth";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const { id } = await params;
  const supabase = await createClient();
  const { data: f } = await supabase.from("fournisseurs").select("cgv_path").eq("id", id).single();
  if (!f?.cgv_path) return NextResponse.redirect(new URL(`/repertoire/fournisseurs/${id}`, _req.url));
  const { data, error } = await supabase.storage.from("fournisseurs-cgv").download(f.cgv_path);
  if (error || !data) return new NextResponse(`CGV introuvables : ${error?.message ?? "fichier absent"}`, { status: 404 });
  const extension = f.cgv_path.split(".").pop() ?? "pdf";
  return new NextResponse(data, {
    headers: {
      "Content-Type": data.type || (extension === "pdf" ? "application/pdf" : `image/${extension}`),
      "Content-Disposition": `inline; filename="CGV.${extension}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
