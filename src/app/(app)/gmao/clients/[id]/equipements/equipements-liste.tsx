"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { RepereCerfa } from "@/components/cerfa/repere-cerfa";
import Link from "next/link";
import { ChevronDown, Cog, QrCode, Eye, Play, Clock, CheckCircle2 } from "lucide-react";
import type { Equipement, TypeEquipement, ReferenceHoraire } from "@/lib/gmao/types";
import { concatTypeEquipement, analyserReference } from "@/lib/gmao/suggestion-reference-horaire";
import { sommeHeuresAnnee, calculerHeuresVisite, heuresCumulAnnee, type HeuresAnnee } from "@/lib/gmao/calcul-heures-visite";
import { VisiteChips } from "@/components/gmao/visite-chips";
import { BoutonSupprimer } from "@/components/bouton-supprimer";
import { supprimerEquipement } from "./actions";
import { QrDialog } from "./qr-dialog";

const COULEURS = [
  { bg: "bg-teal-100", text: "text-teal-700" },
  { bg: "bg-indigo-100", text: "text-indigo-700" },
  { bg: "bg-orange-100", text: "text-orange-700" },
  { bg: "bg-purple-100", text: "text-purple-700" },
  { bg: "bg-amber-100", text: "text-amber-700" },
  { bg: "bg-cyan-100", text: "text-cyan-700" },
  { bg: "bg-rose-100", text: "text-rose-700" },
  { bg: "bg-emerald-100", text: "text-emerald-700" },
];

function fmt(h: { heuresTech: number; heuresAssistant: number }): string {
  return `${h.heuresTech}h Tech / ${h.heuresAssistant}h Assistant`;
}

type VuePassage = "jour" | "passage" | "tous";

