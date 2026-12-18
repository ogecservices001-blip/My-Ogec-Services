import { chargeParMois, moisDeSemaine } from "./capacite";
import { MOIS, type LigneVisiteAPlanifier } from "./visites-a-planifier";

export type ChangementLissage = {
  siteId: string;
  numero: number;
  total: number;
  libelle: string;
  heures: number;
  avant: string;
  apres: string;
  mois: number;
  semaine: number;
  deplacee: boolean;
};

export type PropositionLissage = {
  annee: number;
  capacite: number[];
  avant: number[];
  apres: number[];
  changements: ChangementLissage[];
};

type Unite = { lignes: LigneVisiteAPlanifier[]; heures: number; dMin: number; dMax: number; ecart: number; d: number };

const ECART_MAX = 2;
const ECART_SITE_PLANIFIE = 1;

const s2 = (n: number) => `S${String(n).padStart(2, "0")}`;

function semainesParMois(annee: number): number[][] {
  const parMois: number[][] = Array.from({ length: 12 }, () => []);
  const quatre = new Date(Date.UTC(annee, 0, 4));
  const lundi = new Date(quatre);
  lundi.setUTCDate(quatre.getUTCDate() - ((quatre.getUTCDay() + 6) % 7));
  for (let w = 1; w <= 53; w++) {
    const jeudi = new Date(lundi);
    jeudi.setUTCDate(lundi.getUTCDate() + (w - 1) * 7 + 3);
    if (jeudi.getUTCFullYear() === annee) parMois[jeudi.getUTCMonth()].push(w);
  }
  return parMois;
}

const moisRef = (l: LigneVisiteAPlanifier) => (l.semaine ? moisDeSemaine(l.annee, l.semaine) : l.moisDebut);
const largeur = (l: LigneVisiteAPlanifier) => (l.semaine ? 0 : l.moisFin - l.moisDebut);
const totalMois = (lignes: LigneVisiteAPlanifier[]) => chargeParMois(lignes).map((c) => Math.round(c.faites + c.placees + c.reste));

function libellePeriode(debut: number, fin: number, semaine: number | null): string {
  const p = debut === fin ? MOIS[debut - 1] : `${MOIS[debut - 1]} – ${MOIS[fin - 1]}`;
  return semaine ? `${p} · ${s2(semaine)}` : p;
}

