"use client";

import { useTransition } from "react";
import { LogOut } from "lucide-react";
import { seDeconnecter } from "../actions";

export function BoutonDeconnexion() {
  const [enCours, start] = useTransition();
  return (
    <button
      disabled={enCours}
      onClick={() => start(() => seDeconnecter())}
      className="inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-sm font-semibold disabled:opacity-60 text-white shadow-sm bg-red-600 hover:bg-red-700"
    >
      <LogOut className="h-4 w-4" />
      Se déconnecter
    </button>
  );
}
