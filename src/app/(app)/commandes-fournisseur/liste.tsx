"use client";

import { useFiltreClientSite } from "@/components/filtre-client-site";
import { ListeRecherche } from "@/components/liste-recherche";
import { useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import { Search } from "lucide-react";
import { Tableur, type ColonneTableur } from "@/components/tableur";
import { calculerTotaux, eur, type LigneCommande } from "@/lib/commandes-fournisseur/format";
import { formaterDate } from "@/lib/format";

export type CommandeResume = {
  id: string;
  consommables: boolean;
  numero: string;
  fournisseurNom: string;
  devisNumero: string;
  clientNom: string;
  client: string;
  siteNom: string;
  dateCommande: string;
  lignes: unknown;
  tauxTva: number;
  livre: boolean;
  dateLivraison: string;
  stockFournisseur: boolean;
  brouillon: boolean;
  envoyeeLe: string;
};

const COLONNES: ColonneTableur[] = [
  { titre: "N°", largeur: "20%" },
  { titre: "Fournisseur", largeur: "15%" },
  { titre: "Affaire", largeur: "25%" },
  { titre: "Date", largeur: "8%" },
  { titre: "Livraison", largeur: "9%" },
  { titre: "Montant TTC", largeur: "9%", centre: true },
  { titre: "Envoyée", largeur: "9%" },
  { titre: "Livré", largeur: "5%" },
];

type FiltreType = "" | "affaire" | "consommables";

function numeroAffiche(c: CommandeResume): string {
  return c.brouillon ? "Commande en cours" : c.numero;
}

function celluleLivraison(c: CommandeResume, aujourdhui: string) {
  const date = /^\d{4}-\d{2}-\d{2}/.test(c.dateLivraison) ? c.dateLivraison.slice(0, 10) : "";
  if (c.brouillon) return <span className="text-slate-400">—</span>;
  if (c.livre) return <span className="text-slate-600">Livré</span>;
  if (!date && c.stockFournisseur) return <span className="font-semibold text-sky-700">Stock fournisseur</span>;
  if (!date) return <span className="font-semibold text-orange-600">À préciser</span>;
  if (date < aujourdhui) return <span className="font-semibold text-red-600">{formaterDate(date)}</span>;
  return <span className="font-semibold text-orange-600">{formaterDate(date)}</span>;
}

export function CommandesFournisseurListe({ commandes, aujourdhui }: { commandes: CommandeResume[]; aujourdhui: string }) {
  const [recherche, setRecherche] = useState("");
  const [type, setType] = useState<FiltreType>("");
  const [fournisseur, setFournisseur] = useState("");
  const optionsFournisseurs = useMemo(
    () =>
      [...new Set(commandes.map((c) => c.fournisseurNom).filter(Boolean))]
        .sort((a, b) => a.localeCompare(b, "fr"))
        .map((nom) => ({ valeur: nom, label: nom })),
    [commandes],
  );
  const { filtrees: duClient, bloc } = useFiltreClientSite(
    commandes,
    (c) => ({ client: c.client, site: c.siteNom }),
    "commandes",
    <>
      <label htmlFor="commandes-fournisseur" className="mb-1 block text-xs font-medium text-slate-600">
        Fournisseur
      </label>
      <ListeRecherche
        id="commandes-fournisseur"
        options={optionsFournisseurs}
        valeur={fournisseur}
        onChange={setFournisseur}
        placeholder="Tape pour chercher un fournisseur"
        vide="Aucun fournisseur trouvé"
      />
    </>,
  );

  const filtres = useMemo(
    () =>
      duClient.filter((c) => {
        if (type === "affaire" && c.consommables) return false;
        if (type === "consommables" && !c.consommables) return false;
        if (fournisseur && c.fournisseurNom !== fournisseur) return false;
        const cible = recherche.toLowerCase();
        return (
          numeroAffiche(c).toLowerCase().includes(cible) ||
          c.fournisseurNom.toLowerCase().includes(cible)
        );
      }),
    [duClient, recherche, type, fournisseur],
  );
  const ttcDe = (c: CommandeResume) => (c.brouillon ? 0 : calculerTotaux((c.lignes as LigneCommande[]) ?? [], c.tauxTva).ttc);
  const totalTtc = filtres.reduce((s, c) => s + ttcDe(c), 0);
  const totalGeneral = commandes.reduce((s, c) => s + ttcDe(c), 0);

  function piedSelon(affichees: number[]) {
    const sousTotal = affichees.reduce((s, i) => s + ttcDe(filtres[i]), 0);
    const filtre = affichees.length !== commandes.length;
    const pied: ReactNode[] = Array(COLONNES.length).fill("");
    pied[0] = filtre ? (
      <span key="libelle" className="block leading-tight">
        Sous-total ({affichees.length} commande(s))
        <span className="block text-xs font-medium text-slate-500">Total général ({commandes.length} commande(s))</span>
      </span>
    ) : (
      `Total (${commandes.length} commande(s))`
    );
    pied[5] = filtre ? (
      <span key="montant" className="block leading-tight">
        {eur(sousTotal)}
        <span className="block text-xs font-medium text-slate-500">{eur(totalGeneral)}</span>
      </span>
    ) : (
      eur(totalGeneral)
    );
    return pied;
  }

  return (
    <div>
      <h1 className="mb-1 text-2xl font-bold tracking-tight text-slate-900">Commandes fournisseur</h1>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-slate-500">
          {filtres.length} commande(s) — <span className="font-semibold text-slate-700">{eur(totalTtc)} TTC</span>
        </p>
        <div className="flex gap-1 rounded-lg bg-slate-100 p-1">
          {(
            [
              ["", "Toutes"],
              ["affaire", "Affaires"],
              ["consommables", "Consommables"],
            ] as [FiltreType, string][]
          ).map(([v, l]) => (
            <button
              key={v || "toutes"}
              type="button"
              onClick={() => setType(v)}
              className={`rounded-md px-3 py-1 text-sm font-semibold transition ${
                type === v ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-700"
              }`}
            >
              {l}
            </button>
          ))}
        </div>
      </div>

      {bloc}
      <div className="relative mb-4">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
        <input
          placeholder="Rechercher un n° de commande ou un fournisseur..."
          value={recherche}
          onChange={(e) => setRecherche(e.target.value)}
          className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-10 pr-4 text-sm text-slate-900 shadow-sm outline-none placeholder:text-slate-400 focus:border-brand-green focus:ring-2 focus:ring-brand-green/20"
        />
      </div>

      <Tableur
        colonnes={COLONNES}
        lignes={filtres.map((c) => {
          const totaux = calculerTotaux((c.lignes as LigneCommande[]) ?? [], c.tauxTva);
          return [
            <Link
              key="numero"
              href={`/commandes-fournisseur/${c.id}`}
              className={`font-bold hover:underline ${c.brouillon ? "text-orange-600" : "text-slate-900"}`}
            >
              {numeroAffiche(c)}
            </Link>,
            c.fournisseurNom,
            c.consommables ? "Consommables" : [c.devisNumero, c.clientNom].filter(Boolean).join(" — "),
            c.dateCommande,
            <span key="livraison">{celluleLivraison(c, aujourdhui)}</span>,
            eur(totaux.ttc),
            c.brouillon ? (
              <span key="envoi" className="text-slate-400">—</span>
            ) : c.envoyeeLe ? c.envoyeeLe : (
              <span key="envoi" className="font-semibold text-red-600">
                À envoyer
              </span>
            ),
            c.brouillon ? (
              <span key="livre" className="text-slate-400">—</span>
            ) : c.livre ? (
              <span key="livre" className="font-semibold text-blue-900">
                Oui
              </span>
            ) : (
              <span key="livre" className="font-semibold text-red-600">
                Non
              </span>
            ),
          ];
        })}
        valeurs={filtres.map((c) => {
          const date = /^\d{4}-\d{2}-\d{2}/.test(c.dateLivraison) ? formaterDate(c.dateLivraison.slice(0, 10)) : "";
          return [
            numeroAffiche(c),
            null,
            null,
            null,
            c.brouillon ? "—" : c.livre ? "Livré" : date || (c.stockFournisseur ? "Stock fournisseur" : "À préciser"),
            null,
            c.brouillon ? "—" : c.envoyeeLe || "À envoyer",
            c.livre ? "Oui" : "Non",
          ];
        })}
        piedSelon={piedSelon}
        vide="Aucune commande fournisseur pour l'instant"
      />
    </div>
  );
}
