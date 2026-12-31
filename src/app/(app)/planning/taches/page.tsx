import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { chargerTaches } from "@/lib/planning/taches-liste";
import { ListeTaches } from "./liste-taches";

export default async function TachesPage() {
  await requireAdmin();
  const supabase = await createClient();
  const taches = await chargerTaches(supabase);
  const jour = new Intl.DateTimeFormat("en-CA", { timeZone: "Indian/Reunion" }).format(new Date());
  return (
    <div>
      <Link href="/" className="mb-4 inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-3 py-1.5 text-sm font-semibold text-white shadow-sm hover:bg-sky-700">
        <ArrowLeft className="h-4 w-4" strokeWidth={2.5} />
        Retour
      </Link>
      <div className="mb-4">
        <h1 className="mb-1 text-2xl font-bold tracking-tight text-slate-900">Tâches</h1>
        <p className="text-sm text-slate-500">Relevés, matériel à récupérer ou livrer, tâches diverses du planning</p>
      </div>
      <ListeTaches taches={taches} jour={jour} />
    </div>
  );
}
