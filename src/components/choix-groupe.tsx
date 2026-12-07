"use client";

/// Groupes distincts d'une liste d'équipements, triés (vides ignorés).
export function groupesDe(equipements: { groupe?: string | null }[]): string[] {
  return [...new Set(equipements.map((e) => (e.groupe ?? "").trim()).filter(Boolean))].sort((a, b) =>
    a.localeCompare(b, "fr", { numeric: true }),
  );
}

/// Filtre « Groupe » au-dessus d'une liste d'équipements : restreint la
/// liste, n'est jamais enregistré. Masqué quand le site n'a qu'un groupe.
export function ChoixGroupe({
  groupes,
  valeur,
  onChange,
  disabled,
}: {
  groupes: string[];
  valeur: string;
  onChange: (groupe: string) => void;
  disabled?: boolean;
}) {
  if (groupes.length < 2) return null;
  return (
    <div className="mb-2">
      <label className="mb-1 block text-xs font-medium text-slate-600">Groupe</label>
      <select
        value={valeur}
        onChange={(e) => onChange(e.target.value)}
        disabled={disabled}
        className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-base outline-none focus:border-brand-green focus:ring-2 focus:ring-brand-green/20 disabled:bg-slate-50 sm:py-2 sm:text-sm"
      >
        <option value="">— tous les groupes —</option>
        {groupes.map((g) => (
          <option key={g} value={g}>
            {g}
          </option>
        ))}
      </select>
    </div>
  );
}
