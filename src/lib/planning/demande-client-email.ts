import type { JourDemande } from "./periode";
import { formuleBonjour } from "@/lib/formule-politesse";

export type IntervenantDemande = { nom: string; portable: string };

export type DemandeClientMail = { nature: string; objet: string; intervenants: IntervenantDemande[] };

const MOIS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
const JOURS = ["dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"];

export function prenomNom(nom: string): string {
  const mots = nom.trim().split(/\s+/).filter(Boolean);
  const majuscules = mots.filter((m) => m.length >= 2 && m === m.toUpperCase() && /\p{L}/u.test(m));
  const autres = mots.filter((m) => !majuscules.includes(m));
  return [...autres, ...majuscules].join(" ");
}

export function nettoyerObjetDemande(objet: string): string {
  const lignes = objet.replace(/\r/g, "").split("\n").map((l) => l.replace(/\s+/g, " ").trim());
  while (lignes.length && (!lignes[0] || /^bonjour\b[^a-z]*$/i.test(lignes[0]))) lignes.shift();
  if (lignes.length) lignes[0] = lignes[0].replace(/^bonjour\s*(madame|monsieur)?\s*,\s*/i, "");
  while (lignes.length && (!lignes[lignes.length - 1] || /^(merci|cordialement|bien cordialement|bonne journée)\b.{0,40}$/i.test(lignes[lignes.length - 1]))) lignes.pop();
  return lignes.join("\n").replace(/\n{3,}/g, "\n\n").trim();
}

const partiesDate = (iso: string) => {
  const d = new Date(`${iso}T00:00:00Z`);
  return { jour: JOURS[d.getUTCDay()], num: d.getUTCDate(), mois: MOIS[d.getUTCMonth()], annee: d.getUTCFullYear() };
};

const enumerer = (l: string[]) => (l.length <= 1 ? l.join("") : `${l.slice(0, -1).join(", ")} et ${l[l.length - 1]}`);

export function phraseDates(jours: JourDemande[]): string {
  if (jours.length === 0) return "";
  const p = jours.map((j) => partiesDate(j.date));
  const memeMois = p.every((x) => x.mois === p[0].mois && x.annee === p[0].annee);
  const libelles = memeMois
    ? p.map((x, i) => (i === p.length - 1 ? `${x.jour} ${x.num} ${x.mois} ${x.annee}` : `${x.jour} ${x.num}`))
    : p.map((x) => `${x.jour} ${x.num} ${x.mois} ${x.annee}`);
  const heure = jours[0].heure ? ` à partir de ${jours[0].heure.slice(0, 5).replace(":", "h")}` : "";
  return `${jours.length > 1 ? "les" : "le"} ${enumerer(libelles)}${heure}`;
}

function complementNature(nature: string): string {
  if (nature === "Visite pour devis") return ", afin d'effectuer une visite pour devis";
  if (nature === "Petite réparation / travaux") return ", afin d'effectuer une petite réparation";
  return "";
}

function phraseTechniciens(intervenants: IntervenantDemande[]): string {
  const t = intervenants.map((i) => ({ nom: prenomNom(i.nom), portable: i.portable.trim() }));
  if (t.length === 0) return "";
  if (t.length === 1) {
    return `Notre technicien ${t[0].nom} se présentera sur place.${t[0].portable ? ` Vous pouvez le joindre directement au ${t[0].portable}.` : ""}`;
  }
  return `Nos techniciens ${enumerer(t.map((x) => (x.portable ? `${x.nom} (${x.portable})` : x.nom)))} se présenteront sur place.`;
}

export function messageDemandeClient(p: { nom: string; site: string; jours: JourDemande[]; demande: DemandeClientMail; changement?: boolean }): string {
  const objet = nettoyerObjetDemande(p.demande.objet);
  const dates = phraseDates(p.jours);
  const premiere = p.changement
    ? `Nous devons modifier la date de notre passage. Nous vous proposons désormais de passer sur votre site ${p.site} ${dates}${complementNature(p.demande.nature)}.`
    : `Suite à votre demande${p.demande.nature === "Visite pour devis" ? " de devis" : ""}, nous vous proposons de passer sur votre site ${p.site} ${dates}${complementNature(p.demande.nature)}.`;
  return [
    formuleBonjour(p.nom),
    premiere,
    objet ? `Pour rappel, votre demande :\n« ${objet} »` : "",
    phraseTechniciens(p.demande.intervenants),
    "Merci de cliquer sur le bouton ci-dessous pour confirmer ce rendez-vous, ou pour nous proposer une autre date si celle-ci ne vous convient pas. Vous recevrez un accusé de réception dès votre réponse.",
    "Cordialement,\nOGEC Services",
  ]
    .filter(Boolean)
    .join("\n\n");
}

export function phraseConfirmationDemande(p: { site: string; jours: JourDemande[]; intervenants: IntervenantDemande[]; debut: string }): string {
  const t = p.intervenants.map((i) => ({ nom: prenomNom(i.nom), portable: i.portable.trim() }));
  const dates = phraseDates(p.jours);
  if (t.length === 0) return `${p.debut} Notre passage sur votre site ${p.site} est donc confirmé ${dates}.`;
  if (t.length === 1) {
    return `${p.debut} Notre technicien ${t[0].nom} passera donc sur votre site ${p.site} ${dates}.${t[0].portable ? ` Vous pouvez le joindre directement au ${t[0].portable}.` : ""}`;
  }
  return `${p.debut} Nos techniciens ${enumerer(t.map((x) => (x.portable ? `${x.nom} (${x.portable})` : x.nom)))} passeront donc sur votre site ${p.site} ${dates}.`;
}

export function objetDemandeCourt(nature: string, objet: string): string {
  const texte = nettoyerObjetDemande(objet).replace(/\s+/g, " ").trim();
  return [nature === "Autre" ? "" : nature, texte].filter(Boolean).join(" — ") || "Intervention";
}
