"use client";

import Link from "next/link";
import { Tableur } from "@/components/tableur";
import { BadgeEtat, BoutonReporter, dateFr, etatTache, trierTaches, type TacheAccueil } from "../../tuile-taches";
import { formaterDateHeure } from "@/lib/format";

const COLONNES = [
  { titre: "Date", largeur: "9%" },
  { titre: "Type", largeur: "13%" },
  { titre: "Client / fournisseur", largeur: "18%", retourLigne: true },
  { titre: "Description", largeur: "20%", retourLigne: true },
  { titre: "Collaborateurs", largeur: "12%", retourLigne: true },
  { titre: "État", largeur: "12%" },
  { titre: "Reporter", largeur: "8%", centre: true },
  { titre: "Commentaire", largeur: "13%", retourLigne: true },
];

const LIBELLE_ETAT = { fait: "Fait", retard: "En retard", a_faire: "À faire" };

export function ListeTaches({ taches: brutes, jour }: { taches: TacheAccueil[]; jour: string }) {
  const taches = trierTaches(brutes, jour);
  return (
    <Tableur
      colonnes={COLONNES}
      lignes={taches.map((t) => [
        <Link key="date" href={t.lien} className="font-bold text-slate-900 hover:underline">
          {dateFr(t.date)}
        </Link>,
        <Link key="type" href={t.lien} className="hover:underline">
          {t.type}
        </Link>,
        t.cible,
        t.description,
        t.techniciens.map((x) => x.name).join(", "),
        <div key="etat" className="flex flex-wrap items-center gap-1.5">
          <BadgeEtat tache={t} jour={jour} />
          {t.faiteLe && (
            <span className="text-xs text-slate-500">
              {formaterDateHeure(t.faiteLe)}
              {t.faitePar ? ` par ${t.faitePar}` : ""}
            </span>
          )}
        </div>,
        t.faiteLe ? "" : (
          <div key="reporter" className="flex justify-center">
            <BoutonReporter tache={t} jour={jour} />
          </div>
        ),
        t.commentaire,
      ])}
      valeurs={taches.map((t) => [dateFr(t.date), t.type, undefined, undefined, undefined, LIBELLE_ETAT[etatTache(t, jour)], null])}
      vide="Aucune tâche dans le planning."
    />
  );
}
