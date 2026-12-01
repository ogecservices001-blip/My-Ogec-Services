"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CalendarPlus } from "lucide-react";
import { Tableur } from "@/components/tableur";
import { useChampManquant } from "@/components/champ-manquant";
import { LIBELLE_ETAT_DESENFUMAGE, isoVersFr, type EtatDesenfumage, type SuiviDesenfumage } from "@/lib/gmao/desenfumage";
import { enregistrerDateDesenfumage } from "./actions";

const STYLE: Record<EtatDesenfumage, string> = {
  retard: "bg-red-100 text-red-700",
  bientot: "bg-amber-100 text-amber-800",
  a_jour: "bg-emerald-50 text-emerald-700",
  a_completer: "bg-slate-100 text-slate-600",
};

function SaisieDate({ ligne }: { ligne: SuiviDesenfumage }) {
  const router = useRouter();
  const [valeur, setValeur] = useState(ligne.dernier ?? "");
  const [pending, startTransition] = useTransition();
  const { signaler, fenetre } = useChampManquant();
  const id = `desenfumage-${ligne.siteId}`;

  function enregistrer(v: string) {
    setValeur(v);
    if (v === (ligne.dernier ?? "")) return;
    startTransition(async () => {
      const r = await enregistrerDateDesenfumage(ligne.siteId, v);
      if (!r.ok) {
        setValeur(ligne.dernier ?? "");
        signaler(r.erreur, id);
        return;
      }
      router.refresh();
    });
  }

  return (
    <>
      {fenetre}
      <input
        id={id}
        type="date"
        value={valeur}
        disabled={pending}
        onChange={(e) => enregistrer(e.target.value)}
        className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-sm outline-none focus:border-brand-green disabled:opacity-50"
      />
    </>
  );
}

export function TableauDesenfumage({ suivi }: { suivi: SuiviDesenfumage[] }) {
  const n = (e: EtatDesenfumage) => suivi.filter((s) => s.etat === e).length;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Contrôles désenfumage</h1>
          <p className="text-sm text-slate-500">
            {suivi.length} sites équipés · contrôle annuel de tout le site ·{" "}
            <span className="font-semibold text-red-600">{n("retard")} en retard</span> ·{" "}
            <span className="font-semibold text-amber-700">{n("bientot")} dans le mois</span> · {n("a_completer")} date à saisir
          </p>
          <p className="mt-1 text-xs text-slate-400">
            Saisis la date du dernier contrôle : le prochain est calculé (+1 an) et recopié sur les équipements de désenfumage du site. La
            date se met aussi à jour toute seule quand un BI d&apos;entretien avec « Contrôle désenfumage fait » est validé.
          </p>
        </div>
        <Link
          href="/planning"
          className="inline-flex items-center gap-1.5 rounded-xl bg-brand-green px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-brand-green-dark"
        >
          <CalendarPlus className="h-4 w-4" /> Planifier
        </Link>
      </div>
      <Tableur
        colonnes={[
          { titre: "État", largeur: "150px" },
          { titre: "Client" },
          { titre: "Site" },
          { titre: "N° affaire", largeur: "100px" },
          { titre: "Équipements", largeur: "110px", droite: true },
          { titre: "Dernier contrôle", largeur: "170px" },
          { titre: "Prochain contrôle", largeur: "140px" },
        ]}
        lignes={suivi.map((s) => [
          <span key="e" className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${STYLE[s.etat]}`}>
            {LIBELLE_ETAT_DESENFUMAGE[s.etat]}
          </span>,
          s.client,
          <Link key="s" href={`/gmao/clients/${s.siteId}`} className="font-semibold text-brand-green-dark hover:underline">
            {s.site || "—"}
          </Link>,
          s.nAffaire,
          s.nbEquipements,
          <SaisieDate key={`d-${s.siteId}-${s.dernier ?? ""}`} ligne={s} />,
          s.prochain ? isoVersFr(s.prochain) : "—",
        ])}
        valeurs={suivi.map((s) => [LIBELLE_ETAT_DESENFUMAGE[s.etat], null, s.site, null, null, s.dernier ? isoVersFr(s.dernier) : "", null])}
        vide="Aucun site n'a d'équipement de désenfumage."
      />
    </div>
  );
}
