import { Statuts } from "@/lib/bi/constants";

/// Un devis est "réalisé" dès que son BI est transmis par le
/// technicien (statut différent de brouillon) — même logique que
/// Prestation sur commande.
export const STATUTS_BI_REALISE = new Set<string>(
  Object.values(Statuts).filter((s) => s !== Statuts.brouillon),
);

export type StatutDevis = "en_cours" | "attente" | "envoye" | "perdu" | "commande" | "realise" | "facturable" | "facture" | "annule";

/// "Facturable" (mois de facturation saisi) prime sur "Réalisé" à
/// l'affichage — c'est l'étape suivante dans le cycle de vie, même si
/// elle n'est pas techniquement exclusive de "réalisé". Un devis sans
/// numéro n'a pas encore été finalisé (brouillon enregistré depuis
/// "Nouveau devis" avec "Enregistrer") — toujours "Devis en cours",
/// sauf s'il a été annulé entre-temps.
export function calculerStatutDevis(d: {
  numero: string;
  annule: boolean;
  commande: boolean;
  realise: boolean;
  facturable: boolean;
  facture?: boolean;
  /// Refusé par le client ou perdu (suivi commercial).
  perdu?: boolean;
  envoye?: boolean;
}): StatutDevis {
  if (d.annule) return "annule";
  if (!d.numero) return "en_cours";
  if (d.facture) return "facture";
  if (d.facturable) return "facturable";
  if (d.realise) return "realise";
  if (d.commande) return "commande";
  if (d.perdu) return "perdu";
  if (d.envoye) return "envoye";
  return "attente";
}

export const LABEL_STATUT_DEVIS: Record<StatutDevis, string> = {
  en_cours: "Devis en cours",
  attente: "À envoyer",
  envoye: "Envoyé au client",
  perdu: "Refusé / perdu",
  commande: "Commandé",
  realise: "Réalisé",
  facturable: "Facturable",
  facture: "Facturé",
  annule: "Annulée",
};

export const TEINTE_STATUT_DEVIS: Record<StatutDevis, string> = {
  en_cours: "bg-amber-100 text-amber-700",
  attente: "bg-orange-100 text-orange-700",
  envoye: "bg-sky-100 text-sky-700",
  perdu: "bg-rose-100 text-rose-700",
  commande: "bg-green-100 text-brand-green-dark",
  realise: "bg-blue-100 text-blue-700",
  facturable: "bg-violet-100 text-violet-800",
  facture: "bg-emerald-600 text-white",
  annule: "bg-red-100 text-red-700",
};
