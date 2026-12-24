"use client";

import { useFiltreClientSite } from "@/components/filtre-client-site";
import Link from "next/link";
import { Download } from "lucide-react";
import { Tableur, type ColonneTableur } from "@/components/tableur";
import { StatutBadge } from "@/components/bi/statut-badge";
import { CLASSEMENT_LABELS, labelPole, labelStatut } from "@/lib/bi/constants";
import { eur } from "@/lib/bi/format";
import { dansLeRegistre } from "@/lib/facturation/registre";

type BonResume = {
  id: string;
  numero: string;
  statut: string;
  pole: string;
  client_nom: string;
  site: string;
  equipement_nom: string;
  equipement_localisation: string;
  updated_at: string;
  classement: string;
  mois_facturation: string;
  montantHt: number | null;
  devis: { id: string; numero: string; mois: string; montant: number } | null;
  factureNumero: string;
  factureLe: string;
};

const COULEUR_CLASSEMENT: Record<string, string> = {
  archiver: "bg-slate-100 text-slate-600",
  facturer: "bg-teal-100 text-teal-700",
  reception_travaux: "bg-blue-100 text-blue-700",
  maintenance: "bg-violet-100 text-violet-700",
};

function labelClassement(classement: string): string {
  return CLASSEMENT_LABELS[classement] ?? "Non classé";
}

const COLONNES: ColonneTableur[] = [
  { titre: "N°", largeur: "8%" },
  { titre: "Client", largeur: "14%" },
  { titre: "Site", largeur: "14%" },
  { titre: "Équipement", largeur: "14%" },
  { titre: "Pôle", largeur: "12%" },
  { titre: "Classement", largeur: "10%" },
  { titre: "Mois facturation", largeur: "9%" },
  { titre: "Montant HT", largeur: "8%", droite: true },
  { titre: "Statut", largeur: "11%" },
];

/// Tous les bons validés, toutes catégories confondues, dans un seul
/// tableau façon classeur — le filtre par colonne (client, site, BI,
/// classement...) vient du composant Tableur lui-même, pas d'onglets
/// ni de sélecteur séparé.
export function BonsValidesTableau({ bons: tous }: { bons: BonResume[] }) {
  const { filtrees: bons, bloc } = useFiltreClientSite(tous, (b) => ({ client: b.client_nom, site: b.site }), "bons-valides");
  return (
    <div>
      <div className="mb-4 flex items-center justify-between gap-2">
        <div>
          <h1 className="mb-1 text-2xl font-bold tracking-tight text-slate-900">Bons validés</h1>
          <p className="text-sm text-slate-500">Petits travaux, maintenance, dépannage</p>
        </div>
        {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- téléchargement de fichier, pas une page interne */}
        <a
          href="/bi/valides/export"
          className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-white px-3 py-2.5 text-sm font-semibold text-slate-600 shadow-sm transition hover:bg-slate-50"
          title="Exporter en Excel (toutes les données)"
        >
          <Download className="h-4 w-4" strokeWidth={2.25} />
        </a>
      </div>
      {bloc}
      <Tableur
        colonnes={COLONNES}
        lignes={bons.map((b) => [
          <Link key="numero" href={`/bi/${b.id}`} className="font-bold text-slate-900 hover:underline">
            {b.numero || "BI (brouillon)"}
          </Link>,
          b.client_nom,
          b.site,
          [b.equipement_nom, b.equipement_localisation].filter(Boolean).join(" — "),
          `Pôle ${b.pole} · ${labelPole(b.pole)}`,
          <span
            key="classement"
            className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${COULEUR_CLASSEMENT[b.classement] ?? "bg-amber-100 text-amber-700"}`}
          >
            {labelClassement(b.classement)}
          </span>,
          b.mois_facturation ||
            (b.devis?.mois ? (
              <Link key="mois" href={`/devis/${b.devis.id}/statut`} title={`Mois de facturation du devis ${b.devis.numero}`} className="text-slate-400 hover:underline">
                {b.devis.mois} <span className="text-[10px]">(devis)</span>
              </Link>
            ) : (
              ""
            )),
          b.montantHt !== null ? (
            eur(b.montantHt)
          ) : b.devis ? (
            <Link key="montant" href={`/devis/${b.devis.id}/statut`} title={`Montant du devis ${b.devis.numero}`} className="whitespace-nowrap text-slate-400 hover:underline">
              {eur(b.devis.montant)} <span className="text-[10px]">(devis)</span>
            </Link>
          ) : (
            "—"
          ),
          <span key="statut" className="inline-flex flex-wrap items-center gap-1">
            <StatutBadge statut={b.statut} />
            {b.factureNumero && (
              <a
                href={dansLeRegistre(b.factureLe) ? `/facturation/encaissements/pdf?numero=${encodeURIComponent(b.factureNumero)}` : "/facturation/factures"}
                target="_blank"
                rel="noopener noreferrer"
                title={`Facture ${b.factureNumero}`}
                className="rounded-full bg-green-100 px-2 py-0.5 text-[11px] font-bold text-green-800 hover:bg-green-200"
              >
                Facturé
              </a>
            )}
          </span>,
        ])}
        valeurs={bons.map((b) => [
          b.numero || "BI (brouillon)",
          b.client_nom,
          b.site,
          undefined,
          `Pôle ${b.pole} · ${labelPole(b.pole)}`,
          labelClassement(b.classement),
          b.mois_facturation || b.devis?.mois || "",
          undefined,
          b.factureNumero ? `${labelStatut(b.statut)} · Facturé` : labelStatut(b.statut),
        ])}
        vide="Aucun bon validé"
      />
    </div>
  );
}
