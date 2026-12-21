"use client";

import { useMemo, useState, type ReactNode } from "react";
import { ArrowDown, ArrowUp, ArrowUpDown, Filter, GripVertical } from "lucide-react";

export type ColonneTableur = { titre: string; largeur?: string; droite?: boolean; centre?: boolean; retourLigne?: boolean };

/// Valeur "plate" d'une cellule, uniquement pour le filtre d'en-tête
/// (jamais affichée) — nécessaire dès que la cellule réellement rendue
/// est un lien/badge (JSX) plutôt qu'un texte simple, auquel cas elle
/// ne peut pas servir elle-même de valeur de filtre.
export type ValeurCellule = string | number | null | undefined;

const SANS_FILTRE = "__sans_filtre__";

export type SensTri = "asc" | "desc";

function cleTri(v: string): { type: 0 | 1; n: number; t: string } {
  const t = v.trim();
  const fr = /^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:\s+(\d{1,2}):(\d{2}))?/.exec(t);
  if (fr) return { type: 0, n: Number(fr[3]) * 1e8 + Number(fr[2]) * 1e6 + Number(fr[1]) * 1e4 + Number(fr[4] ?? 0) * 100 + Number(fr[5] ?? 0), t };
  const iso = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2}))?/.exec(t);
  if (iso) return { type: 0, n: Number(iso[1]) * 1e8 + Number(iso[2]) * 1e6 + Number(iso[3]) * 1e4 + Number(iso[4] ?? 0) * 100 + Number(iso[5] ?? 0), t };
  const nombre = t.replace(/[\s\u00a0\u202f]/g, "").replace(/(€|HT|TTC|h|%)+$/i, "").replace(",", ".");
  if (/^[-+]?\d+(\.\d+)?$/.test(nombre)) return { type: 0, n: Number(nombre), t };
  return { type: 1, n: 0, t };
}

export function comparerValeurs(a: string | null, b: string | null, sens: SensTri): number {
  const videA = a === null || a.trim() === "";
  const videB = b === null || b.trim() === "";
  if (videA || videB) return videA === videB ? 0 : videA ? 1 : -1;
  const ka = cleTri(a);
  const kb = cleTri(b);
  const r = ka.type !== kb.type ? ka.type - kb.type : ka.type === 0 ? ka.n - kb.n : ka.t.localeCompare(kb.t, "fr", { numeric: true, sensitivity: "base" });
  return sens === "asc" ? r : -r;
}

export function suivantTri(actuel: { col: number; sens: SensTri } | null, col: number): { col: number; sens: SensTri } | null {
  if (!actuel || actuel.col !== col) return { col, sens: "asc" };
  return actuel.sens === "asc" ? { col, sens: "desc" } : null;
}

export function IconeTri({ sens }: { sens: SensTri | null }) {
  if (sens)
    return (
      <span className="inline-flex shrink-0 items-center justify-center rounded-md bg-brand-green p-0.5 text-white shadow-sm">
        {sens === "asc" ? <ArrowUp className="h-3.5 w-3.5" strokeWidth={3} /> : <ArrowDown className="h-3.5 w-3.5" strokeWidth={3} />}
      </span>
    );
  return (
    <span className="inline-flex shrink-0 items-center justify-center rounded-md bg-sky-100 p-0.5 text-sky-600">
      <ArrowUpDown className="h-3.5 w-3.5" strokeWidth={2.5} />
    </span>
  );
}

/// Clé de rangement de l'ordre des colonnes — dérivée des titres (un
/// tableau différent, ex. Clients vs Fournisseurs, a un ordre
/// indépendant), pour que le glisser-déposer survive à un
/// rechargement de page sans qu'un identifiant explicite soit requis
/// à chaque appel.
function cleOrdreColonnes(colonnes: ColonneTableur[]): string {
  return `tableur-ordre:${colonnes.map((c) => c.titre).join("|")}`;
}

function chargerOrdre(colonnes: ColonneTableur[]): number[] {
  const defaut = colonnes.map((_, i) => i);
  if (typeof window === "undefined") return defaut;
  try {
    const sauve = window.localStorage.getItem(cleOrdreColonnes(colonnes));
    if (!sauve) return defaut;
    const valeurs: unknown = JSON.parse(sauve);
    if (
      Array.isArray(valeurs) &&
      valeurs.length === colonnes.length &&
      new Set(valeurs).size === colonnes.length &&
      valeurs.every((v) => typeof v === "number" && v >= 0 && v < colonnes.length)
    ) {
      return valeurs as number[];
    }
  } catch {
    // Stockage indisponible (navigation privée...) : ordre par défaut.
  }
  return defaut;
}

