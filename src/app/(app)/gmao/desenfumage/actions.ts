"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { enregistrerControleDesenfumageSite } from "@/lib/gmao/desenfumage";
import type { ActionResult } from "@/lib/action-result";

export async function enregistrerDateDesenfumage(siteId: string, dateIso: string): Promise<ActionResult> {
  await requireAdmin();
  if (dateIso && !/^\d{4}-\d{2}-\d{2}$/.test(dateIso)) return { ok: false, erreur: "Date invalide." };
  if (dateIso && dateIso > new Intl.DateTimeFormat("en-CA", { timeZone: "Indian/Reunion" }).format(new Date())) {
    return { ok: false, erreur: "La date du dernier contrôle ne peut pas être dans le futur." };
  }
  const supabase = await createClient();
  const erreur = await enregistrerControleDesenfumageSite(supabase, siteId, dateIso || null);
  if (erreur) return { ok: false, erreur };
  revalidatePath("/gmao/desenfumage");
  revalidatePath("/");
  return { ok: true };
}
