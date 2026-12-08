export type Region = "Nord" | "Est" | "Ouest" | "Sud";
export const REGIONS: Region[] = ["Nord", "Sud", "Est", "Ouest"];

const PAR_CODE_POSTAL: Record<string, Region> = {
  "97400": "Nord", "97417": "Nord", "97490": "Nord", "97438": "Nord", "97441": "Nord",
  "97440": "Est", "97412": "Est", "97470": "Est", "97439": "Est", "97433": "Est", "97431": "Est",
  "97420": "Ouest", "97419": "Ouest", "97460": "Ouest", "97411": "Ouest", "97422": "Ouest", "97423": "Ouest",
  "97434": "Ouest", "97435": "Ouest", "97426": "Ouest", "97436": "Ouest", "97416": "Ouest", "97424": "Ouest",
  "97410": "Sud", "97432": "Sud", "97450": "Sud", "97421": "Sud", "97430": "Sud", "97418": "Sud", "97480": "Sud",
  "97427": "Sud", "97425": "Sud", "97414": "Sud", "97429": "Sud", "97442": "Sud", "97413": "Sud",
};

const PAR_COMMUNE: Record<string, Region> = {
  "saint-denis": "Nord", "sainte-clotilde": "Nord", "sainte-marie": "Nord", "sainte-suzanne": "Nord",
  "saint-andre": "Est", "bras-panon": "Est", "saint-benoit": "Est", "sainte-rose": "Est", "salazie": "Est", "la plaine-des-palmistes": "Est", "plaine-des-palmistes": "Est",
  "le port": "Ouest", "la possession": "Ouest", "saint-paul": "Ouest", "saint-gilles": "Ouest", "trois-bassins": "Ouest", "les trois-bassins": "Ouest", "saint-leu": "Ouest",
  "saint-pierre": "Sud", "saint-louis": "Sud", "le tampon": "Sud", "saint-joseph": "Sud", "l'etang-sale": "Sud", "etang-sale": "Sud", "les avirons": "Sud",
  "entre-deux": "Sud", "petite-ile": "Sud", "saint-philippe": "Sud", "cilaos": "Sud",
};

const normaliser = (s: string) =>
  s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim().replace(/\s*-\s*/g, "-").replace(/^st-/, "saint-").replace(/^ste-/, "sainte-");

/// Micro-région de La Réunion d'un site, d'après son code postal (ou, à défaut, sa commune).
export function regionDuSite(codePostal: string, commune: string): Region | null {
  return PAR_CODE_POSTAL[(codePostal ?? "").trim()] ?? PAR_COMMUNE[normaliser(commune ?? "")] ?? null;
}

export const AUTRES_REGION = "Autres";

export const COULEURS_REGION: Record<string, string> = {
  Nord: "bg-blue-600",
  Sud: "bg-orange-500",
  Est: "bg-emerald-600",
  Ouest: "bg-violet-600",
  [AUTRES_REGION]: "bg-slate-500",
};

export const ANNEAUX_REGION: Record<string, string> = {
  Nord: "ring-blue-600",
  Sud: "ring-orange-500",
  Est: "ring-emerald-600",
  Ouest: "ring-violet-600",
  [AUTRES_REGION]: "ring-slate-500",
};
