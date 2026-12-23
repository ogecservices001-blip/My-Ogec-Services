export const FAMILLES_TECHNICIEN = [
  "mod_ael",
  "mod_ccf",
  "mod_chfr",
  "mod_cond",
  "mod_cta_dd",
  "mod_cta_eg",
  "mod_desu",
  "mod_ext_def",
  "mod_ext_ec",
  "mod_ext_ed",
  "mod_ext_ed_mono",
  "mod_geg",
  "mod_ppe",
  "mod_roof",
  "mod_trap_def",
  "mod_uevrv",
  "mod_utadd",
];

const FAMILLES = new Set(FAMILLES_TECHNICIEN);

export const MESSAGE_RESERVE_TECHNICIEN = "Cet équipement est réservé au technicien.";

export function familleTechnicien(typeEquipementId: string | null | undefined): boolean {
  return FAMILLES.has(String(typeEquipementId ?? ""));
}

export function estTechnicien(qualite: string | null | undefined): boolean {
  return String(qualite ?? "").trim().toLowerCase() === "technicien";
}

export function accesComplet(p: { role: string; qualite: string | null } | null | undefined): boolean {
  return Boolean(p && (p.role === "admin" || estTechnicien(p.qualite)));
}

export function peutIntervenir(
  p: { role: string; qualite: string | null } | null | undefined,
  typeEquipementId: string | null | undefined,
): boolean {
  return accesComplet(p) || !familleTechnicien(typeEquipementId);
}

export const MESSAGE_BI_TECHNICIEN = "BI à faire par le technicien.";
