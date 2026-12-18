import { createClient } from "@/lib/supabase/server";
import { Poles } from "./constants";
import type { InterventionEquipement } from "./format";

/// Une ligne par BI : tous ses équipements signalés partent sur un seul devis.
export type DevisAEtablir = {
  equipementIds: string[];
  equipementNom: string;
  clientNom: string;
  site: string;
  siteId: string | null;
  biNumero: string;
  biId: string;
  compteRendu: string;
  objet: string;
  entrees: { equipementId: string | null; equipementNom: string; localisation: string; compteRendu: string; objet: string }[];
};

type EntreeBI = {
  equipement_id: string | null;
  equipement_nom: string;
  equipement_localisation: string;
  compte_rendu: string;
  etat_equipement: string[];
  devis_objet: string;
};

function entreesDuBon(b: {
  equipement_id: string | null;
  equipement_nom: string;
  equipement_localisation: string;
  compte_rendu: string;
  etat_equipement: unknown;
  devis_objet: string;
  interventions_supplementaires: unknown;
}): EntreeBI[] {
  const primaire: EntreeBI = {
    equipement_id: b.equipement_id,
    equipement_nom: b.equipement_nom,
    equipement_localisation: b.equipement_localisation,
    compte_rendu: b.compte_rendu,
    etat_equipement: (b.etat_equipement as string[] | null) ?? [],
    devis_objet: b.devis_objet ?? "",
  };
  const supplementaires = ((b.interventions_supplementaires as InterventionEquipement[] | null) ?? []).map((i) => ({
    equipement_id: i.equipement_id,
    equipement_nom: i.equipement_nom,
    equipement_localisation: i.equipement_localisation,
    compte_rendu: i.compte_rendu,
    etat_equipement: i.etat_equipement ?? [],
    devis_objet: i.devis_objet ?? "",
  }));
  return [primaire, ...supplementaires];
}

/// Écran de création du devis, pré-rempli depuis le signalement.
export function lienCreerDevis(a: DevisAEtablir): string {
  const params = new URLSearchParams({ signalement: a.biNumero });
  if (a.siteId) params.set("siteId", a.siteId);
  return `/devis/nouveau?${params.toString()}`;
}

/// Équipements signalés "Devis à établir" par un BI Dépannage transmis,
/// regroupés par BI, tant qu'aucun devis (non annulé) n'a été créé depuis
/// ce BI. Un autre devis sur le même équipement ne compte pas : plusieurs
/// pièces peuvent être à remplacer la même année. `siteIds` limite le résultat à ces sites (récap
/// Répertoire) ; omis = tous les sites.
export async function chargerDevisAEtablir(siteIds?: string[]): Promise<DevisAEtablir[]> {
  const supabase = await createClient();
  let requete = supabase
    .from("bons_intervention")
    .select("id, numero, client_nom, site, site_id, equipement_id, equipement_nom, equipement_localisation, compte_rendu, etat_equipement, devis_objet, interventions_supplementaires")
    .eq("pole", Poles.depannage)
    .neq("statut", "brouillon");
  if (siteIds) requete = requete.in("site_id", siteIds);

  const [{ data: bons }, { data: devisExistants }] = await Promise.all([
    requete,
    supabase.from("devis").select("signalement_bi").eq("annule", false),
  ]);

  const bonsAvecDevis = new Set((devisExistants ?? []).map((d) => d.signalement_bi.split("|")[0]).filter(Boolean));
  const resultats: DevisAEtablir[] = [];

  for (const b of bons ?? []) {
    if (bonsAvecDevis.has(b.numero)) continue;

    const vus = new Set<string>();
    const entrees = entreesDuBon(b)
      .filter((e) => e.etat_equipement.includes("devis_a_etablir"))
      .map((e) => ({ ...e, equipement_nom: e.equipement_nom || "Équipement non précisé" }))
      .filter((e) => {
        const cle = e.equipement_id ?? e.equipement_nom;
        if (vus.has(cle)) return false;
        vus.add(cle);
        return true;
      });
    if (entrees.length === 0) continue;

    resultats.push({
      equipementIds: entrees.map((e) => e.equipement_id).filter((id): id is string => Boolean(id)),
      equipementNom: entrees.map((e) => e.equipement_nom).join(", "),
      clientNom: b.client_nom,
      site: b.site,
      siteId: b.site_id,
      biNumero: b.numero,
      biId: b.id,
      compteRendu:
        entrees.length === 1
          ? entrees[0].compte_rendu
          : entrees.map((e) => `${e.equipement_nom} : ${e.compte_rendu}`).join(" / "),
      objet:
        entrees.length === 1
          ? entrees[0].devis_objet
          : entrees.filter((e) => e.devis_objet).map((e) => `${e.equipement_nom} : ${e.devis_objet}`).join(" / "),
      entrees: entrees.map((e) => ({
        equipementId: e.equipement_id,
        equipementNom: e.equipement_nom,
        localisation: e.equipement_localisation,
        compteRendu: e.compte_rendu,
        objet: e.devis_objet,
      })),
    });
  }

  return resultats;
}
