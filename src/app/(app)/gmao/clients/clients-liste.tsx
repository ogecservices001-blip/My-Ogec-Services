"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChoixClientSite } from "@/components/choix-client-site";
import { Download, Upload, ScanLine } from "lucide-react";
import { Tableur, type ColonneTableur } from "@/components/tableur";
import { BoutonSupprimer } from "@/components/bouton-supprimer";
import type { ActionResult } from "@/lib/action-result";
import type { HeuresAnnee } from "@/lib/gmao/calcul-heures-visite";

export type LigneSiteGmao = {
  id: string;
  nom: string;
  site: string;
  n_affaire: string;
  adresse: string;
  complement_adresse: string;
  code_postal: string;
  commune: string;
  /// Absent pour les techniciens : les heures ne leur sont pas montrées.
  heures: HeuresAnnee | null;
};

const COLONNES: ColonneTableur[] = [
  { titre: "Payeur" },
  { titre: "Lots", retourLigne: true },
  { titre: "CP", largeur: "80px" },
  { titre: "Commune" },
  { titre: "Adresse", retourLigne: true },
  { titre: "Complément", retourLigne: true },
];

const COLONNES_HEURES: ColonneTableur[] = [
  { titre: "Heures Tech", largeur: "100px", droite: true },
  { titre: "Heures Assist.", largeur: "110px", droite: true },
];

export function GmaoClientsListe({
  lignes,
  horsContrat,
  isAdmin,
  tousLesSiteIds,
  supprimerAction,
}: {
  lignes: LigneSiteGmao[];
  horsContrat: boolean;
  isAdmin: boolean;
  tousLesSiteIds: string[];
  supprimerAction: () => Promise<ActionResult>;
}) {
  const router = useRouter();
  const [clientChoisi, setClientChoisi] = useState("");
  const sitesChoix = useMemo(() => lignes.map((l) => ({ id: l.id, nom: l.nom, site: l.site, n_affaire: l.n_affaire })), [lignes]);

  // Recherche : le choix Client | Site en tête de page la remplace.
  const filtres = lignes;

  const numerosChoisis = useMemo(
    () =>
      clientChoisi
        ? [...new Set(lignes.filter((l) => l.nom === clientChoisi).map((l) => (l.n_affaire ?? "").split("-")[0].trim()).filter(Boolean))].sort()
        : [],
    [lignes, clientChoisi],
  );

  const nbClients = useMemo(() => new Set(filtres.map((l) => l.nom)).size, [filtres]);

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="mb-1 text-2xl font-bold tracking-tight text-slate-900">
            {horsContrat ? "GMAO — Clients hors contrat" : "GMAO — Clients sous contrat"}
          </h1>
          <p className="text-sm text-slate-500">
            {nbClients} client(s) — {filtres.length} site(s)
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          {isAdmin && tousLesSiteIds.length > 0 && (
            <BoutonSupprimer
              action={supprimerAction}
              confirmation={`Supprime tous les équipements des sites ${
                horsContrat ? "hors contrat" : "sous contrat"
              } (${lignes.length} site(s)) — action irréversible.`}
              redirectTo={`/gmao/clients?horsContrat=${horsContrat ? 1 : 0}`}
              label="Supprimer tout le parc de cette liste"
            />
          )}
          <div className="flex gap-1.5 rounded-xl bg-slate-100 p-1">
            <Link
              href="/gmao/clients?horsContrat=0"
              className={`rounded-lg px-3 py-1.5 text-sm font-semibold transition ${
                !horsContrat ? "bg-brand-green text-white shadow-sm" : "text-slate-500 hover:text-slate-900"
              }`}
            >
              Sous contrat
            </Link>
            <Link
              href="/gmao/clients?horsContrat=1"
              className={`rounded-lg px-3 py-1.5 text-sm font-semibold transition ${
                horsContrat ? "bg-brand-green text-white shadow-sm" : "text-slate-500 hover:text-slate-900"
              }`}
            >
              Hors contrat
            </Link>
          </div>
          <Link
            href="/gmao/scanner"
            className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-semibold transition text-white shadow-sm bg-indigo-600 hover:bg-indigo-700"
            title="Scanner un QR code"
          >
            <ScanLine className="h-4 w-4" strokeWidth={2.25} />
          </Link>
          {isAdmin && (
            <>
              <a
                href={`/gmao/export?horsContrat=${horsContrat ? 1 : 0}${numerosChoisis.length ? `&numeros=${numerosChoisis.join(",")}&client=${encodeURIComponent(clientChoisi)}` : ""}`}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-semibold shadow-sm transition ${
                  numerosChoisis.length ? "bg-brand-green text-white hover:bg-brand-green-dark" : "bg-white text-slate-600 hover:bg-slate-50"
                }`}
                title={numerosChoisis.length ? `Exporter les équipements du N° client ${numerosChoisis.join(", ")}` : "Exporter les équipements de tous les clients"}
              >
                <Download className="h-4 w-4" strokeWidth={2.25} />
                {numerosChoisis.length > 0 && <span>N° {numerosChoisis.join(", ")}</span>}
              </a>
              <Link
                href={numerosChoisis.length ? `/gmao/importer?numeros=${numerosChoisis.join(",")}` : "/gmao/importer"}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-semibold shadow-sm transition ${
                  numerosChoisis.length ? "bg-brand-green text-white hover:bg-brand-green-dark" : "bg-white text-slate-600 hover:bg-slate-50"
                }`}
                title={numerosChoisis.length ? `Importer des équipements pour le N° client ${numerosChoisis.join(", ")}` : "Importer des équipements (tous clients)"}
              >
                <Upload className="h-4 w-4" strokeWidth={2.25} />
                {numerosChoisis.length > 0 && <span>N° {numerosChoisis.join(", ")}</span>}
              </Link>
            </>
          )}
        </div>
      </div>

      <div className="mb-4 rounded-2xl bg-white p-4 shadow-sm">
        <p className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-500">Aller au parc d&apos;un site</p>
        <ChoixClientSite
          sites={sitesChoix}
          clientNom={clientChoisi}
          siteId=""
          idClient="gmao-client"
          idSite="gmao-site"
          obligatoire={false}
          onChange={(choix) => {
            setClientChoisi(choix.clientNom);
            if (choix.siteId) router.push(`/gmao/clients/${choix.siteId}/equipements`);
          }}
        />
      </div>

      <Tableur
        colonnes={isAdmin ? [...COLONNES, ...COLONNES_HEURES] : COLONNES}
        lignes={filtres.map((l) => [
          <Link
            key="payeur"
            href={`/gmao/clients/groupe/${encodeURIComponent(l.nom)}?horsContrat=${horsContrat ? 1 : 0}`}
            className="font-bold text-slate-900 hover:underline"
          >
            {l.nom}
          </Link>,
          <Link key="site" href={`/gmao/clients/${l.id}/equipements`} className="text-brand-green-dark hover:underline">
            {l.site || "Site sans nom"}
          </Link>,
          l.code_postal,
          l.commune,
          l.adresse,
          l.complement_adresse,
          ...(isAdmin ? [l.heures?.prevues.heuresTech || "", l.heures?.prevues.heuresAssistant || ""] : []),
        ])}
        valeurs={filtres.map((l) => [l.nom, l.site, l.code_postal, l.commune, l.adresse, l.complement_adresse])}
        vide="Aucun site trouvé"
      />
    </div>
  );
}
