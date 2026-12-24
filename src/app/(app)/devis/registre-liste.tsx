import Link from "next/link";
import { dansLeRegistre } from "@/lib/facturation/registre";
import { Tableur } from "@/components/tableur";
import { calculerStatutDevis, LABEL_STATUT_DEVIS, TEINTE_STATUT_DEVIS } from "./statut";
import { PastilleCommandeFournisseur, PastillePlanification } from "@/components/devis/pastilles-execution";
import {
  LABEL_COMMANDE_FOURNISSEUR,
  LABEL_PLANIFICATION,
  type EtatCommandeFournisseur,
  type EtatPlanification,
} from "@/lib/devis/suivi-execution";

export type DevisRegistreLigne = {
  id: string;
  numero: string;
  clientNom: string;
  clientSite: string;
  redacteur: string;
  libelle: string;
  nature: string;
  montant: number | null;
  dateDevis: string;
  commande: boolean;
  realise: boolean;
  facturable: boolean;
  facture: boolean;
  factureNumero?: string;
  factureLe?: string;
  annule: boolean;
  perdu: boolean;
  envoye: boolean;
  planification: EtatPlanification | null;
  dateCreneau: string;
  commandeFournisseur: EtatCommandeFournisseur | null;
  miseADisposition: string;
  motifPerte: string;
};

export function eur(v: number): string {
  return `${v.toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`;
}

/// "D-26-279-BG-405-01-30" → "D-26-279" — seules les 3 premières
/// parties (type-année-chrono) comptent pour reconnaître un devis au
/// coup d'œil, le reste (rédacteur, affaire, pôle) alourdit la colonne
/// sans apporter d'info utile dans ce tableau.
export function numeroCourt(numero: string): string {
  const parties = numero.split("-");
  const indice = parties[7];
  return parties.slice(0, 3).join("-") + (indice ? ` ind. ${indice}` : "");
}

/// Un brouillon (sans numéro) s'ouvre dans le formulaire de reprise, qui seul
/// permet de le finaliser.
function lienDevis(d: DevisRegistreLigne): string {
  return d.numero ? `/devis/${d.id}/statut` : `/devis/nouveau?brouillonId=${d.id}`;
}

function lienStatut(d: DevisRegistreLigne): string {
  if (!d.factureNumero) return lienDevis(d);
  return dansLeRegistre(d.factureLe ?? "") ? `/facturation/encaissements/pdf?numero=${encodeURIComponent(d.factureNumero)}` : "/facturation/factures";
}

const TEINTE_STATUT = (d: DevisRegistreLigne) => TEINTE_STATUT_DEVIS[calculerStatutDevis(d)];
const LABEL_STATUT = (d: DevisRegistreLigne) => LABEL_STATUT_DEVIS[calculerStatutDevis(d)];

/// Présentation "intelligente" du Chrono Devis (/devis) : une ligne par
/// devis, colonnes Référence/Client/Site/Rédacteur/Date/Libellé/Montant
/// + Statut — via le composant Tableur partagé (tableau bureau, cartes
/// mobile, cohérent avec le reste de l'appli).
export function TableauRegistreDevis({ lignes, isAdmin }: { lignes: DevisRegistreLigne[]; isAdmin: boolean }) {
  return (
    <Tableur
      colonnes={[
        { titre: "Réf. devis", largeur: "8%" },
        { titre: "Client", largeur: "13%" },
        { titre: "Site", largeur: "12%" },
        { titre: "Réd.", largeur: "4%" },
        { titre: "Date devis", largeur: "7%" },
        { titre: "Pôle", largeur: "4%" },
        { titre: "Libellé", largeur: isAdmin ? "21%" : "29%", retourLigne: true },
        ...(isAdmin ? [{ titre: "Montant", largeur: "8%", droite: true }] : []),
        { titre: "Statut", largeur: "7%" },
        { titre: "Planification", largeur: "8%" },
        { titre: "Cde fournisseur", largeur: "8%" },
      ]}
      lignes={lignes.map((d) => [
        d.numero ? (
          <Link key="numero" href={lienDevis(d)} className="font-semibold text-slate-900 hover:underline">
            {numeroCourt(d.numero)}
          </Link>
        ) : (
          <Link key="numero" href={lienDevis(d)} className="font-semibold text-amber-700 hover:underline">
            Reprendre
          </Link>
        ),
        d.clientNom,
        d.clientSite,
        d.redacteur,
        d.dateDevis,
        d.nature,
        d.libelle,
        ...(isAdmin ? [d.montant !== null ? eur(d.montant) : ""] : []),
        isAdmin ? (
          <Link
            key="statut"
            href={lienStatut(d)}
            prefetch={d.factureNumero ? false : undefined}
            target={d.factureNumero && dansLeRegistre(d.factureLe ?? "") ? "_blank" : undefined}
            title={d.factureNumero ? `Facture ${d.factureNumero}` : undefined}
            className={`rounded-full px-2 py-0.5 text-[11px] font-bold transition hover:opacity-75 ${TEINTE_STATUT(d)}`}
          >
            {LABEL_STATUT(d)}
          </Link>
        ) : (
          <span key="statut" className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${TEINTE_STATUT(d)}`}>
            {LABEL_STATUT(d)}
          </span>
        ),
        <PastillePlanification key="planification" etat={d.planification} dateCreneau={d.dateCreneau} />,
        <PastilleCommandeFournisseur key="commande-fournisseur" etat={d.commandeFournisseur} miseADisposition={d.miseADisposition} />,
      ])}
      piedSelon={
        isAdmin
          ? (affichees) => {
              const total = affichees.reduce((s, i) => s + (lignes[i].annule ? 0 : (lignes[i].montant ?? 0)), 0);
              return [`Total (${affichees.length} devis)`, "", "", "", "", "", "", eur(total), "", "", ""];
            }
          : undefined
      }
      valeurs={lignes.map((d) => {
        // Statut affiché en pastille : son libellé sert de valeur de filtre.
        const v: (string | undefined)[] = [d.numero || "(sans référence)", d.clientNom, d.clientSite];
        v[isAdmin ? 8 : 7] = LABEL_STATUT(d);
        v[isAdmin ? 9 : 8] = d.planification ? LABEL_PLANIFICATION[d.planification] : "";
        v[isAdmin ? 10 : 9] = d.commandeFournisseur ? LABEL_COMMANDE_FOURNISSEUR[d.commandeFournisseur] : "";
        return v;
      })}
      vide="Aucun devis pour l'instant"
    />
  );
}