/// Tableau façon classeur Excel (en-têtes fixes, lignes alternées), même
/// rendu que le registre Devis et Audit Heures. Chaque colonne dont la
/// valeur est connue (texte/nombre simple en cellule, ou fournie via
/// `valeurs`) a un filtre d'en-tête à cocher, comme le filtre Excel —
/// composant interactif (nécessite "use client"), mais reste utilisable
/// depuis un Server Component qui le rend comme enfant.
///
/// Responsive : au-delà de `md` (les PC du bureau), le tableau classeur
/// s'affiche. En dessous (tablette/téléphone des techniciens), il cède
/// la place à une carte par ligne — même règle pour tout écran qui
/// utilise ce composant, présent ou futur, sans rien à faire de plus.
export function Tableur({
  colonnes,
  lignes,
  valeurs,
  pied,
  piedSelon,
  vide = "Aucune ligne",
  largeurMin = 700,
}: {
  colonnes: ColonneTableur[];
  lignes: ReactNode[][];
  /// Valeurs de filtrage, même forme que `lignes` — à fournir pour les
  /// colonnes dont la cellule affichée n'est pas déjà un texte/nombre
  /// simple (lien, badge...). Facultatif par colonne : `null`/absent
  /// laisse Tableur déduire la valeur depuis `lignes` si c'est un texte
  /// ou un nombre, sinon la colonne n'a simplement pas de filtre.
  valeurs?: ValeurCellule[][];
  pied?: ReactNode[];
  piedSelon?: (lignesAffichees: number[]) => ReactNode[];
  vide?: string;
  largeurMin?: number;
}) {
  const [filtres, setFiltres] = useState<Record<number, Set<string>>>({});
  const [colonneOuverte, setColonneOuverte] = useState<number | null>(null);
  const [tri, setTri] = useState<{ col: number; sens: SensTri } | null>(null);

  /// Ordre d'affichage des colonnes (index réels dans `colonnes`) —
  /// déplaçable par glisser-déposer sur l'en-tête, comme chez Olivier.
  /// Les filtres restent toujours indexés par colonne réelle, jamais
  /// par position affichée, pour ne pas se mélanger après un
  /// réordonnancement.
  const [ordreBrut, setOrdreBrut] = useState<number[]>(() => chargerOrdre(colonnes));
  // Si `colonnes` change de forme (écran différent réutilisant le même
  // composant monté), on retombe sur l'ordre par défaut plutôt que de
  // planter sur des index obsolètes — jamais de setState dans un effet
  // pour ça, juste une valeur dérivée au rendu.
  const ordre = ordreBrut.length === colonnes.length ? ordreBrut : colonnes.map((_, i) => i);
  const [colonneGlissee, setColonneGlissee] = useState<number | null>(null);
  const [colonneSurvolee, setColonneSurvolee] = useState<number | null>(null);

  function definirOrdre(next: number[]) {
    setOrdreBrut(next);
    try {
      window.localStorage.setItem(cleOrdreColonnes(colonnes), JSON.stringify(next));
    } catch {
      // Stockage indisponible : l'ordre reste actif pour cette session seulement.
    }
  }

  function deposerColonne(cible: number) {
    if (colonneGlissee === null || colonneGlissee === cible) {
      setColonneGlissee(null);
      setColonneSurvolee(null);
      return;
    }
    const next = [...ordre];
    const depart = next.indexOf(colonneGlissee);
    const arrivee = next.indexOf(cible);
    next.splice(depart, 1);
    next.splice(arrivee, 0, colonneGlissee);
    definirOrdre(next);
    setColonneGlissee(null);
    setColonneSurvolee(null);
  }

  function valeurDe(r: number, c: number): string | null {
    const v = valeurs?.[r]?.[c];
    if (v !== undefined && v !== null) return String(v);
    const cellule = lignes[r]?.[c];
    if (typeof cellule === "string" || typeof cellule === "number") return String(cellule);
    return null;
  }

  /// Une ligne respecte les filtres actifs, sauf celui de `exclureColonne`
  /// — pour qu'un filtre n'influence jamais la liste de ses propres
  /// options (sinon décocher une valeur la ferait disparaître du menu).
  function ligneRespecteFiltres(r: number, exclureColonne?: number): boolean {
    return Object.entries(filtres).every(([c, actives]) => {
      if (Number(c) === exclureColonne) return true;
      // Aucune case cochée = pas de restriction sur cette colonne (pas
      // "masquer tout") — "Aucun" ne sert qu'à repartir de zéro avant
      // de cocher soi-même les valeurs voulues.
      if (actives.size === 0) return true;
      const v = valeurDe(r, Number(c));
      return actives.has(v === "" || v === null ? SANS_FILTRE : v);
    });
  }

  /// Filtres en cascade (comme Excel) : les options proposées pour une
  /// colonne ne portent que sur les lignes déjà conformes aux *autres*
  /// filtres actifs — choisir "Split Autonome" en Type 1 ne doit plus
  /// proposer les Type 2 d'autres familles en Type 2.
  const optionsParColonne = useMemo(() => {
    return colonnes.map((_, c) => {
      const vues = new Set<string>();
      let filtrable = false;
      for (let r = 0; r < lignes.length; r++) {
        if (!ligneRespecteFiltres(r, c)) continue;
        const v = valeurDe(r, c);
        if (v !== null) {
          filtrable = true;
          vues.add(v === "" ? SANS_FILTRE : v);
        }
      }
      if (!filtrable) return null;
      return [...vues].sort((a, b) => a.localeCompare(b, "fr"));
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [colonnes, lignes, valeurs, filtres]);

  const triables = useMemo(
    () => colonnes.map((_, c) => lignes.some((_, r) => valeurDe(r, c) !== null)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [colonnes, lignes, valeurs],
  );

  const lignesFiltrees = useMemo(() => {
    const liste = lignes
      .map((cellules, r) => ({ cellules, r }))
      .filter(({ r }) => ligneRespecteFiltres(r));
    if (tri) liste.sort((a, b) => comparerValeurs(valeurDe(a.r, tri.col), valeurDe(b.r, tri.col), tri.sens) || a.r - b.r);
    return liste;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lignes, valeurs, filtres, tri]);
  const piedAffiche = piedSelon ? piedSelon(lignesFiltrees.map(({ r }) => r)) : pied;

  function basculerValeur(c: number, valeur: string) {
    setFiltres((prev) => {
      const options = optionsParColonne[c] ?? [];
      const actuel = prev[c] ?? new Set(options);
      const next = new Set(actuel);
      if (next.has(valeur)) next.delete(valeur);
      else next.add(valeur);
      const copie = { ...prev };
      if (next.size === options.length) delete copie[c];
      else copie[c] = next;
      return copie;
    });
  }

  function toutCocher(c: number) {
    setFiltres((prev) => {
      const copie = { ...prev };
      delete copie[c];
      return copie;
    });
  }

  function toutDecocher(c: number) {
    setFiltres((prev) => ({ ...prev, [c]: new Set() }));
  }

  if (lignes.length === 0) {
    return <p className="py-10 text-center text-sm text-slate-500">{vide}</p>;
  }

  return (
    <>
      <div className="hidden md:max-h-[calc(100vh-9rem)] overflow-auto rounded-2xl bg-white shadow-sm md:block">
        <table className="w-full table-auto border-collapse text-sm" style={{ minWidth: largeurMin }}>
          <thead className="sticky top-0 z-20 bg-white">
            <tr>
              {ordre.map((c, position) => {
                const col = colonnes[c];
                const options = optionsParColonne[c];
                const actif = Boolean(filtres[c]);
                // Colonne d'actions (icônes sans titre) : figée à droite
                // du tableau quand elle est en dernière position, pour
                // qu'elle reste toujours accessible sans avoir à faire
                // défiler un tableau large horizontalement.
                const collee = col.titre === "" && position === ordre.length - 1;
                return (
                  <th
                    key={c}
                    draggable
                    onDragStart={() => setColonneGlissee(c)}
                    onDragOver={(e) => {
                      e.preventDefault();
                      if (colonneSurvolee !== c) setColonneSurvolee(c);
                    }}
                    onDragLeave={() => setColonneSurvolee((prev) => (prev === c ? null : prev))}
                    onDrop={(e) => {
                      e.preventDefault();
                      deposerColonne(c);
                    }}
                    onDragEnd={() => {
                      setColonneGlissee(null);
                      setColonneSurvolee(null);
                    }}
                    style={col.largeur ? { width: col.largeur } : undefined}
                    className={`relative border-b border-slate-200 bg-white px-2 py-2 text-xs font-bold uppercase tracking-wide text-slate-500 ${
                      col.centre ? "text-center" : col.droite ? "text-right" : "text-left"
                    } ${position > 0 ? "border-l border-slate-100" : ""} ${
                      colonneGlissee === c ? "opacity-40" : ""
                    } ${colonneSurvolee === c && colonneGlissee !== c ? "bg-brand-green/5" : ""} ${tri?.col === c ? "bg-green-50 text-brand-green-dark" : ""} ${
                      collee ? "sticky right-0 z-10 shadow-[-4px_0_6px_-4px_rgba(0,0,0,0.15)]" : ""
                    }`}
                  >
                    <span className="inline-flex cursor-grab items-center gap-1 active:cursor-grabbing">
                      <GripVertical className="h-3 w-3 shrink-0 text-slate-300" strokeWidth={2} />
                      {triables[c] && col.titre ? (
                        <button
                          type="button"
                          onClick={() => setTri(suivantTri(tri, c))}
                          title="Trier"
                          className="inline-flex items-center gap-1 uppercase hover:text-slate-800"
                        >
                          {col.titre}
                          <IconeTri sens={tri?.col === c ? tri.sens : null} />
                        </button>
                      ) : (
                        col.titre
                      )}
                      {options && (
                        <button
                          type="button"
                          onClick={() => setColonneOuverte(colonneOuverte === c ? null : c)}
                          className={`rounded-md p-0.5 normal-case shadow-sm transition ${actif ? "bg-orange-500 text-white" : "bg-orange-100 text-orange-600 hover:bg-orange-200"}`}
                          title="Filtrer"
                        >
                          <Filter className="h-3.5 w-3.5" strokeWidth={2.5} fill={actif ? "currentColor" : "none"} />
                        </button>
                      )}
                    </span>
                    {colonneOuverte === c && options && (
                      <>
                        <div className="fixed inset-0 z-10" onClick={() => setColonneOuverte(null)} />
                        <div className="absolute left-0 top-full z-20 mt-1 max-h-64 w-52 overflow-y-auto rounded-xl border border-slate-200 bg-white p-2 normal-case shadow-lg">
                          <div className="mb-1 flex flex-col gap-0.5 border-b border-slate-100 pb-1.5 text-xs font-semibold text-slate-700">
                            <button
                              type="button"
                              onClick={() => {
                                setTri({ col: c, sens: "asc" });
                                setColonneOuverte(null);
                              }}
                              className="flex items-center gap-1.5 rounded px-1 py-1 text-left hover:bg-slate-50"
                            >
                              <ArrowUp className="h-3.5 w-3.5" strokeWidth={2.25} /> Trier A → Z (croissant)
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setTri({ col: c, sens: "desc" });
                                setColonneOuverte(null);
                              }}
                              className="flex items-center gap-1.5 rounded px-1 py-1 text-left hover:bg-slate-50"
                            >
                              <ArrowDown className="h-3.5 w-3.5" strokeWidth={2.25} /> Trier Z → A (décroissant)
                            </button>
                          </div>
                          <div className="mb-1 flex gap-2 border-b border-slate-100 pb-1.5 text-[11px] font-semibold text-brand-green">
                            <button type="button" onClick={() => toutCocher(c)} className="hover:underline">
                              Tout
                            </button>
                            <button type="button" onClick={() => toutDecocher(c)} className="hover:underline">
                              Aucun
                            </button>
                          </div>
                          {options.map((valeur) => {
                            const coche = !filtres[c] || filtres[c].has(valeur);
                            return (
                              <label key={valeur} className="flex cursor-pointer items-center gap-2 rounded px-1 py-1 text-xs font-normal text-slate-700 hover:bg-slate-50">
                                <input
                                  type="checkbox"
                                  checked={coche}
                                  onChange={() => basculerValeur(c, valeur)}
                                  className="h-3.5 w-3.5 accent-brand-green"
                                />
                                <span className="truncate">{valeur === SANS_FILTRE ? "(vide)" : valeur}</span>
                              </label>
                            );
                          })}
                        </div>
                      </>
                    )}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {lignesFiltrees.map(({ cellules, r: origine }, r) => (
              <tr key={origine} className={r % 2 === 1 ? "bg-slate-50/50" : ""}>
                {ordre.map((c, position) => {
                  const collee = colonnes[c]?.titre === "" && position === ordre.length - 1;
                  return (
                    <td
                      key={c}
                      className={`${colonnes[c]?.retourLigne ? "whitespace-normal" : "whitespace-nowrap"} border-b border-slate-100 px-2 py-2 text-slate-700 ${
                        colonnes[c]?.centre ? "text-center" : colonnes[c]?.droite ? "text-right" : ""
                      } ${
                        collee
                          ? `sticky right-0 z-10 shadow-[-4px_0_6px_-4px_rgba(0,0,0,0.15)] ${r % 2 === 1 ? "bg-slate-50" : "bg-white"}`
                          : ""
                      }`}
                    >
                      {cellules[c]}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
          {piedAffiche && (
            <tfoot>
              <tr className="bg-slate-100 font-bold text-slate-900">
                {ordre.map((c) => (
                  <td key={c} className={`px-2 py-2 ${colonnes[c]?.centre ? "text-center" : colonnes[c]?.droite ? "text-right" : ""}`}>
                    {piedAffiche[c]}
                  </td>
                ))}
              </tr>
            </tfoot>
          )}
        </table>
      </div>

      <div className="space-y-2.5 md:hidden">
        {lignes.length > 1 && triables.some(Boolean) && (
          <div className="flex items-center gap-2 rounded-xl bg-white px-3 py-2 text-xs shadow-sm">
            <span className="shrink-0 font-semibold text-slate-500">Trier par</span>
            <select
              value={tri ? `${tri.col}|${tri.sens}` : ""}
              onChange={(e) => {
                const [col, sens] = e.target.value.split("|");
                setTri(e.target.value ? { col: Number(col), sens: sens as SensTri } : null);
              }}
              className="min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs text-slate-700"
            >
              <option value="">Ordre d&apos;origine</option>
              {colonnes.map((col, c) =>
                triables[c] && col.titre ? (
                  <optgroup key={c} label={col.titre}>
                    <option value={`${c}|asc`}>{col.titre} ↑ croissant</option>
                    <option value={`${c}|desc`}>{col.titre} ↓ décroissant</option>
                  </optgroup>
                ) : null,
              )}
            </select>
          </div>
        )}
        {lignesFiltrees.map(({ cellules, r }) => (
          <CarteLigne key={r} colonnes={colonnes} cellules={cellules} />
        ))}
        {piedAffiche && <CartePied colonnes={colonnes} pied={piedAffiche} />}
      </div>
    </>
  );
}

/// Carte générique : la 1ère colonne sert de titre, les colonnes sans
/// titre (actions/icônes, ex. bouton Modifier) passent en haut à
/// droite, le reste s'affiche en "étiquette : valeur", les cellules
/// vides étant omises.
function CarteLigne({ colonnes, cellules }: { colonnes: ColonneTableur[]; cellules: ReactNode[] }) {
  const estVide = (v: ReactNode) => v === "" || v === null || v === undefined;

  return (
    <div className="rounded-2xl bg-white p-4 shadow-sm">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1 truncate font-semibold text-slate-900">{cellules[0]}</div>
        <div className="flex shrink-0 items-center gap-1">
          {colonnes.map((c, i) => (i > 0 && c.titre === "" ? <span key={i}>{cellules[i]}</span> : null))}
        </div>
      </div>
      <dl className="mt-1.5 space-y-1">
        {colonnes.map((c, i) => {
          if (i === 0 || c.titre === "" || estVide(cellules[i])) return null;
          return (
            <div key={i} className="flex items-baseline gap-1.5 text-xs">
              <dt className="shrink-0 text-slate-400">{c.titre} :</dt>
              <dd className="min-w-0 truncate text-slate-700">{cellules[i]}</dd>
            </div>
          );
        })}
      </dl>
    </div>
  );
}

function CartePied({ colonnes, pied }: { colonnes: ColonneTableur[]; pied: ReactNode[] }) {
  const estVide = (v: ReactNode) => v === "" || v === null || v === undefined;
  const autres = colonnes.map((c, i) => ({ titre: c.titre, valeur: pied[i], i })).filter((x) => x.i > 0 && !estVide(x.valeur));

  return (
    <div className="rounded-2xl bg-slate-100 p-4 text-sm font-bold text-slate-900">
      {pied[0] ?? "Total"}
      {autres.map((x) => (
        <div key={x.i} className="mt-1">
          {x.titre} : {x.valeur}
        </div>
      ))}
    </div>
  );
}
