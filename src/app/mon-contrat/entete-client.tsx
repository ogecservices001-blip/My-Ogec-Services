import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { BoutonDeconnexion } from "./sites/bouton-deconnexion";

export function EnteteClient({ titre, sousTitre, retour = true }: { titre: string; sousTitre?: string; retour?: boolean }) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0">
        {retour && (
          <Link href="/mon-contrat/accueil" className="mb-2 inline-flex items-center gap-1 text-sm font-semibold text-slate-500 hover:text-slate-800">
            <ArrowLeft className="h-4 w-4" /> Accueil
          </Link>
        )}
        <h1 className="text-2xl font-bold text-slate-900">{titre}</h1>
        {sousTitre && <p className="text-sm text-slate-500 [overflow-wrap:anywhere]">{sousTitre}</p>}
      </div>
      <BoutonDeconnexion />
    </div>
  );
}
