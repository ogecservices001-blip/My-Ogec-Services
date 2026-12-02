import type { FournisseurExtraitResultat } from "./fournisseur-ocr";
import type { Interlocuteur } from "@/lib/validation/fournisseur";

/// Champs de la fiche lus sur une capture ou un document.
export const CHAMPS_LUS = [
  "nom", "nature_fourniture", "site_web", "adresse", "complement_adresse", "code_postal", "commune",
  "raison_sociale_exacte", "forme_juridique", "siren", "siret", "tva_intracom", "rcs_rm",
  "delai_paiement", "mode_reglement", "iban", "bic",
] as const;
export type ChampLu = (typeof CHAMPS_LUS)[number];

const normaliser = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[\s.]+/g, "").toLowerCase();
const normaliserNom = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\s+/g, " ").trim().toLowerCase();

export type ComparaisonFournisseur = {
  /// Champs vides dans la fiche : remplis d'office.
  aRemplir: { cle: ChampLu; valeur: string }[];
  /// Champs déjà remplis autrement : changés seulement si le bureau le coche.
  differents: { cle: ChampLu; avant: string; apres: string }[];
  interlocuteurs: Interlocuteur[];
};

export function comparerFournisseur(lu: FournisseurExtraitResultat, champs: Record<string, string>, existants: Interlocuteur[]): ComparaisonFournisseur {
  const r: ComparaisonFournisseur = { aRemplir: [], differents: [], interlocuteurs: [] };
  for (const cle of CHAMPS_LUS) {
    const apres = (lu[cle] ?? "").trim();
    const avant = (champs[cle] ?? "").trim();
    if (!apres || normaliser(apres) === normaliser(avant)) continue;
    if (avant) r.differents.push({ cle, avant, apres });
    else r.aRemplir.push({ cle, valeur: apres });
  }
  for (const i of lu.interlocuteurs) {
    if (!i.nom && !i.tel && !i.portable && !i.email) continue;
    const deja = [...existants, ...r.interlocuteurs].some(
      (e) =>
        (i.email && normaliser(e.email) === normaliser(i.email)) ||
        (i.nom && normaliserNom(e.nom) === normaliserNom(i.nom)) ||
        (!i.nom && !i.email && [e.tel, e.portable].some((t) => t && [i.tel, i.portable].some((x) => x && normaliser(x) === normaliser(t)))),
    );
    if (!deja) r.interlocuteurs.push(i);
  }
  return r;
}
