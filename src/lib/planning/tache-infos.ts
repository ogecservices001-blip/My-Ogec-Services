import { createAdminClient } from "@/lib/supabase/admin";
import { COLONNES_INTERLOCUTEURS_SITE, interlocuteursSite } from "@/lib/repertoire/interlocuteurs";
import type { ColonnesTache, InfosTache } from "./tache";

const joindre = (...p: (string | null | undefined)[]) =>
  p
    .map((x) => (x ?? "").trim())
    .filter(Boolean)
    .join(" ");

export async function chargerInfosTaches(creneaux: (Partial<ColonnesTache> & { id: string })[]): Promise<Map<string, InfosTache>> {
  const taches = creneaux.filter((c) => c.tache_type);
  const res = new Map<string, InfosTache>();
  if (taches.length === 0) return res;
  const ids = (k: keyof ColonnesTache) => [...new Set(taches.map((c) => c[k]).filter((x): x is string => typeof x === "string" && x.length > 0))];
  const sitesIds = ids("tache_site_id");
  const eqIds = ids("tache_equipement_id");
  const fournIds = ids("tache_fournisseur_id");
  const cdeIds = ids("tache_commande_id");
  const supabase = createAdminClient();
  const [sites, eqs, fourns, cdes] = await Promise.all([
    sitesIds.length
      ? supabase.from("sites_view").select(`id, nom, site, adresse, complement_adresse, code_postal, commune, ${COLONNES_INTERLOCUTEURS_SITE}`).in("id", sitesIds)
      : Promise.resolve({ data: [] }),
    eqIds.length ? supabase.from("equipements").select("id, nom, localisation, groupe").in("id", eqIds) : Promise.resolve({ data: [] }),
    fournIds.length
      ? supabase.from("fournisseurs").select("id, nom, adresse, complement_adresse, code_postal, commune, interlocuteurs").in("id", fournIds)
      : Promise.resolve({ data: [] }),
    cdeIds.length ? supabase.from("commandes_fournisseur").select("id, numero, date_commande").in("id", cdeIds) : Promise.resolve({ data: [] }),
  ]);
  const siteParId = new Map(((sites.data ?? []) as unknown as Record<string, string | null>[]).map((s) => [String(s.id), s]));
  const eqParId = new Map(((eqs.data ?? []) as { id: string; nom: string; localisation: string; groupe: string }[]).map((e) => [e.id, e]));
  const fournParId = new Map(
    ((fourns.data ?? []) as { id: string; nom: string; adresse: string; complement_adresse: string; code_postal: string; commune: string; interlocuteurs: unknown }[]).map((f) => [f.id, f]),
  );
  const cdeParId = new Map(((cdes.data ?? []) as { id: string; numero: string; date_commande: string }[]).map((c) => [c.id, c]));

  for (const c of taches) {
    const s = c.tache_site_id ? siteParId.get(c.tache_site_id) : undefined;
    const e = c.tache_equipement_id ? eqParId.get(c.tache_equipement_id) : undefined;
    const f = c.tache_fournisseur_id ? fournParId.get(c.tache_fournisseur_id) : undefined;
    const cde = c.tache_commande_id ? cdeParId.get(c.tache_commande_id) : undefined;
    const interlocs = Array.isArray(f?.interlocuteurs) ? (f.interlocuteurs as { nom?: string; tel?: string; portable?: string }[]) : [];
    res.set(c.id, {
      siteNom: s ? [s.nom, s.site].filter(Boolean).join(" — ") : "",
      siteAdresse: s ? joindre(s.adresse, s.complement_adresse, s.code_postal, s.commune) : "",
      contacts: interlocuteursSite(s)
        .map((i) => joindre(i.nom, i.portable || i.fixe))
        .filter(Boolean),
      equipement: e ? [e.nom, e.groupe, e.localisation].filter(Boolean).join(" — ") : "",
      fournisseurNom: f?.nom ?? "",
      fournisseurAdresse: f ? joindre(f.adresse, f.complement_adresse, f.code_postal, f.commune) : "",
      fournisseurContacts: interlocs.map((i) => joindre(i.nom, i.portable || i.tel)).filter(Boolean),
      commande: cde?.numero ?? "",
    });
  }
  return res;
}
