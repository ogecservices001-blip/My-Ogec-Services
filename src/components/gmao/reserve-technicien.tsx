import Link from "next/link";
import { Lock } from "lucide-react";
import { MESSAGE_RESERVE_TECHNICIEN } from "@/lib/gmao/realisation";

export function ReserveTechnicien({ siteId, nom }: { siteId: string; nom?: string }) {
  return (
    <div className="mx-auto max-w-lg py-10 text-center">
      <span className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-orange-100">
        <Lock className="h-7 w-7 text-orange-700" strokeWidth={2} />
      </span>
      {nom && <p className="text-lg font-bold text-slate-900">{nom}</p>}
      <p className="mt-1 text-sm font-semibold text-orange-800">{MESSAGE_RESERVE_TECHNICIEN}</p>
      <p className="mt-1 text-sm text-slate-500">L&apos;entretien de cet équipement est fait par le technicien de l&apos;équipe.</p>
      <Link
        href={`/gmao/clients/${siteId}/equipements`}
        className="mt-5 inline-flex rounded-lg bg-white px-4 py-2 text-sm font-semibold text-slate-700 shadow-sm hover:bg-slate-50"
      >
        Retour aux équipements
      </Link>
    </div>
  );
}
