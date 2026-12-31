import { nombreHeures } from "@/lib/format";
import { notFound } from "next/navigation";
import { ReserveTechnicien } from "@/components/gmao/reserve-technicien";
import { peutIntervenir } from "@/lib/gmao/realisation";
import { chargerDepannagesEquipements, ilYaDouzeMois } from "@/lib/gmao/recurrence-depannages";
import { RepereCerfa } from "@/components/cerfa/repere-cerfa";
import { chargerSuiviPieces } from "@/lib/gmao/suivi-pieces";
import { SuiviPieces } from "@/components/gmao/suivi-pieces";
import Link from "next/link";
import { Clock } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { FilAjouter } from "@/components/fil-extra-context";
import type { Equipement, TypeEquipement, ChampListeLigne } from "@/lib/gmao/types";
import { concatTypeEquipement, analyserReference } from "@/lib/gmao/suggestion-reference-horaire";
import { calculerHeuresVisite, heuresCumulAnnee } from "@/lib/gmao/calcul-heures-visite";
import { freqCouranteCalculee } from "@/lib/gmao/releve-service";
import { chargerDevisEnCoursParEquipement } from "@/lib/devis/en-cours";
import { chargerBonsInterventionParEquipement } from "@/lib/bi/bons-par-equipement";
import { ETATS_EQUIPEMENT } from "@/lib/bi/format";
import { StatutBadge } from "@/components/bi/statut-badge";
import { getCurrentProfile } from "@/lib/profile";
import { ValiderBouton } from "./valider-bouton";
import { ContratBouton } from "./contrat-bouton";
import { RemarquesTechniciens } from "./remarques-techniciens";

