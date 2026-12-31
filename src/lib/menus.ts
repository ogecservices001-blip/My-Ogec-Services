import {
  Building2,
  Zap,
  ClipboardList,
  Wrench,
  FileCheck,
  FileSignature,
  Flag,
  Mail,
  Receipt,
  ShoppingCart,
  Users,
  type LucideIcon,
} from "lucide-react";

export type SousMenu = { nom: string; href?: string };
export type Module = {
  nom: string;
  actif: boolean;
  sousMenus: SousMenu[];
  icone: LucideIcon;
  couleur: string;
  /// Si renseigné, cliquer sur le titre du module (pas un sous-menu)
  /// navigue directement ici plutôt que de se contenter d'ouvrir/fermer
  /// le volet — uniquement quand une vraie page d'accueil existe pour
  /// le module (sinon 404), donc opt-in module par module.
  href?: string;
};

/// Menu technicien volontairement minimal : créer un BI se fait depuis
/// les boutons contextuels (carte devis dans Prestation sur commande,
/// carte ticket dans Suivi Dépannages) ou, pour un appel SAV non
/// encore enregistré en ticket, via "Dépannage" ici. Le bureau (admin)
/// ne crée jamais de BI lui-même : "Dépannage" ne lui est pas montré,
/// seuls les bons à vérifier et validés le sont. Le BI d'entretien sous
/// contrat se fait uniquement depuis le créneau de Mon planning, pour
/// que l'Audit Heures ne compte jamais deux fois la même visite.
///
/// Même source utilisée par la sidebar et par le menu guidé du
/// Signalement retour terrain (Niveaux 2/3) — pour que le choix
/// "menu > sous-menu" y reflète toujours exactement les écrans
/// réellement visibles par la personne qui signale. icone/couleur ne
/// servent qu'au Signalement (la sidebar reste du texte).
export function construireModules(isAdmin: boolean): Module[] {
  return [
    {
      nom: "Répertoire",
      actif: true,
      icone: Building2,
      couleur: "bg-green-100 text-brand-green-dark",
      sousMenus: [
        { nom: "Clients", href: "/repertoire/clients" },
        { nom: "Fournisseurs", href: "/repertoire/fournisseurs" },
        { nom: "Collaborateurs", href: "/repertoire/collaborateurs" },
        ...(isAdmin
          ? [
              { nom: "Échéances contrats", href: "/repertoire/echeances-contrats" },
              { nom: "Contrats dénoncés", href: "/repertoire/contrats-denonces" },
              { nom: "Accès Mon contrat OGEC", href: "/repertoire/acces-clients" },
            ]
          : []),
      ],
    },
    ...(isAdmin
      ? [
          {
            nom: "Correspondance",
            actif: true,
            icone: Mail,
            couleur: "bg-sky-100 text-sky-700",
            sousMenus: [
              { nom: "Envoyés", href: "/correspondance/envoyes" },
              { nom: "Reçus", href: "/correspondance/recus" },
            ],
          },
        ]
      : []),
    {
      nom: "Suivi Dépannages",
      actif: true,
      icone: Zap,
      couleur: "bg-red-100 text-red-600",
      sousMenus: isAdmin
        ? [
            { nom: "Nouveau dépannage", href: "/depannages/nouveau" },
            { nom: "Dépannages en cours", href: "/depannages" },
            { nom: "Dépannages traités", href: "/depannages/traitees" },
            { nom: "Statistiques", href: "/depannages/statistiques" },
          ]
        : [{ nom: "Dépannages en cours", href: "/depannages" }],
    },
    {
      nom: "Bon d'intervention",
      actif: true,
      icone: ClipboardList,
      couleur: "bg-violet-100 text-violet-600",
      sousMenus: isAdmin
        ? [
            { nom: "Bon à vérifier", href: "/bi" },
            { nom: "Bons validés", href: "/bi/valides" },
          ]
        : [{ nom: "Dépannage et Divers", href: "/bi/depannage?horsContrat=0" }],
    },
    {
      nom: "GMAO",
      actif: true,
      icone: Wrench,
      couleur: "bg-teal-100 text-teal-600",
      sousMenus: [
        { nom: "Clients", href: "/gmao/clients?horsContrat=0" },
        { nom: "Scanner QR", href: "/gmao/scanner" },
        ...(isAdmin
          ? [
              { nom: "Référentiel Heures", href: "/gmao/referentiel/heures" },
              { nom: "Référentiel équipements", href: "/gmao/referentiel/familles" },
              { nom: "Contrôles désenfumage", href: "/gmao/desenfumage" },
            ]
          : []),
      ],
    },
    {
      nom: "CERFA",
      actif: true,
      icone: FileCheck,
      couleur: "bg-indigo-100 text-indigo-600",
      sousMenus: [
        { nom: "Commencer nouveau CERFA", href: "/cerfa/nouveau" },
        { nom: "Visualiser un équipement", href: "/cerfa/equipement" },
        { nom: "Visualiser un bordereau", href: "/cerfa/bordereaux" },
        ...(isAdmin
          ? [
              { nom: "Point sur les CERFA", href: "/cerfa/point" },
              { nom: "Envoyer un CERFA rempli", href: "/cerfa/envoyer" },
              { nom: "Ajouter un équipement", href: "/gmao/clients?horsContrat=0" },
              { nom: "Vérifier les dossiers clients", href: "/cerfa/verifier" },
            ]
          : []),
      ],
    },
    {
      nom: "Prestation sur commande",
      actif: true,
      icone: FileCheck,
      couleur: "bg-indigo-100 text-indigo-600",
      sousMenus: [
        { nom: "À réaliser", href: "/prestations" },
        ...(isAdmin
          ? [
              { nom: "Réalisées", href: "/prestations/realisees" },
              { nom: "Annulées", href: "/prestations/annulees" },
            ]
          : []),
      ],
    },
    {
      nom: "Planning",
      actif: true,
      icone: ClipboardList,
      couleur: "bg-cyan-100 text-cyan-600",
      sousMenus: isAdmin
        ? [
            { nom: "Planification", href: "/planning" },
            { nom: "Visites à planifier", href: "/planning/visites-a-planifier" },
            { nom: "Heures Planifiées", href: "/planning/heures-planifiees" },
            { nom: "Point RDV Client", href: "/planning/point-rdv-client" },
            { nom: "Tâches", href: "/planning/taches" },
            { nom: "Audit Heures", href: "/planning/audit-heures" },
            { nom: "Postes hors client", href: "/planning/referentiel" },
          ]
        : [{ nom: "Mon planning", href: "/planning/mon-planning" }],
    },
    ...(isAdmin
      ? [
          {
            nom: "Devis",
            actif: true,
            icone: FileSignature,
            couleur: "bg-amber-100 text-amber-600",
            href: "/devis",
            sousMenus: [
              { nom: "Nouveau devis", href: "/devis/nouveau" },
              { nom: "Liste des devis", href: "/devis" },
              { nom: "Devis en cours", href: "/devis/en-cours" },
              { nom: "Devis à établir", href: "/devis/a-etablir" },
              { nom: "Référentiel PU", href: "/devis/referentiel-pu" },
            ],
          },
          {
            nom: "Facturation",
            actif: true,
            icone: Receipt,
            couleur: "bg-emerald-100 text-emerald-600",
            sousMenus: [
              { nom: "À facturer", href: "/facturation" },
              { nom: "Facturés", href: "/facturation/factures" },
              { nom: "Suivi Encaissement", href: "/facturation/encaissements" },
              { nom: "CA facturable", href: "/facturation/ca-facturable" },
              { nom: "Prévisionnel contrats", href: "/facturation/previsionnel" },
            ],
          },
          {
            nom: "Commande fournisseur",
            actif: true,
            icone: ShoppingCart,
            couleur: "bg-orange-100 text-orange-600",
            sousMenus: [
              { nom: "Créer une commande affaire", href: "/commandes-fournisseur/creer" },
              { nom: "Créer une commande consommables", href: "/commandes-fournisseur/consommables" },
              { nom: "Toutes les commandes", href: "/commandes-fournisseur" },
            ],
          },
        ]
      : []),
    {
      nom: "Signalement retour information terrain",
      actif: true,
      icone: Flag,
      couleur: "bg-purple-100 text-purple-600",
      sousMenus: [{ nom: "Envoyer / consulter", href: "/signalements" }],
    },
    ...(isAdmin
      ? [
          {
            nom: "Ressources Humaines",
            actif: true,
            icone: Users,
            couleur: "bg-rose-100 text-rose-600",
            sousMenus: [
              { nom: "Déclaration des absences", href: "/rh/absences" },
              { nom: "Absences des administratifs", href: "/rh/referentiel/absences-admin" },
              { nom: "Contrôle du mois", href: "/rh/controle" },
              { nom: "Pointage mensuel", href: "/rh/pointage" },
              { nom: "État préparatoire (envoi RH)", href: "/rh/etat" },
              { nom: "Heures par pôle", href: "/rh/heures-par-pole" },
              { nom: "Récapitulatif annuel", href: "/rh/recap-annuel" },
              { nom: "Paramètres de paie", href: "/rh/referentiel/parametres" },
              { nom: "Barème trajets et transports", href: "/rh/referentiel/bareme" },
              { nom: "Salariés", href: "/rh/referentiel/salaries" },
              { nom: "Motifs d'absence", href: "/rh/referentiel/absences" },
              { nom: "Jours fériés", href: "/rh/referentiel/jours-feries" },
              { nom: "Modalités de décompte des congés", href: "/rh/decompte-conges" },
            ],
          },
        ]
      : []),
  ];
}