export function EquipementsListe({
  siteId,
  equipements,
  typesById,
  references,
  freqCouranteParEquipement,
  siteSousContrat,
  isAdmin,
  piecesEnCours = {},
  prevus,
  faits = {},
}: {
  siteId: string;
  equipements: Equipement[];
  typesById: Record<string, TypeEquipement>;
  references: ReferenceHoraire[];
  freqCouranteParEquipement: Map<string, number | null>;
  siteSousContrat: boolean;
  isAdmin: boolean;
  piecesEnCours?: Record<string, number>;
  /// Arrivée depuis un créneau : équipements prévus à ce passage, montrés
  /// en premier, ceux du jour d'abord (undefined hors planning).
  prevus?: { id: string; ceJour: boolean }[];
  faits?: Record<string, string>;
}) {
  const [qrOuvert, setQrOuvert] = useState<Equipement | null>(null);
  const [vueChoisie, setVue] = useState<VuePassage | null>(null);
  const router = useRouter();

  useEffect(() => {
    const minuteur = window.setInterval(() => router.refresh(), 5 * 60 * 1000);
    return () => window.clearInterval(minuteur);
  }, [router]);

  if (equipements.length === 0) {
    return (
      <p className="py-10 text-center text-sm text-slate-500">
        Aucun équipement enregistré pour ce client
      </p>
    );
  }

  const duPassage = new Set((prevus ?? []).map((p) => p.id));
  const duJour = new Set((prevus ?? []).filter((p) => p.ceJour).map((p) => p.id));
  const parVue: Record<VuePassage, Equipement[]> = {
    jour: equipements.filter((e) => duJour.has(e.id)),
    passage: equipements.filter((e) => duPassage.has(e.id)),
    tous: equipements,
  };
  const nbPrevus = parVue.passage.length;
  const boutons: { v: VuePassage; l: string }[] = [
    ...(parVue.jour.length > 0 ? [{ v: "jour" as const, l: `Prévus ce jour (${parVue.jour.length})` }] : []),
    ...(nbPrevus > parVue.jour.length ? [{ v: "passage" as const, l: `Prévus à ce passage (${nbPrevus})` }] : []),
    { v: "tous", l: `Tous les équipements (${equipements.length})` },
  ];
  const vue: VuePassage = nbPrevus === 0 ? "tous" : (boutons.find((b) => b.v === vueChoisie) ?? boutons[0]).v;
  const affiches = parVue[vue];

  const parGroupe = new Map<string, Equipement[]>();
  for (const eq of affiches) {
    const g = eq.groupe.trim() || "Sans groupe";
    const liste = parGroupe.get(g) ?? [];
    liste.push(eq);
    parGroupe.set(g, liste);
  }
  for (const liste of parGroupe.values())
    liste.sort((a, b) => Number(Boolean(faits[a.id])) - Number(Boolean(faits[b.id])) || a.nom.localeCompare(b.nom));
  const groupesTries = [...parGroupe.keys()].sort((a, b) => {
    if (a === "Sans groupe") return 1;
    if (b === "Sans groupe") return -1;
    return a.localeCompare(b);
  });

  const heuresSite = sommeHeuresAnnee(equipements, references, freqCouranteParEquipement, siteSousContrat);

  return (
    <div className="space-y-3">
      {prevus && nbPrevus === 0 && (
        <p className="rounded-xl bg-slate-50 px-4 py-3 text-sm text-slate-600">
          Aucun équipement n&apos;est prévu précisément à ce passage : voici tout le parc du site.
        </p>
      )}
      {nbPrevus > 0 && (
        <div className={`grid gap-1 rounded-xl bg-slate-100 p-1 ${boutons.length === 3 ? "grid-cols-3" : "grid-cols-2"}`}>
          {boutons.map((o) => (
            <button
              key={o.v}
              onClick={() => setVue(o.v)}
              className={`rounded-lg px-2 py-2.5 text-sm font-semibold ${vue === o.v ? "bg-brand-green text-white shadow-sm" : "text-slate-600"}`}
            >
              {o.l}
            </button>
          ))}
        </div>
      )}
      {isAdmin && (heuresSite.prevues.heuresTech > 0 || heuresSite.prevues.heuresAssistant > 0) && (
        <CarteHeures titre="Heures prévues (ce site)" heures={heuresSite} />
      )}

      {groupesTries.map((groupe, i) => (
        <Groupe
          key={`${groupe}|${vue}`}
          nom={groupe}
          couleur={COULEURS[i % COULEURS.length]}
          equipements={parGroupe.get(groupe)!}
          typesById={typesById}
          references={references}
          freqCouranteParEquipement={freqCouranteParEquipement}
          siteSousContrat={siteSousContrat}
          isAdmin={isAdmin}
          siteId={siteId}
          onQr={setQrOuvert}
          piecesEnCours={piecesEnCours}
          faits={faits}
          ouvertParDefaut={groupesTries.length === 1}
        />
      ))}

      {qrOuvert && (
        <QrDialog nom={qrOuvert.nom} codeQr={qrOuvert.code_qr} onClose={() => setQrOuvert(null)} />
      )}
    </div>
  );
}

function CarteHeures({ titre, heures, compact }: { titre: string; heures: HeuresAnnee; compact?: boolean }) {
  if (compact) {
    return (
      <p className="text-xs font-semibold text-teal-700">
        {titre} : {fmt(heures.prevues)}
      </p>
    );
  }
  return (
    <div className="rounded-2xl bg-teal-50 p-4">
      <p className="text-sm font-bold text-teal-800">
        {titre} : {fmt(heures.prevues)}
      </p>
      <p className="mt-1 text-xs text-brand-green-dark">Effectuées : {fmt(heures.effectuees)}</p>
      <p className="text-xs text-orange-700">Restant à faire : {fmt(heures.restantes)}</p>
    </div>
  );
}