export function proposerLissage(
  lignes: LigneVisiteAPlanifier[],
  capacite: number[],
  annee: number,
  moisCourant: number,
  anneeCourante: number,
  semaineCourante: number,
): PropositionLissage {
  const moisMin = annee === anneeCourante ? moisCourant : annee < anneeCourante ? 13 : 1;
  const semaineMin = annee === anneeCourante ? semaineCourante : 1;
  const sitesPlanifies = new Set(lignes.filter((l) => l.heuresProgrammees > 0 || l.programmeesParMois.some((x) => x > 0)).map((l) => l.siteId));
  const mobile = (l: LigneVisiteAPlanifier) =>
    l.aPlanifier && l.total < 12 && l.heures > 0 && l.heuresProgrammees === 0 && l.equipementsFaits === 0 && l.heuresFaites === 0 && moisRef(l) >= moisMin;
  const mobiles = lignes.filter(mobile);
  const fixes = lignes.filter((l) => !mobile(l));

  const charge = totalMois(fixes).map((x) => x);
  const bornes = (ls: LigneVisiteAPlanifier[], ecart: number) => {
    let dMin = -ecart;
    let dMax = ecart + Math.min(...ls.map(largeur));
    for (const l of ls) {
      dMin = Math.max(dMin, moisMin - moisRef(l));
      dMax = Math.min(dMax, 12 - moisRef(l));
    }
    return { dMin, dMax };
  };
  const creerUnite = (ls: LigneVisiteAPlanifier[], ecart: number): Unite => ({ lignes: ls, heures: ls.reduce((t, l) => t + l.heures, 0), ecart, d: 0, ...bornes(ls, ecart) });
  const parMoisRef = (ls: LigneVisiteAPlanifier[]) => {
    const g = new Map<number, LigneVisiteAPlanifier[]>();
    for (const l of ls) g.set(moisRef(l), [...(g.get(moisRef(l)) ?? []), l]);
    return [...g.values()];
  };

  const parSite = new Map<string, LigneVisiteAPlanifier[]>();
  for (const l of mobiles) parSite.set(l.siteId, [...(parSite.get(l.siteId) ?? []), l]);
  const unites: Unite[] = [];
  for (const [siteId, ls] of parSite) {
    if (sitesPlanifies.has(siteId)) {
      for (const g of parMoisRef(ls)) unites.push(creerUnite(g, ECART_SITE_PLANIFIE));
      continue;
    }
    const bloc = creerUnite(ls, ECART_MAX);
    if (bloc.dMax > bloc.dMin || parMoisRef(ls).length === 1) unites.push(bloc);
    else for (const g of parMoisRef(ls)) unites.push(creerUnite(g, ECART_MAX));
  }
  unites.sort((a, b) => b.heures - a.heures);

  const poser = (u: Unite, d: number, signe: number) => {
    for (const l of u.lignes) charge[moisRef(l) + d - 1] += signe * l.heures;
  };
  const debordement = () => charge.reduce((t, c, i) => t + Math.max(0, c - capacite[i]) ** 2, 0);
  const horsFenetre = (u: Unite, d: number) => Math.max(0, ...u.lignes.map((l) => Math.max(-d, d - largeur(l))));
  const pic = () => Math.max(...charge.map((c, i) => (capacite[i] > 0 ? c / capacite[i] : c)));

  for (const u of unites) {
    if (u.dMin > u.dMax) continue;
    let meilleur = Math.max(u.dMin, Math.min(0, u.dMax));
    let score = Infinity;
    const plusLarge = Math.min(...u.lignes.map(largeur));
    for (let d = Math.max(0, u.dMin); d <= Math.min(plusLarge, u.dMax); d++) {
      poser(u, d, 1);
      const s = debordement() * 1000 + pic();
      poser(u, d, -1);
      if (s < score - 1e-9) [score, meilleur] = [s, d];
    }
    u.d = meilleur;
    poser(u, u.d, 1);
  }

  for (let passe = 0; passe < 5; passe++) {
    let change = false;
    for (const u of unites) {
      if (u.dMin >= u.dMax) continue;
      const actuel = debordement();
      if (actuel <= 0) break;
      poser(u, u.d, -1);
      let meilleur = u.d;
      let meilleurDeb = actuel;
      let meilleurEcart = horsFenetre(u, u.d);
      for (let d = u.dMin; d <= u.dMax; d++) {
        if (d === u.d) continue;
        poser(u, d, 1);
        const deb = debordement();
        poser(u, d, -1);
        const ecart = horsFenetre(u, d);
        if (deb < meilleurDeb - 1 || (Math.abs(deb - meilleurDeb) <= 1 && meilleur !== u.d && ecart < meilleurEcart)) {
          [meilleur, meilleurDeb, meilleurEcart] = [d, deb, ecart];
        }
      }
      if (meilleur !== u.d) change = true;
      u.d = meilleur;
      poser(u, u.d, 1);
    }
    if (!change) break;
  }

  const nouveauMois = new Map<LigneVisiteAPlanifier, number>();
  for (const u of unites) for (const l of u.lignes) nouveauMois.set(l, moisRef(l) + u.d);

  const semaines = semainesParMois(annee);
  const chargeSemaine = new Map<number, number>();
  const nouvelleSemaine = new Map<LigneVisiteAPlanifier, number>();
  for (const l of lignes) {
    const m = nouveauMois.get(l);
    const garde = l.semaine && (m === undefined || m === moisDeSemaine(annee, l.semaine));
    if (garde && l.semaine) chargeSemaine.set(l.semaine, (chargeSemaine.get(l.semaine) ?? 0) + Math.max(0, l.heures - l.heuresProgrammees));
  }
  const groupes = new Map<string, { mois: number; heures: number; lignes: LigneVisiteAPlanifier[] }>();
  for (const [l, m] of nouveauMois) {
    if (l.semaine && m === moisDeSemaine(annee, l.semaine)) continue;
    const cle = `${l.siteId}|${m}`;
    const g = groupes.get(cle) ?? { mois: m, heures: 0, lignes: [] };
    g.heures += l.heures;
    g.lignes.push(l);
    groupes.set(cle, g);
  }
  for (const g of [...groupes.values()].sort((a, b) => b.heures - a.heures)) {
    const candidates = semaines[g.mois - 1].filter((w) => w >= semaineMin);
    const liste = candidates.length ? candidates : semaines[g.mois - 1];
    if (!liste.length) continue;
    const w = liste.reduce((best, x) => ((chargeSemaine.get(x) ?? 0) < (chargeSemaine.get(best) ?? 0) ? x : best), liste[0]);
    chargeSemaine.set(w, (chargeSemaine.get(w) ?? 0) + g.heures);
    for (const l of g.lignes) nouvelleSemaine.set(l, w);
  }

  const changements: ChangementLissage[] = [];
  const apresLignes = lignes.map((l) => {
    const m = nouveauMois.get(l);
    if (m === undefined) return l;
    const semaine = nouvelleSemaine.get(l) ?? l.semaine;
    if (!semaine) return l;
    if (m === l.moisDebut && m === l.moisFin && semaine === l.semaine) return l;
    const deplacee = l.semaine ? m !== moisDeSemaine(annee, l.semaine) : m < l.moisDebut || m > l.moisFin;
    changements.push({
      siteId: l.siteId,
      numero: l.numero,
      total: l.total,
      libelle: `${l.nAffaire} · ${l.client} – ${l.site} · Visite ${l.numero}/${l.total}`,
      heures: l.heures,
      avant: libellePeriode(l.moisDebut, l.moisFin, l.semaine),
      apres: libellePeriode(m, m, semaine),
      mois: m,
      semaine,
      deplacee,
    });
    return { ...l, moisDebut: m, moisFin: m, semaine };
  });
  changements.sort((a, b) => Number(b.deplacee) - Number(a.deplacee) || a.mois - b.mois || a.libelle.localeCompare(b.libelle, "fr"));

  return { annee, capacite, avant: totalMois(lignes), apres: totalMois(apresLignes), changements };
}
