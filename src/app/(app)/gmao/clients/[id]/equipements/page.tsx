import { notFound } from "next/navigation";
import { chargerSuiviPieces, nombreEnCours } from "@/lib/gmao/suivi-pieces";
import Link from "next/link";
import { ArrowLeft, ChevronDown, ClipboardList, FileText, Plus, Upload, Download } from "lucide-react";
import { STATUTS_BI_VALIDES } from "@/lib/facturation/ca-facturable";
import { labelPole } from "@/lib/bi/constants";
import { LienDocument } from "@/components/visionneuse";
import { formaterDate } from "@/lib/format";
import { equipementsPrevusDuPassage } from "@/lib/planning/repartition";
import { createClient } from "@/lib/supabase/server";
import { getCurrentProfile } from "@/lib/profile";
import type { Equipement, TypeEquipement, ReferenceHoraire } from "@/lib/gmao/types";
import type { Site } from "@/lib/types";
import { freqCouranteCalculeeBatch } from "@/lib/gmao/releve-service";
import { BoutonSupprimer } from "@/components/bouton-supprimer";
import { FilAjouter } from "@/components/fil-extra-context";
import { supprimerEquipementsPourSites } from "@/app/(app)/gmao/actions";
import { EquipementsListe } from "./equipements-liste";

function ilYaSeptJours(): string {
  return new Date(Date.now() - 7 * 86_400_000).toISOString();
}

