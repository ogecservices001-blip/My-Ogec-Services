const CIVILITES = /^(m\.?|mr\.?|mme\.?|mlle\.?|monsieur|madame|mademoiselle)$/i;

export function nomDeFamille(nomComplet: string | null | undefined): string {
  const mots = (nomComplet ?? "").trim().split(/\s+/).filter((m) => m && !CIVILITES.test(m));
  if (mots.length === 0) return "";
  const majuscules = mots.filter((m) => /\p{L}/u.test(m) && m === m.toLocaleUpperCase("fr-FR") && m.replace(/[^\p{L}]/gu, "").length >= 2);
  return (majuscules.length > 0 ? majuscules : [mots[mots.length - 1]]).join(" ");
}

export function formuleBonjour(nomComplet: string | null | undefined): string {
  const nom = nomDeFamille(nomComplet);
  return nom ? `Bonjour M. ${nom},` : "Bonjour,";
}
