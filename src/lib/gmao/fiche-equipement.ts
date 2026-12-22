export function ficheEquipement(champs: unknown): string {
  const c = (champs ?? {}) as Record<string, unknown>;
  const v = (cle: string) => {
    const t = String(c[cle] ?? "").trim();
    return t && !/^sans objet$/i.test(t) ? t : "";
  };
  return [
    v("typeEquipement1"),
    v("typeEquipement2"),
    v("typeEquipement3"),
    v("marque"),
    v("referenceUInt") && `Réf. UI ${v("referenceUInt")}`,
    v("referenceUExt") && `Réf. UE ${v("referenceUExt")}`,
  ]
    .filter(Boolean)
    .join(" - ");
}