export default async function EquipementsSitePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ creneau?: string }>;
}) {
  const { id } = await params;
  const { creneau } = await searchParams;
  const supabase = await createClient();
  const profile = await getCurrentProfile();

  const [{ data: siteData }, { data: equipements }, { data: types }, { data: references }] = await Promise.all([
    supabase.from("sites_view").select("id, nom, site, hors_contrat").eq("id", id).single(),
    supabase.from("equipements").select("*").eq("site_id", id),
    supabase.from("types_equipement").select("*"),
    supabase.from("references_horaires").select("*"),
  ]);
  if (!siteData) notFound();
  const site = siteData as Pick<Site, "id" | "nom" | "site" | "hors_contrat">;

  const trouve = creneau ? await equipementsPrevusDuPassage(supabase, creneau) : null;
  const passage = trouve?.siteId === id ? trouve : null;

  const isAdmin = profile?.role === "admin";

  const { data: creneauVisite } = passage
    ? await supabase.from("creneaux_planning").select("visite_numero, visite_annee").eq("id", creneau!).single()
    : { data: null };
  let requeteFaits = supabase
    .from("releves")
    .select("equipement_id, nom_tech, created_at")
    .eq("site_id", id)
    .order("created_at", { ascending: true });
  requeteFaits =
    creneauVisite?.visite_numero && creneauVisite?.visite_annee
      ? requeteFaits.or(
          `and(visite_numero.eq.${creneauVisite.visite_numero},visite_annee.eq.${creneauVisite.visite_annee}),and(visite_numero.is.null,created_at.gte.${ilYaSeptJours()})`,
        )
      : requeteFaits.gte("created_at", ilYaSeptJours());
  const { data: relevesFaits } = await requeteFaits;
  const aujourdhui = new Date().toLocaleDateString("fr-FR", { timeZone: "Indian/Reunion" });
  const faits: Record<string, string> = {};
  for (const r of relevesFaits ?? []) {
    const d = new Date(r.created_at as string);
    const jour = d.toLocaleDateString("fr-FR", { timeZone: "Indian/Reunion" });
    const heure = d.toLocaleTimeString("fr-FR", { timeZone: "Indian/Reunion", hour: "2-digit", minute: "2-digit" });
    const quand = jour === aujourdhui ? `à ${heure}` : `le ${jour.slice(0, 5)} à ${heure}`;
    faits[r.equipement_id as string] = [r.nom_tech ? `par ${r.nom_tech}` : "", quand].filter(Boolean).join(" ");
  }
  const { data: bonsSite } = await supabase
    .from("bons_intervention")
    .select("id, numero, pole, equipement_nom, date_intervention, date_debut")
    .eq("site_id", id)
    .in("statut", STATUTS_BI_VALIDES)
    .order("created_at", { ascending: false });

  const typesById: Record<string, TypeEquipement> = {};
  for (const t of (types ?? []) as TypeEquipement[]) typesById[t.id] = t;

  const freqCouranteParEquipement = await freqCouranteCalculeeBatch(
    supabase,
    (equipements ?? []).map((e) => e.id),
  );

  const suivi = await chargerSuiviPieces(supabase, (equipements ?? []).map((e) => e.id));
  const piecesEnCours: Record<string, number> = {};
  for (const [id, sujets] of suivi) {
    const n = nombreEnCours(sujets);
    if (n > 0) piecesEnCours[id] = n;
  }

  return (
    <div>
      <FilAjouter
        maillons={[
          { nom: site.nom, href: `/gmao/clients/groupe/${encodeURIComponent(site.nom)}?horsContrat=${site.hors_contrat ? 1 : 0}` },
          { nom: site.site || "Site sans nom" },
        ]}
      />
      {creneau && (
        <Link
          href={`/planning/mon-planning${passage ? `?vue=semaine&semaine=${passage.date}` : ""}`}
          className="mb-3 inline-flex items-center gap-1.5 rounded-lg bg-white px-3 py-2 text-sm font-semibold text-slate-600 shadow-sm hover:bg-slate-50"
        >
          <ArrowLeft className="h-4 w-4" strokeWidth={2.5} />
          Retour au planning
        </Link>
      )}
      <div className="mb-2 flex flex-wrap items-center justify-end gap-2">
        {isAdmin && (equipements ?? []).length > 0 && (
          <BoutonSupprimer
            action={supprimerEquipementsPourSites.bind(null, [id])}
            confirmation={`Supprime tous les équipements de ce site (${(equipements ?? []).length}) — action irréversible.`}
            redirectTo={`/gmao/clients/${id}/equipements`}
            label="Supprimer tout le parc de ce site"
          />
        )}
        <Link
          href={`/gmao/clients/${id}/equipements/nouveau`}
          className="inline-flex items-center gap-1.5 rounded-lg bg-brand-green px-3 py-1.5 text-sm font-semibold text-white shadow-sm transition hover:bg-brand-green-dark"
        >
          <Plus className="h-4 w-4" strokeWidth={2.5} />
          Ajouter
        </Link>
      </div>
      {isAdmin && (
        <div className="mb-4 flex items-center justify-end gap-2">
          <a
            href={`/gmao/clients/${id}/equipements/export`}
            className="inline-flex items-center gap-1.5 rounded-lg bg-white px-3 py-1.5 text-sm font-semibold text-slate-600 shadow-sm transition hover:bg-slate-50"
            title="Exporter en Excel"
          >
            <Download className="h-4 w-4" strokeWidth={2.25} />
          </a>
          <Link
            href={`/gmao/clients/${id}/equipements/importer`}
            className="inline-flex items-center gap-1.5 rounded-lg bg-white px-3 py-1.5 text-sm font-semibold text-slate-600 shadow-sm transition hover:bg-slate-50"
            title="Importer un fichier"
          >
            <Upload className="h-4 w-4" strokeWidth={2.25} />
          </Link>
        </div>
      )}

      <h1 className="mb-1 text-2xl font-bold tracking-tight text-slate-900">Parc GMAO</h1>
      <p className="mb-5 text-sm text-slate-500">{[site.nom, site.site].filter(Boolean).join(" — ")}</p>

      {(bonsSite ?? []).length > 0 && (
        <details className="group mb-4 rounded-2xl bg-white shadow-sm">
          <summary className="flex cursor-pointer list-none items-center gap-2 px-4 py-3 text-sm font-bold text-slate-900">
            <ClipboardList className="h-4 w-4 text-violet-600" strokeWidth={2} />
            <span className="flex-1">Bons d&apos;intervention du site ({bonsSite!.length})</span>
            <ChevronDown className="h-4 w-4 text-slate-400 transition group-open:rotate-180" />
          </summary>
          <ul className="max-h-80 divide-y divide-slate-100 overflow-y-auto px-4 pb-2">
            {bonsSite!.map((b) => (
              <li key={b.id} className="flex items-center gap-3 py-2.5">
                <div className="min-w-0 flex-1">
                  <Link href={`/bi/${b.id}`} className="text-sm font-semibold text-slate-900 hover:underline">
                    {b.numero}
                  </Link>
                  <p className="text-xs text-slate-500">
                    {[formaterDate(b.date_intervention || b.date_debut), labelPole(b.pole), b.equipement_nom || "Sans équipement"]
                      .filter(Boolean)
                      .join(" — ")}
                  </p>
                </div>
                <LienDocument
                  href={`/bi/${b.id}/pdf`} titre={b.numero || "Bon d'intervention"}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-violet-200 px-3 py-2 text-xs font-semibold text-violet-700 hover:bg-violet-50"
                >
                  <FileText className="h-3.5 w-3.5" strokeWidth={2} />
                  PDF
                </LienDocument>
              </li>
            ))}
          </ul>
        </details>
      )}

      <EquipementsListe
        siteId={id}
        equipements={(equipements ?? []) as Equipement[]}
        typesById={typesById}
        references={(references ?? []) as ReferenceHoraire[]}
        freqCouranteParEquipement={freqCouranteParEquipement}
        siteSousContrat={!site.hors_contrat}
        isAdmin={isAdmin}
        piecesEnCours={piecesEnCours}
        prevus={passage?.equipements}
        faits={faits}
      />
    </div>
  );
}
