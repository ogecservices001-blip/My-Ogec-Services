import { notFound } from "next/navigation";
import { chargerSuiviPieces, nombreEnCours } from "@/lib/gmao/suivi-pieces";
import Link from "next/link";
import { ArrowLeft, Plus, Upload, Download } from "lucide-react";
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

      <EquipementsListe
        siteId={id}
        equipements={(equipements ?? []) as Equipement[]}
        typesById={typesById}
        references={(references ?? []) as ReferenceHoraire[]}
        freqCouranteParEquipement={freqCouranteParEquipement}
        siteSousContrat={!site.hors_contrat}
        isAdmin={isAdmin}
        piecesEnCours={piecesEnCours}
        prevusIds={passage ? passage.equipements.map((e) => e.id) : undefined}
      />
    </div>
  );
}
