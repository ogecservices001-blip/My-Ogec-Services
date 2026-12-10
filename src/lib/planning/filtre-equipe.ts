export type Filtre = "tous" | "entretien" | "travaux" | "depannage";

export const COOKIE_FILTRE = "planning-filtre-equipe";

export function filtreValide(valeur: string | undefined): Filtre {
  return valeur === "entretien" || valeur === "travaux" || valeur === "depannage" ? valeur : "tous";
}

export function memoriserFiltre(filtre: Filtre) {
  document.cookie = `${COOKIE_FILTRE}=${filtre}; path=/; max-age=31536000; samesite=lax`;
}
