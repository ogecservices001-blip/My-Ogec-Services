import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

export type Champ = [string, string | null | undefined];

export function Carte({ titre, icone: Icone, children, className = "" }: { titre: string; icone: LucideIcon; children: ReactNode; className?: string }) {
  return (
    <section className={`rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm ${className}`}>
      <h2 className="mb-3 flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-slate-500">
        <Icone className="h-4 w-4 text-brand-green" strokeWidth={2.25} />
        {titre}
      </h2>
      {children}
    </section>
  );
}

export function ListeChamps({ champs, tous }: { champs: Champ[]; tous: boolean }) {
  const visibles = tous ? champs : champs.filter(([, v]) => (v ?? "").trim() !== "");
  if (visibles.length === 0) return <p className="text-sm text-slate-400">Non renseigné</p>;
  return (
    <dl className="divide-y divide-slate-50">
      {visibles.map(([label, valeur]) => (
        <div key={label} className="flex flex-col gap-0.5 py-1.5 sm:flex-row sm:items-baseline sm:gap-3">
          <dt className="text-[13px] text-slate-500 sm:w-48 sm:shrink-0">{label}</dt>
          <dd className={valeur ? "text-sm font-medium text-slate-900" : "text-sm text-slate-300"}>{valeur || "—"}</dd>
        </div>
      ))}
    </dl>
  );
}

export function Tuile({ titre, icone: Icone, children }: { titre: string; icone: LucideIcon; children: ReactNode }) {
  return (
    <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm">
      <p className="mb-1.5 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-slate-500">
        <Icone className="h-4 w-4 text-brand-green" strokeWidth={2.25} />
        {titre}
      </p>
      {children}
    </div>
  );
}

export function BarreHeures({ vendues, realisees, programmees }: { vendues: number; realisees: number; programmees: number }) {
  const pct = (v: number) => (vendues > 0 ? Math.min(100, (v / vendues) * 100) : 0);
  return (
    <div className="mt-2 flex h-2.5 overflow-hidden rounded-full bg-slate-100">
      <div className="bg-brand-green" style={{ width: `${pct(realisees)}%` }} />
      <div className="bg-sky-400" style={{ width: `${pct(programmees)}%` }} />
    </div>
  );
}
