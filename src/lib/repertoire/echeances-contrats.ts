export const MOIS_PREAVIS = 3;

export type EtatEcheance = "echu" | "a_traiter" | "ok" | "a_completer" | "denonce";

export type EcheanceContrat = {
  siteId: string;
  client: string;
  site: string;
  nAffaire: string;
  duree: string;
  montant: string;
  echeance: string | null;
  etat: EtatEcheance;
  manque: string;
};

export type SiteContrat = {
  id: string;
  nom: string;
  site: string;
  n_affaire: string;
  date_prise_effet_contrat: string;
  date_fin_contrat: string;
  duree_contrat: string;
  montant_contrat_av: string;
  denonciation_fin?: string | null;
};

export function dateContratIso(valeur: string): string {
  const v = (valeur ?? "").trim();
  if (!v) return "";
  const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(v);
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;
  const fr = /^(\d{2})\/(\d{2})\/(\d{4})/.exec(v);
  if (fr) return `${fr[3]}-${fr[2]}-${fr[1]}`;
  const t = Date.parse(v);
  return Number.isNaN(t) ? "" : new Date(t).toISOString().slice(0, 10);
}

export function dureeEnMois(duree: string): number | null {
  const ans = /(\d+)\s*an/i.exec(duree ?? "");
  if (ans) return Number(ans[1]) * 12;
  const mois = /(\d+)\s*mois/i.exec(duree ?? "");
  return mois ? Number(mois[1]) : null;
}

function ajouterMois(iso: string, mois: number): string {
  const [a, m, j] = iso.split("-").map(Number);
  const d = new Date(Date.UTC(a, m - 1 + mois, 1));
  const dernier = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(j, dernier));
  return d.toISOString().slice(0, 10);
}

export function calculerEcheance(s: SiteContrat, aujourdhui: string): EcheanceContrat {
  const base = { siteId: s.id, client: s.nom, site: s.site, nAffaire: s.n_affaire, duree: s.duree_contrat, montant: s.montant_contrat_av };
  if (s.denonciation_fin) return { ...base, echeance: s.denonciation_fin, etat: "denonce", manque: "" };
  const mois = dureeEnMois(s.duree_contrat);
  const renouvelable = /renouvel|reconduct/i.test(s.duree_contrat ?? "");
  const fin = dateContratIso(s.date_fin_contrat);
  const effet = dateContratIso(s.date_prise_effet_contrat);

  let echeance = fin || (effet && mois ? ajouterMois(effet, mois) : "");
  if (!echeance) {
    const manque = [!fin && "date de fin", !effet && "date de prise d'effet", !mois && "durée"].filter(Boolean).join(", ");
    return { ...base, echeance: null, etat: "a_completer", manque };
  }
  if (renouvelable && mois) {
    while (echeance < aujourdhui) echeance = ajouterMois(echeance, mois);
  }
  const limite = ajouterMois(aujourdhui, MOIS_PREAVIS);
  const etat: EtatEcheance = echeance < aujourdhui ? "echu" : echeance <= limite ? "a_traiter" : "ok";
  return { ...base, echeance, etat, manque: "" };
}
