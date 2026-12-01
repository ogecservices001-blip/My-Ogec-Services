import type { ChampsEnTeteEquipement } from "./types";

/// Champs d'équipement que seul le bureau modifie : le technicien les voit,
/// en relevé comme en consultation, sans pouvoir les changer.
export const CHAMPS_BLOQUES_TECHNICIEN = new Set([
  "freqEntretienAnnuelle",
  "dateIntervPrevue",
  "dateDernierControle",
  "dateProchainControle",
  "numDernierBordereau",
  "dateDernierControleDesenfumage",
  "dateProchainControleDesenfumage",
]);

/// Côté serveur : un technicien ne peut pas changer ces champs, leur valeur
/// en base est conservée quoi que le formulaire envoie.
export function conserverChampsBloques(
  nouveaux: ChampsEnTeteEquipement,
  actuels: ChampsEnTeteEquipement | null | undefined,
): ChampsEnTeteEquipement {
  const resultat: ChampsEnTeteEquipement = { ...nouveaux };
  for (const cle of CHAMPS_BLOQUES_TECHNICIEN) {
    if (actuels && cle in actuels) resultat[cle] = actuels[cle];
    else delete resultat[cle];
  }
  return resultat;
}
