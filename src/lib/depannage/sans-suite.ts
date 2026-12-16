export const MOTIFS_SANS_SUITE = [
  "Site non couvert par OGEC",
  "Erreur de site ou d'équipement",
  "Doublon d'une autre demande",
  "Annulé par le client",
  "Autre",
] as const;

export function estSansSuite(d: { sans_suite_le?: string | null }): boolean {
  return Boolean(d.sans_suite_le);
}

export function texteClientSansSuite(motif: string, precision: string): string {
  if (motif === "Site non couvert par OGEC") {
    return "Après vérification, le site concerné par votre demande n'est pas couvert par notre contrat de maintenance. Nous ne pouvons donc pas y donner suite.";
  }
  if (motif === "Erreur de site ou d'équipement") {
    return "Après vérification, le site ou l'équipement indiqué dans votre demande ne correspond pas à un équipement dont nous assurons la maintenance. Nous ne pouvons donc pas y donner suite.";
  }
  if (motif === "Doublon d'une autre demande") {
    return "Cette demande fait doublon avec une autre demande déjà enregistrée, qui reste suivie. Elle est donc clôturée.";
  }
  if (motif === "Annulé par le client") {
    return "Comme convenu, votre demande est annulée et clôturée.";
  }
  return precision || "Votre demande a été clôturée sans intervention.";
}
