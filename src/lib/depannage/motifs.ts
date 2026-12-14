import type { SupabaseClient } from "@supabase/supabase-js";

type DemandeMotifs = {
  message: string;
  equipement_nom: string;
  equipement_id?: string | null;
  equipements_supplementaires?: string[] | null;
  motifs_supplementaires?: string[] | null;
};

/// Un équipement par ligne avec son motif ; le premier porte le motif de l'appel.
export function equipementsEtMotifs(d: DemandeMotifs): { nom: string; motif: string }[] {
  const supplementaires = d.equipements_supplementaires ?? [];
  const nombre = (d.equipement_id ? 1 : 0) + supplementaires.length;
  if (nombre <= 1) return [{ nom: d.equipement_nom, motif: d.message }];
  const noms = d.equipement_nom.split(", ");
  const nomsFiables = noms.length === nombre;
  const motifs = d.motifs_supplementaires ?? [];
  const decalage = d.equipement_id ? 1 : 0;
  return [
    ...(d.equipement_id ? [{ nom: nomsFiables ? noms[0] : "", motif: d.message }] : []),
    ...supplementaires.map((_, i) => ({
      nom: nomsFiables ? noms[i + decalage] : "",
      motif: (motifs[i] ?? "").trim() || d.message,
    })),
  ];
}

/// Motif à afficher : celui de l'appel, ou « ÉQUIPEMENT : motif » par
/// équipement dès qu'un équipement supplémentaire a son propre motif.
export function motifComplet(d: DemandeMotifs, separateur = "\n"): string {
  const avecPropre = (d.motifs_supplementaires ?? []).some((m) => m.trim());
  if (!avecPropre) return d.message;
  return equipementsEtMotifs(d)
    .map((e) => (e.nom ? `${e.nom} : ${e.motif}` : e.motif))
    .join(separateur);
}

/// Motif de l'équipement donné (BI) ; celui de l'appel à défaut.
export function motifDeLEquipement(d: DemandeMotifs, equipementId: string): string {
  const i = (d.equipements_supplementaires ?? []).indexOf(equipementId);
  return i >= 0 ? (d.motifs_supplementaires?.[i] ?? "").trim() || d.message : d.message;
}

/// Lieu à afficher : celui saisi pour le premier équipement, puis la
/// localisation GMAO de chaque équipement supplémentaire.
export function lieuComplet(
  d: DemandeMotifs & { lieu_panne: string },
  localisationParId: Map<string, string>,
  separateur = "\n",
): string {
  const supplementaires = d.equipements_supplementaires ?? [];
  if (supplementaires.length === 0) return d.lieu_panne;
  const noms = equipementsEtMotifs(d).map((e) => e.nom);
  const decalage = d.equipement_id ? 1 : 0;
  const lignes = [
    ...(d.equipement_id ? [[noms[0], d.lieu_panne || localisationParId.get(d.equipement_id) || ""]] : []),
    ...supplementaires.map((id, i) => [noms[i + decalage], localisationParId.get(id) ?? ""]),
  ]
    .filter(([, lieu]) => lieu)
    .map(([nom, lieu]) => (nom ? `${nom} : ${lieu}` : lieu));
  return lignes.join(separateur);
}

/// Localisations GMAO des équipements de la demande.
export async function localisationsDe(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  supabase: SupabaseClient<any>,
  d: { equipement_id?: string | null; equipements_supplementaires?: string[] | null },
): Promise<Map<string, string>> {
  const ids = [d.equipement_id, ...(d.equipements_supplementaires ?? [])].filter((x): x is string => Boolean(x));
  if (ids.length <= 1) return new Map();
  const { data } = await supabase.from("equipements").select("id, localisation").in("id", ids);
  return new Map(((data ?? []) as { id: string; localisation: string | null }[]).map((e) => [e.id, e.localisation ?? ""]));
}

/// Localisations GMAO de tous les équipements des demandes à plusieurs
/// équipements (une seule requête pour une liste).
export async function localisationsDesDemandes(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  supabase: SupabaseClient<any>,
  demandes: { equipement_id?: string | null; equipements_supplementaires?: string[] | null }[],
): Promise<Record<string, string>> {
  const ids = [
    ...new Set(
      demandes
        .filter((d) => (d.equipements_supplementaires ?? []).length > 0)
        .flatMap((d) => [d.equipement_id, ...(d.equipements_supplementaires ?? [])])
        .filter((x): x is string => Boolean(x)),
    ),
  ];
  if (ids.length === 0) return {};
  const { data } = await supabase.from("equipements").select("id, localisation").in("id", ids);
  return Object.fromEntries(((data ?? []) as { id: string; localisation: string | null }[]).map((e) => [e.id, e.localisation ?? ""]));
}
