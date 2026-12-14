import Link from "next/link";
import { ArrowLeft, ChevronRight, Cog } from "lucide-react";
import { accesSite } from "@/lib/espace-client/session-site";
import { equipementsClient } from "@/lib/espace-client/donnees-parc";
import { Carte, Vide, jourCourt } from "../carte";
import { formaterDate } from "@/lib/format";

export const dynamic = "force-dynamic";

const SANS_GROUPE = "Autres équipements";

export default async function EquipementsClientPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ groupe?: string }>;
}) {
  const { id } = await params;
  const { groupe: groupeChoisi } = await searchParams;
  const { admin, site } = await accesSite(id);
  const equipements = await equipementsClient(admin, site.id);

  const groupes = new Map<string, typeof equipements>();
  for (const e of equipements) groupes.set(e.groupe || SANS_GROUPE, [...(groupes.get(e.groupe || SANS_GROUPE) ?? []), e]);

  const pluriel = (n: number) => `${n} équipement${n > 1 ? "s" : ""}`;
  const titre = `Votre parc — ${pluriel(equipements.length)}`;

  if (equipements.length === 0) {
    return (
      <Carte titre={titre} icone={Cog}>
        <Vide>Aucun équipement enregistré pour ce site.</Vide>
      </Carte>
    );
  }

  const groupeAffiche = groupes.size === 1 ? [...groupes.keys()][0] : groupeChoisi && groupes.has(groupeChoisi) ? groupeChoisi : null;

  if (!groupeAffiche) {
    return (
      <Carte titre={titre} icone={Cog}>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {[...groupes.entries()].map(([groupe, liste]) => {
            const aSurveiller = liste.filter((e) => e.etat && !e.etat.bon).length;
            return (
              <Link
                key={groupe}
                href={`/mon-contrat/sites/${site.id}/equipements?groupe=${encodeURIComponent(groupe)}`}
                className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition hover:border-[#4f9a41] hover:shadow-md"
              >
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#eef6ec] text-[#3d7a32]">
                  <Cog className="h-5 w-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-bold text-slate-800">{groupe}</p>
                  <p className="text-sm text-slate-500">{pluriel(liste.length)}</p>
                  {aSurveiller > 0 && <p className="text-xs font-bold text-red-700">{aSurveiller} à surveiller</p>}
                </div>
                <ChevronRight className="h-4 w-4 shrink-0 text-slate-300" />
              </Link>
            );
          })}
        </div>
      </Carte>
    );
  }

  const liste = groupes.get(groupeAffiche)!;

  return (
    <div className="space-y-4">
      {groupes.size > 1 && (
        <Link href={`/mon-contrat/sites/${site.id}/equipements`} className="inline-flex items-center gap-1 text-sm font-semibold text-slate-500 hover:text-slate-800">
          <ArrowLeft className="h-4 w-4" /> Tous les groupes
        </Link>
      )}
      <Carte titre={groupes.size > 1 ? `${groupeAffiche} — ${pluriel(liste.length)}` : titre} icone={Cog}>
        <div className="divide-y divide-slate-100">
          {liste.map((e) => (
            <Link key={e.id} href={`/mon-contrat/sites/${site.id}/equipements/${e.id}`} className="flex items-center gap-3 py-2.5 hover:bg-slate-50">
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold text-slate-800">{e.nom}</p>
                <p className="truncate text-xs text-slate-500">
                  {[e.famille, e.localisation].filter(Boolean).join(" · ")}
                  {e.historique[0] ? ` · dernière intervention le ${jourCourt(e.historique[0].date)}` : ""}
                </p>
                {e.prochainControle !== undefined && (
                  <p className="text-xs text-slate-500">
                    Contrôle d&apos;étanchéité : {e.prochainControle ? `prochain le ${formaterDate(e.prochainControle)}` : "à programmer"}
                  </p>
                )}
                {e.prochainDesenfumage !== undefined && (
                  <p className="text-xs text-slate-500">
                    Contrôle désenfumage : {e.prochainDesenfumage ? `prochain le ${formaterDate(e.prochainDesenfumage)}` : "à programmer"}
                  </p>
                )}
              </div>
              {e.etat && (
                <span
                  className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-bold ${
                    e.etat.bon ? "bg-[#eef6ec] text-[#3d7a32]" : "bg-red-100 text-red-700"
                  }`}
                >
                  {e.etat.libelle}
                </span>
              )}
              <ChevronRight className="h-4 w-4 shrink-0 text-slate-300" />
            </Link>
          ))}
        </div>
      </Carte>
    </div>
  );
}