export default async function VisualiserEquipementPage({
  params,
}: {
  params: Promise<{ id: string; equipementId: string }>;
}) {
  const { id, equipementId } = await params;
  const supabase = await createClient();
  const profile = await getCurrentProfile();
  const isAdmin = profile?.role === "admin";

  const [{ data: site }, { data: eqData }, { data: references }] = await Promise.all([
    supabase.from("sites_view").select("id, nom, site, hors_contrat").eq("id", id).single(),
    supabase.from("equipements").select("*").eq("id", equipementId).eq("site_id", id).single(),
    supabase.from("references_horaires").select("*"),
  ]);
  if (!site || !eqData) notFound();
  if (!peutIntervenir(profile, (eqData as Equipement).type_equipement_id)) return <ReserveTechnicien siteId={id} nom={(eqData as Equipement).nom} />;
  const eq = eqData as Equipement;

  const { data: typeData } = await supabase
    .from("types_equipement")
    .select("*")
    .eq("id", eq.type_equipement_id)
    .single();
  if (!typeData) notFound();
  const type = typeData as TypeEquipement;

  const c = eq.champs_en_tete;
  const typeConcat = concatTypeEquipement(c);
  const freqEntretienAnnuelle = typeof c.freqEntretienAnnuelle === "string" ? c.freqEntretienAnnuelle : "";
  const freqAnnuelleNum = parseInt(freqEntretienAnnuelle, 10);

  const resultatReference = analyserReference(c, references ?? []);
  const freqCourante = await freqCouranteCalculee(supabase, equipementId);
  const depuis = ilYaDouzeMois();
  const depannages12Mois = isAdmin
    ? (await chargerDepannagesEquipements(supabase, id)).filter((d) => d.equipementId === equipementId && d.date >= depuis).length
    : 0;
  const [devisEnCours, { data: depannagesOuverts }, bonsIntervention, suiviPieces] = await Promise.all([
    chargerDevisEnCoursParEquipement().then((parEquipement) => parEquipement[equipementId] ?? []),
    supabase
      .from("demandes_depannage")
      .select("id, numero, message")
      .or(`equipement_id.eq.${equipementId},equipements_supplementaires.cs.{${equipementId}}`)
      .neq("statut", "traitee")
      .order("date_creation", { ascending: false }),
    chargerBonsInterventionParEquipement(equipementId),
    chargerSuiviPieces(supabase, [equipementId]).then((m) => m.get(equipementId) ?? []),
  ]);
  // Les heures ne sont montrées qu'au bureau.
  const cumul =
    isAdmin && resultatReference.reference && Number.isFinite(freqAnnuelleNum)
      ? heuresCumulAnnee(freqAnnuelleNum, resultatReference.reference)
      : null;
  const heuresProchaineVisite =
    isAdmin && resultatReference.reference && Number.isFinite(freqAnnuelleNum) && freqCourante !== null
      ? calculerHeuresVisite(freqAnnuelleNum, freqCourante, resultatReference.reference)
      : null;

  const champsRenseignes = type.champs_en_tete_supplementaires
    // freqEntretienAnnuelle est déjà affichée juste au-dessus (à côté de
    // Cumul annuel/Prochaine visite) — éviter de la montrer deux fois.
    .filter((champ) => champ.cle !== "freqEntretienAnnuelle")
    .filter((champ) => typeof c[champ.cle] === "string" && (c[champ.cle] as string).trim().length > 0)
    .map((champ) => [champ.unite ? `${champ.label} (${champ.unite})` : champ.label, c[champ.cle] as string] as const);

  return (
    <div>
      <FilAjouter
        maillons={[
          { nom: site.nom, href: `/gmao/clients/groupe/${encodeURIComponent(site.nom)}?horsContrat=${site.hors_contrat ? 1 : 0}` },
          { nom: site.site || "Site sans nom", href: `/gmao/clients/${id}/equipements` },
          { nom: eq.nom },
        ]}
      />
      {eq.a_valider && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3">
          <p className="text-sm font-semibold text-amber-800">
            Équipement ajouté sur le terrain, pas encore validé par le bureau.
          </p>
          {isAdmin && (
            <div className="flex items-center gap-2">
              <Link
                href={`/gmao/clients/${id}/equipements/${equipementId}/modifier`}
                className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-sm font-semibold text-amber-800 shadow-sm transition hover:bg-amber-50"
              >
                Corriger avant validation
              </Link>
              <ValiderBouton id={equipementId} siteId={id} />
            </div>
          )}
        </div>
      )}
      {eq.hors_contrat && !site.hors_contrat && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-orange-200 bg-orange-50 px-4 py-3">
          <p className="text-sm font-semibold text-orange-800">
            Équipement hors contrat — ses heures ne comptent pas dans le contrat, un entretien est à facturer.
          </p>
          {isAdmin && <ContratBouton id={equipementId} siteId={id} horsContrat />}
        </div>
      )}
      <div className="mb-4 flex items-center justify-end gap-2">
        {isAdmin && !eq.hors_contrat && !site.hors_contrat && <ContratBouton id={equipementId} siteId={id} horsContrat={false} />}
        {isAdmin && (
          <Link
            href={`/gmao/clients/${id}/equipements/${equipementId}/modifier`}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-sm font-semibold text-slate-700 shadow-sm transition hover:bg-slate-100"
          >
            Modifier
          </Link>
        )}
        {profile?.role === "technicien" && (
          <Link
            href={`/gmao/clients/${id}/equipements/${equipementId}/infos`}
            className="inline-flex items-center gap-1.5 rounded-lg bg-brand-green px-3 py-1.5 text-sm font-semibold text-white shadow-sm transition hover:bg-brand-green-dark"
          >
            Modifier les informations
          </Link>
        )}
        <Link
          href={`/gmao/clients/${id}/equipements/${equipementId}/releves`}
          className="inline-flex items-center gap-1.5 rounded-lg border border-sky-200 bg-sky-50 px-3 py-1.5 text-sm font-semibold text-sky-700 shadow-sm transition hover:bg-sky-100"
        >
          <Clock className="h-4 w-4" strokeWidth={2.25} />
          Historique des visites
        </Link>
      </div>

      <div className="mb-5">
        <p className="text-sm font-semibold text-slate-500">{type.code} — {type.nom}</p>
        <h1 className="text-xl font-bold text-slate-900">{eq.nom}</h1>
        <p className="text-sm text-slate-500">
          {[eq.groupe && `Groupe : ${eq.groupe}`, [eq.numero_equipement, eq.localisation].filter(Boolean).join(" — ")]
            .filter(Boolean)
            .join(" · ")}
        </p>
        {typeConcat && <p className="mt-1 text-sm font-semibold text-brand-green-dark">{typeConcat}</p>}
      </div>

      <div className="mb-5 empty:hidden">
        <RepereCerfa typeEquipementId={eq.type_equipement_id} champs={c} equipementId={eq.id} avecBouton />
      </div>

      <SuiviPieces sujets={suiviPieces} isAdmin={isAdmin} />

      {depannages12Mois > 0 && (
        <p
          className={`mb-3 inline-flex rounded-full px-3 py-1 text-xs font-bold ${
            depannages12Mois >= 2 ? "bg-red-100 text-red-700" : "bg-slate-100 text-slate-600"
          }`}
        >
          {depannages12Mois} dépannage{depannages12Mois > 1 ? "s" : ""} en 12 mois
        </p>
      )}

      {((depannagesOuverts ?? []).length > 0 || bonsIntervention.length > 0) && (
        <div className="mb-5 space-y-1.5 border-t border-slate-100 pt-3">
          {(depannagesOuverts ?? []).map((d) => (
            <p key={`dep-${d.id}`} className="text-sm font-semibold text-blue-700">
              N°{d.numero} — {d.message}
            </p>
          ))}
          {bonsIntervention.map((b, i) => (
            <div key={`bi-${i}`} className="text-sm font-semibold text-violet-700">
              <p className="flex flex-wrap items-center gap-1.5">
                {b.numero}
                <StatutBadge statut={b.statut} />
                {b.etat_equipement
                  // "Devis à établir" disparaît dès qu'un vrai devis existe pour
                  // cet équipement (déjà listé juste au-dessus) — inutile de
                  // garder l'étiquette, le devis réel fait foi.
                  .filter((e) => e !== "devis_a_etablir" || devisEnCours.length === 0)
                  .map((e) => (
                    <span key={e} className="rounded-full bg-red-100 px-2 py-0.5 text-[11px] font-bold text-red-700">
                      {ETATS_EQUIPEMENT[e] ?? e}
                    </span>
                  ))}
              </p>
              <p className="font-normal text-violet-900">{b.compte_rendu || "—"}</p>
            </div>
          ))}
        </div>
      )}

      <div className="border-t border-slate-100 pt-1">
        {champsRenseignes.length === 0 && !freqEntretienAnnuelle ? (
          <p className="px-4 py-4 text-sm text-slate-400">Aucune information renseignée</p>
        ) : (
          <dl>
            {freqEntretienAnnuelle && (
              <div className="flex items-baseline gap-2 border-b border-slate-50 px-4 py-2.5">
                <dt className="w-60 shrink-0 text-[13px] text-slate-500">Fréquence entretien annuelle</dt>
                <dd className="text-sm font-semibold text-slate-900">{freqEntretienAnnuelle}</dd>
              </div>
            )}
            {cumul && (
              <div className="flex items-baseline gap-2 border-t border-slate-50 px-4 py-2.5">
                <dt className="w-60 shrink-0 text-[13px] text-slate-500">Cumul annuel</dt>
                <dd className="text-sm font-semibold text-slate-900">
                  {nombreHeures(cumul.heuresTech)}h Tech / {nombreHeures(cumul.heuresAssistant)}h Assistant
                </dd>
              </div>
            )}
            {heuresProchaineVisite && (
              <div className="flex items-baseline gap-2 border-t border-slate-50 px-4 py-2.5">
                <dt className="w-60 shrink-0 text-[13px] text-slate-500">Dont prochaine visite</dt>
                <dd className="text-sm font-semibold text-slate-900">
                  {nombreHeures(heuresProchaineVisite.heuresTech)}h Tech / {nombreHeures(heuresProchaineVisite.heuresAssistant)}h Assistant
                </dd>
              </div>
            )}
            {resultatReference.reference && (
              <div className="flex items-baseline gap-2 border-t border-slate-50 px-4 py-2.5">
                <dt className="w-60 shrink-0 text-[13px] text-slate-500">Référence catalogue</dt>
                <dd className="text-sm font-semibold text-slate-900">{resultatReference.reference.designation}</dd>
              </div>
            )}
            {isAdmin && resultatReference.horsCatalogue && (
              <div className="flex items-baseline gap-2 border-t border-slate-50 px-4 py-2.5">
                <dt className="w-60 shrink-0 text-[13px] text-slate-500">Heures prévues</dt>
                <dd className="text-sm font-semibold text-orange-700">
                  Puissance &quot;{typeof c.typeEquipement3 === "string" ? c.typeEquipement3 : ""}&quot; hors
                  catalogue — à ajouter aux Heures de référence
                </dd>
              </div>
            )}
            {champsRenseignes.map(([label, valeur], i) => (
              <div
                key={label}
                className={`flex items-baseline gap-2 px-4 py-2.5 ${
                  i > 0 || freqEntretienAnnuelle || cumul || heuresProchaineVisite || resultatReference.reference
                    ? "border-t border-slate-50"
                    : ""
                }`}
              >
                <dt className="w-60 shrink-0 text-[13px] text-slate-500">{label}</dt>
                <dd className="text-sm font-semibold text-slate-900">{valeur}</dd>
              </div>
            ))}
          </dl>
        )}
      </div>

      {(eq.remarque_technicien || eq.informations_internes || eq.remarques_techniciens || profile?.role === "admin" || profile?.role === "technicien") && (
        <div className="mt-3 space-y-2 border-t border-slate-100 pt-3">
          {(profile?.role === "admin" || profile?.role === "technicien") ? (
            <RemarquesTechniciens equipementId={eq.id} siteId={eq.site_id} texte={eq.remarques_techniciens} />
          ) : (
            eq.remarques_techniciens && (
              <p className="text-sm text-slate-700">
                <span className="font-bold uppercase tracking-wide text-teal-700">Remarques techniciens : </span>
                <span className="whitespace-pre-line">{eq.remarques_techniciens}</span>
              </p>
            )
          )}
          {eq.remarque_technicien && (
            <p className="text-sm text-slate-700">
              <span className="font-bold uppercase tracking-wide text-amber-600">Notes de suivi (automatiques) : </span>
              <span className="whitespace-pre-line">{eq.remarque_technicien}</span>
            </p>
          )}
          {eq.informations_internes && (
            <p className="text-sm text-slate-700">
              <span className="font-bold uppercase tracking-wide text-slate-500">Informations internes : </span>
              {eq.informations_internes}
            </p>
          )}
        </div>
      )}

      {type.champs_listes.map((def) => {
        const lignes = Array.isArray(c[def.cle]) ? (c[def.cle] as ChampListeLigne[]) : [];
        if (lignes.length === 0) return null;
        return (
          <div key={def.cle} className="mt-3 border-t border-slate-100 pt-3">
            <p className="mb-2 text-sm font-bold text-slate-900">{def.label}</p>
            <div className="space-y-1">
              {lignes.map((ligne, i) => (
                <p key={i} className="text-xs text-slate-600">
                  {def.sousChamps
                    .map((sc) => {
                      const v = ligne[sc.cle];
                      if (!v) return null;
                      return `${sc.label} : ${v}${sc.unite ? ` ${sc.unite}` : ""}`;
                    })
                    .filter(Boolean)
                    .join("  —  ")}
                </p>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}
