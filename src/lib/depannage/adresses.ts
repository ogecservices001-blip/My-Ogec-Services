import { emailValide } from "@/lib/repertoire/contacts-courriel";

/// Adresses d'une demande de dépannage : le contact principal, puis les
/// contacts en copie (choisis par le bureau), rangés dans le même champ.
export function adressesDemande(email: string | null | undefined): string[] {
  const vues = new Set<string>();
  return (email ?? "")
    .split(/[;,\s]+/)
    .map((e) => e.trim())
    .filter((e) => {
      const cle = e.toLowerCase();
      if (!e || vues.has(cle)) return false;
      vues.add(cle);
      return true;
    });
}

/// Principal + copies du formulaire → valeur du champ email, ou l'adresse fautive.
export function assemblerAdresses(principal: string, copies: string[]): { ok: true; email: string } | { ok: false; erreur: string } {
  const toutes = adressesDemande([principal, ...copies].join(","));
  const fautive = toutes.find((e) => !emailValide(e));
  if (fautive) return { ok: false, erreur: `Adresse email invalide : ${fautive}` };
  return { ok: true, email: toutes.join(", ") };
}
