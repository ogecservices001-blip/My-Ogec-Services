import Link from "next/link";
import { Home } from "lucide-react";
import { BoutonDeconnexion } from "./sites/bouton-deconnexion";

export function LienAccueil() {
  return (
    <Link
      href="/mon-contrat/accueil"
      className="inline-flex items-center gap-2 rounded-xl bg-[#4f9a41] px-4 py-2 text-sm font-bold text-white shadow-sm hover:bg-[#3d7a32]"
    >
      <Home className="h-4 w-4" /> Retour à l&apos;accueil
    </Link>
  );
}

export function EnteteClient({ titre, sousTitre, retour = true }: { titre: string; sousTitre?: string; retour?: boolean }) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0">
        {retour && (
          <div className="mb-3">
            <LienAccueil />
          </div>
        )}
        <h1 className="text-2xl font-bold text-slate-900">{titre}</h1>
        {sousTitre && <p className="text-sm text-slate-500 [overflow-wrap:anywhere]">{sousTitre}</p>}
      </div>
      <BoutonDeconnexion />
    </div>
  );
}
