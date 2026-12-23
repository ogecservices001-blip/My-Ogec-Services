import Link from "next/link";
import { heureFr } from "@/lib/depannage/heure";
import { CheckCircle2, ClipboardCheck, Wrench } from "lucide-react";
import type { DepannagePlanning } from "@/lib/planning/depannages";

/// Dépannage sur le planning : vert plein quand le BI est fait, rouge pâle et
/// en pointillés quand il est seulement assigné à ce jour.
export function DepannageCarte({
  depannage,
  lienBi = false,
  onDragStart,
}: {
  depannage: DepannagePlanning;
  lienBi?: boolean;
  onDragStart?: (e: React.DragEvent) => void;
}) {
  const fait = depannage.etat === "fait";
  const contenu = (
    <>
      <p className={`flex items-center gap-1 text-[11px] font-bold uppercase tracking-wide ${fait ? "text-green-700" : "text-red-500"}`}>
        {fait ? <CheckCircle2 className="h-3 w-3 shrink-0" strokeWidth={2.5} /> : <Wrench className="h-3 w-3 shrink-0" strokeWidth={2.5} />}
        {fait ? "Dépannage fait" : "Dépannage à faire"}
      </p>
      <p className="text-sm font-semibold text-slate-900 md:truncate">
        {[depannage.client_nom, depannage.site].filter(Boolean).join(" — ")}
      </p>
      {depannage.equipement && <p className="text-xs text-slate-600 md:truncate">{depannage.equipement}</p>}
      {!fait && (
        <p className="mt-0.5 text-xs text-slate-500">
          {depannage.heurePrevue && <span className="font-bold text-red-600">{heureFr(depannage.heurePrevue)} · </span>}
          {depannage.numero}
        </p>
      )}
      {fait && depannage.numero && (
        <p className="mt-1.5 flex items-center gap-1 rounded-md bg-slate-100 px-1.5 py-1 text-[11px] font-semibold text-slate-600">
          <ClipboardCheck className="h-3 w-3 shrink-0" strokeWidth={2.25} />
          BI fait — {depannage.numero}
        </p>
      )}
    </>
  );
  const classes = `block w-full rounded-xl border p-3 text-left ${
    fait ? "border-green-300 bg-green-50" : "border-dashed border-red-200 bg-red-50/40"
  }`;
  if (!fait) {
    return (
      <Link
        href="/depannages"
        title={onDragStart ? "Glisser vers un autre jour ou un autre technicien pour déplacer" : "Ouvrir Dépannages en cours"}
        draggable={Boolean(onDragStart)}
        onDragStart={onDragStart}
        className={`${classes} hover:shadow-sm ${onDragStart ? "cursor-grab active:cursor-grabbing" : ""}`}
      >
        {contenu}
      </Link>
    );
  }
  if (lienBi && depannage.biId) {
    return (
      <Link href={`/bi/${depannage.biId}`} className={`${classes} hover:shadow-sm`}>
        {contenu}
      </Link>
    );
  }
  return <div className={classes}>{contenu}</div>;
}
