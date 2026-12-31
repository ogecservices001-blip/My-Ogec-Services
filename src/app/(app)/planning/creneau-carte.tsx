"use client";

import type { Serie } from "@/lib/planning/series-visite";
import Link from "next/link";
import { ChevronRight, ClipboardCheck, Clock, Users } from "lucide-react";
import { LIBELLE_VALIDATION, type EtatValidation } from "@/lib/planning/validation";
import { titreTache, type InfosTache } from "@/lib/planning/tache";
import { formaterDateHeure } from "@/lib/format";

export type CreneauAffiche = {
  id: string;
  poste_hors_client_id: string | null;
  site_id?: string | null;
  client_nom: string;
  site: string;
  date: string;
  heure_debut: string | null;
  heures_prevues: number;
  observations: string;
  visite_numero?: number | null;
  visite_total?: number | null;
  autres_series?: Serie[];
  demande_nature?: string;
  demande_objet?: string;
  demande_contact?: string;
  groupes?: string[];
  techniciens?: { id: string; name: string }[];
  bi?: { id: string; numero: string; statut: string } | null;
  validation?: EtatValidation | null;
  technicienRequis?: boolean;
  tache_type?: string;
  tache_description?: string;
  tache_faite_le?: string | null;
  tache_faite_par?: string;
  tache_commentaire?: string;
  tache_contact?: string;
  tache?: InfosTache | null;
};

const STYLE_VALIDATION: Record<string, string> = {
  attente: "bg-orange-100 text-orange-700",
  valide: "bg-green-100 text-green-700",
  autre_date: "bg-purple-100 text-purple-700",
  a_reproposer: "bg-red-100 text-red-700",
  refuse: "bg-red-600 text-white",
};