function Groupe({
  nom,
  couleur,
  equipements,
  typesById,
  references,
  freqCouranteParEquipement,
  siteSousContrat,
  isAdmin,
  siteId,
  onQr,
  piecesEnCours,
  faits,
  ouvertParDefaut,
}: {
  siteSousContrat: boolean;
  nom: string;
  couleur: { bg: string; text: string };
  equipements: Equipement[];
  typesById: Record<string, TypeEquipement>;
  references: ReferenceHoraire[];
  freqCouranteParEquipement: Map<string, number | null>;
  isAdmin: boolean;
  siteId: string;
  onQr: (eq: Equipement) => void;
  piecesEnCours: Record<string, number>;
  faits: Record<string, string>;
  ouvertParDefaut: boolean;
}) {
  const [ouvert, setOuvert] = useState(ouvertParDefaut);
  const nbFaits = equipements.filter((e) => faits[e.id]).length;
  const toutFait = nbFaits === equipements.length;
  const heuresGroupe = sommeHeuresAnnee(equipements, references, freqCouranteParEquipement, siteSousContrat);

  return (
    <div className="border-t border-slate-100 pt-3 first:border-t-0 first:pt-0">
      <button
        onClick={() => setOuvert((v) => !v)}
        className={`flex w-full items-center gap-3 rounded-xl px-1 py-2 text-left ${toutFait ? "bg-green-50" : ""}`}
      >
        <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${toutFait ? "bg-green-100" : couleur.bg}`}>
          {toutFait ? (
            <CheckCircle2 className="h-5 w-5 text-green-700" strokeWidth={2.25} />
          ) : (
            <Cog className={`h-5 w-5 ${couleur.text}`} strokeWidth={2} />
          )}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-bold text-slate-900">{nom}</span>
          <span className="block text-xs text-slate-500">{equipements.length} équipement(s)</span>
          <span className="mt-1 flex items-center gap-2">
            <span className="h-2 max-w-40 flex-1 overflow-hidden rounded-full bg-slate-200">
              <span
                className={`block h-full rounded-full ${toutFait ? "bg-green-600" : "bg-green-500"}`}
                style={{ width: `${equipements.length ? (nbFaits / equipements.length) * 100 : 0}%` }}
              />
            </span>
            <span className={`text-xs font-bold ${toutFait ? "text-green-700" : "text-slate-700"}`}>
              {nbFaits} / {equipements.length} faits
            </span>
          </span>
          {isAdmin && (heuresGroupe.prevues.heuresTech > 0 || heuresGroupe.prevues.heuresAssistant > 0) && (
            <CarteHeures titre="Heures prévues" heures={heuresGroupe} compact />
          )}
        </span>
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-slate-300 bg-white shadow-sm">
          <ChevronDown className={`h-6 w-6 text-slate-800 transition ${ouvert ? "rotate-180" : ""}`} strokeWidth={2.5} />
        </span>
      </button>
      {ouvert && (
        <div className="space-y-2 px-4 pb-4">
          {equipements.map((eq) => (
            <CarteEquipement
              key={eq.id}
              eq={eq}
              type={typesById[eq.type_equipement_id]}
              references={references}
              freqCourante={freqCouranteParEquipement.get(eq.id) ?? null}
              isAdmin={isAdmin}
              siteId={siteId}
              onQr={onQr}
              nbPieces={piecesEnCours[eq.id] ?? 0}
              fait={faits[eq.id]}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function CarteEquipement({
  eq,
  type,
  references,
  freqCourante,
  isAdmin,
  siteId,
  onQr,
  nbPieces,
  fait,
}: {
  eq: Equipement;
  type: TypeEquipement | undefined;
  references: ReferenceHoraire[];
  freqCourante: number | null;
  isAdmin: boolean;
  siteId: string;
  onQr: (eq: Equipement) => void;
  nbPieces: number;
  fait?: string;
}) {
  const sousTitre = [type?.code ?? "Famille inconnue", eq.numero_equipement, eq.localisation]
    .filter((s) => s)
    .join(" — ");
  const typeConcat = concatTypeEquipement(eq.champs_en_tete);

  const freqBrut = eq.champs_en_tete.freqEntretienAnnuelle;
  const freqAnnuelle = typeof freqBrut === "string" ? parseInt(freqBrut, 10) : NaN;
  const resultatReference = analyserReference(eq.champs_en_tete, references);

  return (
    <div
      className={`rounded-xl border p-3 ${
        fait
          ? "border-green-300 bg-green-50"
          : eq.hors_contrat
            ? "border-orange-300 bg-orange-50/40"
            : "border-slate-200/80 bg-slate-50/50"
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <p className="truncate text-sm font-semibold text-slate-900">{eq.nom}</p>
            {nbPieces > 0 && (
              <span className="shrink-0 rounded-full bg-orange-100 px-2 py-0.5 text-[10px] font-bold text-orange-700">
                🔧 {nbPieces} pièce{nbPieces > 1 ? "s" : ""} en attente
              </span>
            )}
            {eq.hors_contrat && (
              <span className="shrink-0 rounded-full bg-orange-100 px-2 py-0.5 text-[10px] font-bold text-orange-700">
                Hors contrat
              </span>
            )}
          </div>
          {fait && (
            <p className="mt-1 flex items-center gap-1 text-sm font-bold text-green-700">
              <CheckCircle2 className="h-4 w-4" strokeWidth={2.25} />
              Fait {fait}
            </p>
          )}
          {sousTitre && <p className="mt-0.5 text-sm font-bold text-slate-700">{sousTitre}</p>}
          {typeConcat && <p className="text-xs text-slate-400">{typeConcat}</p>}
          <RepereCerfa typeEquipementId={eq.type_equipement_id} champs={eq.champs_en_tete} compact />

          {isAdmin && resultatReference.horsCatalogue && (
            <p className="mt-1 text-[11px] font-semibold text-orange-700">
              Puissance &quot;{typeof eq.champs_en_tete.typeEquipement3 === "string" ? eq.champs_en_tete.typeEquipement3 : ""}
              &quot; hors catalogue — heures non calculées
            </p>
          )}

          {resultatReference.reference && Number.isFinite(freqAnnuelle) && freqCourante !== null && (
            <div className="mt-1.5">
              {(() => {
                const heures = calculerHeuresVisite(freqAnnuelle, freqCourante, resultatReference.reference);
                return isAdmin && heures ? (
                  <p className="flex items-center gap-1 text-[11px] font-semibold text-teal-700">
                    <Clock className="h-3 w-3" strokeWidth={2} />
                    Prochaine visite : {fmt(heures)}
                  </p>
                ) : null;
              })()}
              <p className="mt-0.5 text-[11px] text-slate-500">
                {freqAnnuelle} visite{freqAnnuelle > 1 ? "s" : ""}/an
                {(() => {
                  const cumul = heuresCumulAnnee(freqAnnuelle, resultatReference.reference);
                  return isAdmin && cumul ? ` — ${fmt(cumul)}/an` : "";
                })()}
              </p>
              <div className="mt-1">
                <VisiteChips freqAnnuelle={freqAnnuelle} freqCourante={freqCourante} />
              </div>
            </div>
          )}
        </div>
        <button
          onClick={() => onQr(eq)}
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          title="QR code équipement"
        >
          <QrCode className="h-3.5 w-3.5" strokeWidth={2} />
        </button>
      </div>

      {eq.remarque_technicien && (
        <div className="mt-2 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-2 text-xs text-amber-800">
          {eq.remarque_technicien}
        </div>
      )}

      {eq.remarques_techniciens && (
        <div className="mt-2 rounded-lg border border-teal-200 bg-teal-50 px-2.5 py-2 text-xs text-teal-900">
          <span className="font-semibold">Remarques techniciens : </span>
          {eq.remarques_techniciens}
        </div>
      )}

      {eq.informations_internes && (
        <div className="mt-2 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs text-slate-600">
          <span className="font-semibold">Infos internes : </span>
          {eq.informations_internes}
        </div>
      )}

      <div className="mt-2 flex gap-2">
        <Link
          href={`/gmao/clients/${siteId}/equipements/${eq.id}`}
          className="flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50"
        >
          <Eye className="h-3.5 w-3.5" strokeWidth={2} />
          Visualiser
        </Link>
        {fait ? (
          <Link
            href={`/gmao/clients/${siteId}/equipements/${eq.id}/releves`}
            className="flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-green-300 bg-white px-2 py-1.5 text-xs font-semibold text-green-700 hover:bg-green-50"
          >
            <CheckCircle2 className="h-3.5 w-3.5" strokeWidth={2} />
            Voir la fiche
          </Link>
        ) : type && (
          <Link
            href={`/gmao/clients/${siteId}/equipements/${eq.id}/releve/nouveau`}
            className="flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-brand-green/30 bg-green-50 px-2 py-1.5 text-xs font-semibold text-brand-green-dark hover:bg-green-100"
          >
            <Play className="h-3.5 w-3.5" strokeWidth={2} />
            Démarrer entretien
          </Link>
        )}
      </div>

      {isAdmin && (
        <div className="mt-2">
          <BoutonSupprimer
            action={supprimerEquipement.bind(null, eq.id, siteId)}
            confirmation={`Supprimer l'équipement "${eq.nom}" ?`}
            redirectTo={`/gmao/clients/${siteId}/equipements`}
            label="Supprimer"
          />
        </div>
      )}
    </div>
  );
}
