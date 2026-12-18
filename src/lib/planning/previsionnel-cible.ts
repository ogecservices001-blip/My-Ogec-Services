import { contactsAvecCourriel, type ContactCourriel } from "@/lib/repertoire/contacts-courriel";
import type { chargerVisitesAPlanifier } from "./visites-a-planifier";
import { formuleBonjour } from "@/lib/formule-politesse";
import { AUTRES_REGION, regionDuSite } from "@/lib/espace-client/region";

type Client = Parameters<typeof chargerVisitesAPlanifier>[0];

export type CiblePrevisionnel = { siteId?: string; groupe?: string };

export type ResolutionCible = { client: string; sites: { id: string; libelle: string; region: string; commune: string }[]; contacts: ContactCourriel[]; emailParDefaut: string };

export async function resoudreCiblePrevisionnel(supabase: Client, cible: CiblePrevisionnel): Promise<ResolutionCible | null> {
  const requete = supabase.from("sites_view").select("*").eq("hors_contrat", false).order("n_affaire");
  const { data } = cible.siteId ? await requete.eq("id", cible.siteId) : cible.groupe ? await requete.eq("nom", cible.groupe) : { data: null };
  const sites = (data ?? []) as Record<string, unknown>[];
  if (sites.length === 0) return null;
  const parEmail = new Map<string, ContactCourriel>();
  for (const s of sites) {
    for (const c of contactsAvecCourriel(s, ["tiers", "tiers2", "tiers3", "tiers4", "tiers5"])) {
      const cle = c.email.toLowerCase();
      if (!parEmail.has(cle)) parEmail.set(cle, sites.length > 1 ? { ...c, role: `${c.role} — ${String(s.site ?? "")}` } : c);
    }
  }
  return {
    client: String(sites[0].nom ?? ""),
    sites: sites.map((s) => ({
      id: String(s.id),
      libelle: sites.length > 1 ? [s.n_affaire, s.site].filter(Boolean).join(" ") : String(s.site ?? ""),
      region: regionDuSite(String(s.code_postal ?? ""), String(s.commune ?? "")) ?? AUTRES_REGION,
      commune: String(s.commune ?? ""),
    })),
    contacts: [...parEmail.values()],
    emailParDefaut: String(sites[0].courriel_responsable ?? "").trim() || ([...parEmail.values()][0]?.email ?? ""),
  };
}

export function messagePrevisionnel(nom: string, annee: number, plusieursSites: boolean): string {
  return [
    formuleBonjour(nom),
    `Veuillez trouver ci-joint le planning prévisionnel ${annee} des visites d'entretien de votre contrat de maintenance${plusieursSites ? " pour l'ensemble de vos sites" : ""}.`,
    "Les dates indiquées « à confirmer » vous seront proposées pour validation quelques semaines avant chaque passage.",
    "Vous pouvez également consulter ce planning à tout moment dans votre espace client « Mon contrat ».",
    "Nous restons à votre disposition pour toute question.",
    "Cordialement,\nOGEC Services",
  ].join("\n\n");
}