/// Carte compacte, purement informative — les actions (Modifier,
/// Supprimer) sont dans le détail ouvert au clic (voir
/// creneau-detail.tsx), pas sur la carte elle-même : trop de boutons
/// serrés dans la grille rendaient l'ensemble illisible.
export function CreneauCarte({
  creneau,
  cliquable,
  onClick,
  onDragStart,
  lien,
  masquerHeures = false,
  sansDetailTache = false,
}: {
  creneau: CreneauAffiche;
  cliquable?: boolean;
  onClick?: () => void;
  onDragStart?: (e: React.DragEvent) => void;
  /// Écran ouvert en touchant la carte (planning du technicien).
  lien?: { href: string; libelle: string };
  masquerHeures?: boolean;
  sansDetailTache?: boolean;
}) {
  const estHorsClient = !!creneau.poste_hors_client_id;
  const estDemande = Boolean(creneau.demande_nature);
  const estTache = Boolean(creneau.tache_type);
  const titre = estTache ? titreTache(creneau, creneau.tache) : `${creneau.client_nom} — ${creneau.site}`;
  const infos = creneau.tache;

  const Composant = cliquable ? "button" : "div";
  const classes = `w-full rounded-xl border p-3 text-left ${cliquable || lien ? "cursor-pointer hover:shadow-sm" : ""} ${
    estTache ? "border-cyan-300 bg-cyan-50/60" : estHorsClient ? "border-amber-300 bg-amber-50/60" : estDemande ? "border-violet-300 bg-violet-50/60" : "border-teal-200 bg-teal-50/50"
  }`;

  const contenu = (
    <>
      <p className="text-sm font-semibold text-slate-900 md:truncate">{titre}</p>
      {estTache && !sansDetailTache && (
        <>
          <p className="text-xs text-slate-700">{creneau.tache_description}</p>
          {infos?.equipement && <p className="text-[11px] font-semibold text-cyan-800">Équipement : {infos.equipement}</p>}
          {infos?.siteNom && infos.fournisseurNom && <p className="text-[11px] text-slate-600">Fournisseur : {infos.fournisseurNom}</p>}
          {infos?.commande && <p className="text-[11px] text-slate-600">Commande {infos.commande}</p>}
          {creneau.tache_faite_le && (
            <p className="mt-1 rounded-md bg-cyan-600 px-1.5 py-0.5 text-[11px] font-semibold text-white">
              Fait le {formaterDateHeure(creneau.tache_faite_le)}
              {creneau.tache_faite_par ? ` par ${creneau.tache_faite_par}` : ""}
            </p>
          )}
        </>
      )}
      {estDemande && (
        <>
          <p className="text-[11px] font-semibold text-violet-700">{creneau.demande_nature}</p>
          {lien ? (
            <>
              <p className="text-xs text-slate-700">{creneau.demande_objet}</p>
              {creneau.demande_contact && <p className="text-xs text-slate-500">Contact : {creneau.demande_contact}</p>}
            </>
          ) : (
            creneau.demande_objet && (
              <p className="truncate text-xs text-slate-700" title={creneau.demande_objet}>
                {creneau.demande_objet}
              </p>
            )
          )}
        </>
      )}
      {creneau.visite_numero && creneau.visite_total && (
        <p className="text-[11px] font-semibold text-teal-700">
          Visite {[{ numero: creneau.visite_numero, total: creneau.visite_total }, ...(creneau.autres_series ?? [])].map((s) => `${s.numero}/${s.total}`).join(" + ")}
        </p>
      )}
      {creneau.groupes && creneau.groupes.length > 0 && (
        <p className="text-[11px] font-semibold text-teal-900">
          Groupe{creneau.groupes.length > 1 ? "s" : ""} : {creneau.groupes.join(", ")}
        </p>
      )}
      {(creneau.heure_debut || !masquerHeures) && (
        <p className="mt-0.5 flex items-center gap-1 text-xs text-slate-500">
          <Clock className="h-3 w-3" strokeWidth={2} />
          {creneau.heure_debut ? creneau.heure_debut.slice(0, 5) : ""}
          {creneau.heure_debut && !masquerHeures ? " — " : ""}
          {masquerHeures ? "" : `${creneau.heures_prevues}h`}
        </p>
      )}
      {creneau.techniciens && creneau.techniciens.length > 0 && (
        <p className="mt-0.5 flex items-center gap-1 text-xs text-slate-500">
          <Users className="h-3 w-3" strokeWidth={2} />
          {creneau.techniciens.map((t) => t.name).join(", ")}
        </p>
      )}
      {creneau.technicienRequis && (
        <p className="mt-1 rounded-md bg-orange-100 px-1.5 py-0.5 text-[11px] font-bold text-orange-800">⚠ Technicien requis</p>
      )}
      {creneau.validation && (
        <p className={`mt-1 rounded-md px-1.5 py-0.5 text-[11px] font-semibold ${STYLE_VALIDATION[creneau.validation.statut]}`}>
          {LIBELLE_VALIDATION[creneau.validation.statut]}
          {creneau.validation.statut === "autre_date" && creneau.validation.datePropose &&
            ` : ${creneau.validation.datePropose.split("-").reverse().slice(0, 2).join("/")}`}
        </p>
      )}
      {creneau.observations && (
        <p className={`mt-1 text-xs font-bold text-blue-700 ${lien ? "" : "truncate"}`} title={creneau.observations}>
          {creneau.observations}
        </p>
      )}
      {creneau.bi && (
        <p
          className={`mt-1.5 flex items-center gap-1 rounded-md px-1.5 py-1 text-[11px] font-semibold ${
            creneau.bi.statut === "brouillon" ? "bg-amber-100 text-amber-700" : "bg-slate-100 text-slate-600"
          }`}
        >
          <ClipboardCheck className="h-3 w-3 shrink-0" strokeWidth={2.25} />
          {creneau.bi.statut === "brouillon" ? "BI en cours (brouillon)" : `BI fait — ${creneau.bi.numero}`}
        </p>
      )}
      {lien && (
        <p className="mt-1.5 flex items-center gap-0.5 text-xs font-semibold text-teal-700">
          {lien.libelle}
          <ChevronRight className="h-3.5 w-3.5" strokeWidth={2.5} />
        </p>
      )}
    </>
  );

  if (lien) {
    return (
      <Link href={lien.href} className={`block ${classes}`}>
        {contenu}
      </Link>
    );
  }
  return (
    <Composant
      onClick={cliquable ? onClick : undefined}
      type={cliquable ? "button" : undefined}
      draggable={Boolean(onDragStart)}
      onDragStart={onDragStart}
      title={onDragStart ? "Glisser vers un autre jour ou un autre technicien pour déplacer" : undefined}
      className={classes}
    >
      {contenu}
    </Composant>
  );
}
