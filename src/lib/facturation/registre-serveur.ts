import type { SupabaseClient } from "@supabase/supabase-js";
import { chargerCaFacturable } from "@/lib/facturation/ca-facturable";
import { NATURE_MULTIPLE } from "@/lib/devis/paves";
import {
  CLE_CHRONO_FACTURE,
  COLONNES_FACTURE,
  TAUX_TVA_DEFAUT,
  calculerMontants,
  echeanceDe,
  numeroFacture,
  type FactureRegistre,
} from "@/lib/facturation/registre";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Client = SupabaseClient<any>;

export type NouvelleFacture = {
  type: "facture" | "avoir";
  facture_origine_id: string | null;
  facture_origine_numero: string;
  date_facture: string;
  echeance: string;
  site_id: string | null;
  n_affaire: string;
  client_nom: string;
  site_nom: string;
  pole: string;
  libelle: string;
  objets: { type: string; id: string }[];
  montant_ht: number;
  taux_tva: number;
  montant_ttc: number;
  retenue_garantie: number;
  net_a_payer: number;
  observations: string;
  cree_par: string;
};

export async function insererFacture(
  supabase: Client,
  facture: NouvelleFacture,
): Promise<{ ok: true; facture: FactureRegistre } | { ok: false; erreur: string }> {
  const annee = Number(facture.date_facture.slice(0, 4));
  const { data: chrono, error: errChrono } = await supabase.rpc("prochain_chrono", { p_cle: CLE_CHRONO_FACTURE, p_annee: annee });
  if (errChrono || typeof chrono !== "number") return { ok: false, erreur: errChrono?.message ?? "Numéro de facture indisponible." };
  const numero = numeroFacture(annee, chrono, facture.pole, facture.n_affaire);
  const { data, error } = await supabase
    .from("factures")
    .insert({ ...facture, numero, annee, chrono })
    .select(COLONNES_FACTURE)
    .single();
  if (error || !data) {
    await supabase.rpc("rendre_chrono", { p_cle: CLE_CHRONO_FACTURE, p_annee: annee, p_valeur: chrono });
    return { ok: false, erreur: error?.message ?? "Facture non enregistrée." };
  }
  return { ok: true, facture: data as unknown as FactureRegistre };
}

function poleDuDevis(d: { nature: string | null; paves: unknown }): string {
  const nature = String(d.nature ?? "").trim();
  if (nature && nature !== NATURE_MULTIPLE) return nature;
  const paves = (d.paves as { nature?: string }[] | null) ?? [];
  return String(paves.find((p) => p.nature && p.nature !== NATURE_MULTIPLE)?.nature ?? "").trim();
}

export async function factureDepuisObjets(
  supabase: Client,
  objets: { type: "devis" | "bi"; id: string }[],
  dateFacture: string,
  avecRetenue: boolean,
  creePar: string,
): Promise<{ ok: true; facture: NouvelleFacture } | { ok: false; erreur: string }> {
  const lignesCa = await chargerCaFacturable(supabase);
  const lignes = objets
    .map((o) => lignesCa.find((l) => l.type === o.type && l.id === o.id))
    .filter((l) => l !== undefined)
    .sort((a, b) => b.montant - a.montant);
  if (lignes.length !== objets.length) return { ok: false, erreur: "Une des lignes n'est plus à facturer : actualise la page." };

  const idsDevis = objets.filter((o) => o.type === "devis").map((o) => o.id);
  const idsBi = objets.filter((o) => o.type === "bi").map((o) => o.id);
  const [{ data: devis }, { data: bons }] = await Promise.all([
    idsDevis.length ? supabase.from("devis").select("id, site_id, nature, paves").in("id", idsDevis) : Promise.resolve({ data: [] }),
    idsBi.length ? supabase.from("bons_intervention").select("id, site_id, pole").in("id", idsBi) : Promise.resolve({ data: [] }),
  ]);
  const infos = new Map<string, { site_id: string | null; pole: string }>();
  for (const d of devis ?? []) infos.set(`devis:${d.id}`, { site_id: d.site_id, pole: poleDuDevis(d) });
  for (const b of bons ?? []) infos.set(`bi:${b.id}`, { site_id: b.site_id, pole: b.pole === NATURE_MULTIPLE ? "" : String(b.pole ?? "") });

  const principale = infos.get(`${lignes[0].type}:${lignes[0].id}`);
  const siteId = principale?.site_id ?? null;
  const { data: site } = siteId
    ? await supabase.from("sites").select("id, nom, site, n_affaire, conditions_paiement").eq("id", siteId).maybeSingle()
    : { data: null };

  const ht = lignes.reduce((t, l) => t + l.montant, 0);
  const montants = calculerMontants(ht, TAUX_TVA_DEFAUT, avecRetenue);
  const libelle = lignes
    .map((l) => [l.type === "devis" ? `Devis ${l.numero}` : l.numero, l.libelle].filter(Boolean).join(" — "))
    .join(" / ")
    .slice(0, 500);

  return {
    ok: true,
    facture: {
      type: "facture",
      facture_origine_id: null,
      facture_origine_numero: "",
      date_facture: dateFacture,
      echeance: echeanceDe(dateFacture, site?.conditions_paiement),
      site_id: siteId,
      n_affaire: String(site?.n_affaire ?? "").trim(),
      client_nom: site?.nom ?? lignes[0].client,
      site_nom: site?.site ?? lignes[0].site,
      pole: principale?.pole ?? "",
      libelle,
      objets,
      ...montants,
      taux_tva: TAUX_TVA_DEFAUT,
      observations: "",
      cree_par: creePar,
    },
  };
}
