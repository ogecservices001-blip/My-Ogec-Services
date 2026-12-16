"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Trash2 } from "lucide-react";
import { Tableur } from "@/components/tableur";
import { formaterDate } from "@/lib/format";
import type { PeriodeAbsence } from "@/lib/rh/absences-techniciens";
import { supprimerPeriodeAbsence } from "./actions";

type Periode = PeriodeAbsence & { motif: string; decompte: number | null };

function BoutonSupprimer({ periode }: { periode: Periode }) {
  const router = useRouter();
  const [enCours, demarrer] = useTransition();
  return (
    <button
      type="button"
      disabled={enCours}
      onClick={() => {
        const texte = periode.jours > 1 ? `du ${formaterDate(periode.debut)} au ${formaterDate(periode.fin)}` : `du ${formaterDate(periode.debut)}`;
        if (!confirm(`Supprimer l'absence de ${periode.technicien} ${texte} ? Elle sera retirée du planning.`)) return;
        demarrer(async () => {
          const r = await supprimerPeriodeAbsence(periode.technicienId, periode.creneauIds);
          if (!r.ok) alert(r.erreur);
          router.refresh();
        });
      }}
      className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2 py-1 text-xs font-semibold text-red-700 transition hover:bg-red-100 disabled:opacity-60"
    >
      {enCours ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />}
      Supprimer
    </button>
  );
}

export function ListePeriodes({ periodes }: { periodes: Periode[] }) {
  return (
    <Tableur
      colonnes={[{ titre: "Technicien" }, { titre: "Motif" }, { titre: "Du" }, { titre: "Au" }, { titre: "Jours planning", droite: true }, { titre: "Jours ouvrables décomptés", droite: true }, { titre: "Heures", droite: true }, { titre: "Observation", retourLigne: true }, { titre: "" }]}
      lignes={periodes.map((p) => [
        p.technicien,
        p.motif,
        formaterDate(p.debut),
        formaterDate(p.fin),
        p.jours,
        p.decompte ?? "—",
        p.heures.toLocaleString("fr-FR"),
        p.observations,
        <BoutonSupprimer key="suppr" periode={p} />,
      ])}
      vide="Aucune absence déclarée sur cette période."
    />
  );
}
