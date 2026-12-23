"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CalendarDays, ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { CreneauCarte } from "./creneau-carte";
import { DepannageCarte } from "./depannage-carte";
import type { DepannagePlanning } from "@/lib/planning/depannages";
import { CreneauDetail } from "./creneau-detail";
import { NouveauCreneauForm, type CreneauAModifier } from "./nouveau-creneau-form";
import { FenetreDeplacement, type Deplacement } from "./deplacement-creneau";
import { ajouterJours, formaterJourCourt, lundiDeLaSemaine } from "@/lib/planning/dates";
import { deplacerDepannage, type PosteHorsClientOption } from "./actions";
import type { DevisARealiser } from "@/app/(app)/bi/nouveau/actions";
import { memoriserFiltre, type Filtre } from "@/lib/planning/filtre-equipe";

type SiteOption = { id: string; nom: string; site: string; hors_contrat: boolean; technicien_requis?: boolean };
type TechnicienOption = { id: string; name: string; qualite?: string };

const FILTRES: { cle: Filtre; libelle: string; actif: string; inactif: string }[] = [
  { cle: "tous", libelle: "Tous", actif: "bg-slate-700 text-white", inactif: "bg-slate-100 text-slate-700 hover:bg-slate-200" },
  { cle: "entretien", libelle: "Entretien", actif: "bg-green-600 text-white", inactif: "bg-green-50 text-green-700 hover:bg-green-100" },
  { cle: "travaux", libelle: "Travaux", actif: "bg-orange-500 text-white", inactif: "bg-orange-50 text-orange-700 hover:bg-orange-100" },
  { cle: "depannage", libelle: "Dépannage", actif: "bg-red-600 text-white", inactif: "bg-red-50 text-red-700 hover:bg-red-100" },
];



function equipeDe(qualite: string | undefined): Filtre | null {
  const q = (qualite ?? "").toLowerCase();
  if (q.includes("assistant")) return "entretien";
  if (q.includes("monteur")) return "travaux";
  if (q.includes("technicien")) return "depannage";
  return null;
}

function typeDuCreneau(c: { poste_hors_client_id: string | null; devis_id: string | null }): "absence" | "travaux" | "entretien" {
  if (c.poste_hors_client_id) return "absence";
  return c.devis_id ? "travaux" : "entretien";
}
type CreneauComplet = CreneauAModifier;

const JOURS = ["Lundi", "Mardi", "Mercredi", "Jeudi", "Vendredi"];

/// Une couleur par technicien (en-tête de colonne + liseré de la
/// colonne), pour repérer son planning d'un coup d'œil dans la grille —
/// même palette tournante qu'ailleurs dans l'app (ex. équipements GMAO).
const COULEURS = [
  { bg: "bg-teal-100", text: "text-teal-700", bordure: "border-t-teal-400" },
  { bg: "bg-indigo-100", text: "text-indigo-700", bordure: "border-t-indigo-400" },
  { bg: "bg-orange-100", text: "text-orange-700", bordure: "border-t-orange-400" },
  { bg: "bg-purple-100", text: "text-purple-700", bordure: "border-t-purple-400" },
  { bg: "bg-pink-100", text: "text-pink-700", bordure: "border-t-pink-400" },
  { bg: "bg-cyan-100", text: "text-cyan-700", bordure: "border-t-cyan-400" },
  { bg: "bg-rose-100", text: "text-rose-700", bordure: "border-t-rose-400" },
  { bg: "bg-emerald-100", text: "text-emerald-700", bordure: "border-t-emerald-400" },
  { bg: "bg-amber-100", text: "text-amber-700", bordure: "border-t-amber-400" },
  { bg: "bg-sky-100", text: "text-sky-700", bordure: "border-t-sky-400" },
  { bg: "bg-fuchsia-100", text: "text-fuchsia-700", bordure: "border-t-fuchsia-400" },
];

export function GrilleSemaine({
  lundiSemaine,
  sites,
  techniciens,
  postesHorsClient,
  devisARealiser,
  joursFeries,
  creneaux,
  creneauOuvertId,
  lectureSeule = false,
  prefixeLien = "/planning?semaine=",
  devisAPlanifier = null,
  devisDemandeIntrouvable = false,
  depannages = [],
  visiteAPlanifier = null,
  avecFiltres = false,
  filtreInitial = "tous",
  horaires = null,
}: {
  lundiSemaine: string;
  sites: SiteOption[];
  techniciens: TechnicienOption[];
  postesHorsClient: PosteHorsClientOption[];
  devisARealiser: DevisARealiser[];
  joursFeries: string[];
  creneaux: CreneauComplet[];
  creneauOuvertId?: string;
  lectureSeule?: boolean;
  prefixeLien?: string;
  devisAPlanifier?: DevisARealiser | null;
  devisDemandeIntrouvable?: boolean;
  depannages?: DepannagePlanning[];
  visiteAPlanifier?: { siteId: string; numero: number; total: number; annee: number } | null;
  avecFiltres?: boolean;
  filtreInitial?: Filtre;
  horaires?: number[] | null;
}) {
  const router = useRouter();
  const [filtre, setFiltre] = useState<Filtre>(avecFiltres && !devisAPlanifier ? filtreInitial : "tous");
  function choisirFiltre(f: Filtre) {
    setFiltre(f);
    memoriserFiltre(f);
  }
  const [formulaire, setFormulaire] = useState<{ date: string; technicienId?: string; creneau?: CreneauComplet } | null>(null);
  const [jourMobile, setJourMobile] = useState(() => {
    const ouvert = creneaux.find((c) => c.id === creneauOuvertId)?.date;
    const auj = new Intl.DateTimeFormat("en-CA", { timeZone: "Indian/Reunion" }).format(new Date());
    return ouvert ?? (auj >= lundiSemaine && auj <= ajouterJours(lundiSemaine, 4) ? auj : lundiSemaine);
  });
  const [detail, setDetail] = useState<CreneauComplet | null>(() => creneaux.find((c) => c.id === creneauOuvertId) ?? null);

  function voirCreneau(id: string, date: string) {
    setFormulaire(null);
    const c = creneaux.find((x) => x.id === id);
    if (c) setDetail(c);
    else router.push(`/planning?semaine=${lundiDeLaSemaine(date)}&creneau=${id}`);
  }
  const inputDateRef = useRef<HTMLInputElement>(null);
  const glisse = useRef<{ creneauId: string; source: string } | null>(null);
  const glisseDepannage = useRef<{ depannage: DepannagePlanning; source: string } | null>(null);
  const [deplacementDepannage, setDeplacementDepannage] = useState<{
    depannage: DepannagePlanning;
    source: string;
    date: string;
    cible: string;
  } | null>(null);
  const [envoiDepannage, setEnvoiDepannage] = useState(false);
  const [erreurDepannage, setErreurDepannage] = useState<string | null>(null);
  const [survol, setSurvol] = useState<string | null>(null);
  const [deplacement, setDeplacement] = useState<Deplacement | null>(null);
  const deplacementReussi = useRef(false);

  function changerDate(c: CreneauComplet, date: string) {
    const tech = c.techniciens?.[0];
    if (!tech) return;
    setDetail(null);
    deplacementReussi.current = false;
    setDeplacement({ creneauId: c.id, titre: `${c.client_nom} — ${c.site}`, source: tech.id, date, cible: tech.id });
  }

  function fermerDeplacement() {
    const d = deplacement;
    setDeplacement(null);
    if (d && deplacementReussi.current && lundiDeLaSemaine(d.date) !== lundiSemaine) {
      router.push(`${prefixeLien}${lundiDeLaSemaine(d.date)}`);
    }
    deplacementReussi.current = false;
  }

  function deposer(date: string, technicienId: string) {
    setSurvol(null);
    const gd = glisseDepannage.current;
    glisseDepannage.current = null;
    if (gd) {
      if (gd.depannage.date === date && gd.source === technicienId) return;
      setErreurDepannage(null);
      setDeplacementDepannage({ depannage: gd.depannage, source: gd.source, date, cible: technicienId });
      return;
    }
    const g = glisse.current;
    glisse.current = null;
    if (!g) return;
    const c = creneaux.find((x) => x.id === g.creneauId);
    if (!c) return;
    if (c.date === date && g.source === technicienId) return;
    if (g.source !== technicienId && c.techniciens?.some((t) => t.id === technicienId) && c.date === date) return;
    deplacementReussi.current = false;
    setDeplacement({
      creneauId: c.id,
      titre: `${c.client_nom} — ${c.site}`,
      source: g.source,
      date,
      cible: technicienId,
      nomCible: techniciens.find((t) => t.id === technicienId)?.name ?? "",
    });
  }
  const [devisPlanifie, setDevisPlanifie] = useState(false);

  function fermerFormulaire() {
    setFormulaire(null);
    if (devisAPlanifier && devisPlanifie) router.replace(`/planning?semaine=${lundiSemaine}`);
  }

  const joursSemaine = JOURS.map((nom, i) => ({ nom, date: ajouterJours(lundiSemaine, i) }));
  const semainePrecedente = ajouterJours(lundiSemaine, -7);
  const semaineSuivante = ajouterJours(lundiSemaine, 7);

  function ouvrirCalendrier() {
    const input = inputDateRef.current;
    if (!input) return;
    const avecShowPicker = input as HTMLInputElement & { showPicker?: () => void };
    if (avecShowPicker.showPicker) avecShowPicker.showPicker();
    else input.focus();
  }

  function allerALaSemaineDe(dateChoisie: string) {
    if (!dateChoisie) return;
    router.push(`${prefixeLien}${lundiDeLaSemaine(dateChoisie)}`);
  }

  const creneauVisible = (c: CreneauComplet) => {
    if (filtre === "tous") return true;
    const type = typeDuCreneau(c);
    return type === "absence" || type === filtre;
  };
  const depannagesVisibles = filtre === "tous" || filtre === "depannage" ? depannages : [];

  function creneauxDuJourEtTechnicien(date: string, technicienId: string): CreneauComplet[] {
    return creneaux.filter((c) => c.date === date && c.techniciens?.some((t) => t.id === technicienId) && creneauVisible(c));
  }

  const techniciensVisibles =
    filtre === "tous"
      ? techniciens
      : techniciens.filter(
          (t) =>
            equipeDe(t.qualite) === filtre ||
            (filtre === "depannage"
              ? depannages.some((d) => d.technicienIds.includes(t.id))
              : creneaux.some((c) => typeDuCreneau(c) === filtre && c.techniciens?.some((x) => x.id === t.id))),
        );
  function chargeSemaine(technicienId: string) {
    const dates = joursSemaine.map((j) => j.date);
    let absences = 0;
    let autres = 0;
    for (const c of creneaux) {
      if (!dates.includes(c.date) || !c.techniciens?.some((t) => t.id === technicienId)) continue;
      const h = Number(c.heures_prevues) || 0;
      if (typeDuCreneau(c) === "absence") absences += h;
      else autres += h;
    }
    const depannage = depannages
      .filter((d) => dates.includes(d.date) && d.technicienIds.includes(technicienId))
      .reduce((t, d) => t + (d.heures ?? 0), 0);
    const reference = horaires
      ? joursSemaine.reduce((t, j, i) => t + (joursFeries.includes(j.date) ? 0 : (horaires[i] ?? 0)), 0)
      : null;
    return { total: absences + autres + depannage, absences, depannage, reference };
  }
  const formaterHeures = (h: number) => `${Math.round(h * 100) / 100}`.replace(".", ",");

  const couleurDe = (t: TechnicienOption) => COULEURS[techniciens.indexOf(t) % COULEURS.length];

  return (
    <div>
      {devisAPlanifier && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-brand-green/40 bg-brand-green/10 px-4 py-3">
          <p className="text-sm text-slate-800">
            <span className="font-bold">À planifier : devis {devisAPlanifier.numero || "(sans référence)"}</span> — {devisAPlanifier.client_nom} —{" "}
            {devisAPlanifier.client_site}. Clique sur un <strong>+</strong> du jour et du technicien voulus.
          </p>
          <Link
            href={`/planning?semaine=${lundiSemaine}`}
            className="rounded-lg bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 shadow-sm hover:bg-slate-50"
          >
            Annuler
          </Link>
        </div>
      )}
      {visiteAPlanifier && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-teal-300 bg-teal-50 px-4 py-3">
          <p className="text-sm text-slate-800">
            <span className="font-bold">
              À planifier : visite {visiteAPlanifier.numero} de {visiteAPlanifier.total} — {visiteAPlanifier.annee}
            </span>{" "}
            — {(() => {
              const s = sites.find((x) => x.id === visiteAPlanifier.siteId);
              return s ? `${s.nom} — ${s.site}` : "";
            })()}
            . Clique sur un <strong>+</strong> du jour et du technicien voulus.
          </p>
          <Link
            href="/planning/visites-a-planifier"
            className="rounded-lg bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 shadow-sm hover:bg-slate-50"
          >
            Retour à la liste
          </Link>
        </div>
      )}
      {devisDemandeIntrouvable && (
        <p className="mb-4 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-800">
          Ce devis n&apos;est pas (ou plus) à réaliser : pas commandé, annulé ou déjà réalisé.
        </p>
      )}
      <div className="mb-4 flex items-center justify-between">
        <Link
          href={`${prefixeLien}${semainePrecedente}`}
          aria-label="Semaine précédente"
          className="inline-flex items-center gap-1.5 rounded-lg bg-white px-3 py-1.5 text-sm font-semibold text-slate-600 shadow-sm hover:bg-slate-50"
        >
          <ChevronLeft className="h-4 w-4" strokeWidth={2.5} />
          <span className="hidden md:inline">Semaine précédente</span>
        </Link>
        <div className="relative flex items-center gap-2">
          <p className="text-sm font-semibold text-slate-700">
            {formaterJourCourt(joursSemaine[0].date)} — {formaterJourCourt(joursSemaine[4].date)}
          </p>
          <button
            onClick={ouvrirCalendrier}
            title="Choisir une date"
            className="flex h-8 w-8 items-center justify-center rounded-lg bg-white text-slate-500 shadow-sm hover:bg-slate-50"
          >
            <CalendarDays className="h-4 w-4" strokeWidth={2.25} />
          </button>
          <input
            ref={inputDateRef}
            type="date"
            defaultValue={lundiSemaine}
            onChange={(e) => allerALaSemaineDe(e.target.value)}
            className="pointer-events-none absolute inset-0 h-8 w-8 opacity-0"
            tabIndex={-1}
            aria-hidden="true"
          />
        </div>
        <Link
          href={`${prefixeLien}${semaineSuivante}`}
          aria-label="Semaine suivante"
          className="inline-flex items-center gap-1.5 rounded-lg bg-white px-3 py-1.5 text-sm font-semibold text-slate-600 shadow-sm hover:bg-slate-50"
        >
          <span className="hidden md:inline">Semaine suivante</span>
          <ChevronRight className="h-4 w-4" strokeWidth={2.5} />
        </Link>
      </div>

      {avecFiltres && (
        <div className="mb-4 flex flex-wrap items-center gap-2">
          {FILTRES.map((f) => (
            <button
              key={f.cle}
              onClick={() => choisirFiltre(f.cle)}
              className={`rounded-xl px-4 py-2 text-sm font-bold shadow-sm transition ${filtre === f.cle ? f.actif : f.inactif}`}
            >
              {filtre === f.cle ? "✓ " : ""}
              {f.libelle}
            </button>
          ))}
        </div>
      )}
      {techniciensVisibles.length === 0 && (
        <p className="mb-4 rounded-xl bg-white px-4 py-3 text-sm text-slate-500 shadow-sm">Personne dans ce planning cette semaine.</p>
      )}

      <div className="space-y-3 md:hidden">
        <div className="grid grid-cols-5 gap-1 rounded-xl bg-white p-1 shadow-sm">
          {joursSemaine.map((jour) => {
            const choisi = jour.date === jourMobile;
            return (
              <button
                key={jour.date}
                onClick={() => setJourMobile(jour.date)}
                className={`rounded-lg py-2 text-center text-sm font-bold ${
                  choisi ? "bg-brand-green text-white" : joursFeries.includes(jour.date) ? "bg-red-50 text-red-600" : "text-slate-600"
                }`}
              >
                {jour.nom.slice(0, 3)}
                <span className="block text-[11px] font-normal">{formaterJourCourt(jour.date)}</span>
              </button>
            );
          })}
        </div>
        {joursFeries.includes(jourMobile) && <p className="text-center text-sm font-semibold text-red-600">Jour férié</p>}
        {techniciensVisibles.map((t) => {
          const couleur = couleurDe(t);
          const creneauxJour = creneauxDuJourEtTechnicien(jourMobile, t.id);
          const depannagesJour = depannagesVisibles.filter((d) => d.date === jourMobile && d.technicienIds.includes(t.id));
          const heures = creneauxJour.reduce((total, c) => total + (lectureSeule && c.devis_id ? 0 : c.heures_prevues), 0);
          const vide = creneauxJour.length === 0 && depannagesJour.length === 0;
          return (
            <div key={t.id} className="rounded-xl bg-white p-2 shadow-sm">
              <div className="flex items-center gap-2">
                <p className={`min-w-0 flex-1 truncate rounded-lg px-3 py-2 text-sm font-bold ${couleur.bg} ${couleur.text}`}>{t.name}</p>
                <span className="shrink-0 text-xs font-semibold text-slate-500">
                  {vide ? "Rien de prévu" : heures > 0 ? `${heures.toLocaleString("fr-FR", { maximumFractionDigits: 2 })} h` : ""}
                </span>
                {!lectureSeule && (
                  <button
                    onClick={() => setFormulaire({ date: jourMobile, technicienId: t.id })}
                    aria-label={`Nouveau créneau pour ${t.name}`}
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-600"
                  >
                    <Plus className="h-5 w-5" strokeWidth={2.5} />
                  </button>
                )}
              </div>
              {!vide && (
                <div className="mt-2 space-y-1.5">
                  {depannagesJour.map((d) => (
                    <DepannageCarte key={d.cle} depannage={d} lienBi={!lectureSeule} />
                  ))}
                  {creneauxJour.map((c) => (
                    <CreneauCarte key={c.id} creneau={c} cliquable={!lectureSeule} onClick={() => setDetail(c)} masquerHeures={lectureSeule && !!c.devis_id} />
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>

      <div className="hidden overflow-x-auto md:block">
        <div className="grid min-w-[1000px] gap-1.5" style={{ gridTemplateColumns: `100px repeat(${techniciensVisibles.length}, minmax(70px, 1fr))` }}>
          <div />
          {techniciensVisibles.map((t) => {
            const couleur = couleurDe(t);
            const [nom, ...reste] = t.name.split(" ");
            const prenom = reste.join(" ");
            return (
              <div key={t.id} className={`rounded-lg px-1 py-2 text-center text-xs font-bold leading-tight ${couleur.bg} ${couleur.text}`}>
                <span className="block">{nom}</span>
                {prenom && <span className="block font-normal">{prenom}</span>}
                {!lectureSeule && horaires && (() => {
                  const charge = chargeSemaine(t.id);
                  const ref = charge.reference ?? 0;
                  const ecart = Math.round((charge.total - ref) * 100) / 100;
                  const teinte = ecart > 0 ? "bg-red-100 text-red-700" : ecart < 0 ? "bg-orange-100 text-orange-700" : "bg-green-100 text-green-700";
                  return (
                    <span
                      title={`Planifié cette semaine : ${formaterHeures(charge.total)} h sur ${formaterHeures(ref)} h\ndont absences / hors client : ${formaterHeures(charge.absences)} h\ndont dépannages : ${formaterHeures(charge.depannage)} h`}
                      className={`mt-1 inline-block rounded px-1.5 py-0.5 text-[11px] font-semibold ${teinte}`}
                    >
                      {formaterHeures(charge.total)} h / {formaterHeures(ref)} h
                    </span>
                  );
                })()}
              </div>
            );
          })}

          {joursSemaine.map((jour) => {
            const ferie = joursFeries.includes(jour.date);
            return (
              <div key={jour.date} className="contents">
                <div className={`flex flex-col justify-center rounded-lg px-2 py-2 text-xs font-bold ${ferie ? "bg-red-50 text-red-600" : "bg-slate-50 text-slate-600"}`}>
                  {jour.nom}
                  <span className="font-normal text-slate-400">{formaterJourCourt(jour.date)}</span>
                  {ferie && <span className="text-[10px]">Férié</span>}
                </div>
                {techniciensVisibles.map((t) => {
                  const couleur = couleurDe(t);
                  const creneauxCellule = creneauxDuJourEtTechnicien(jour.date, t.id);
                  const cle = `${jour.date}|${t.id}`;
                  return (
                    <div
                      key={t.id}
                      onDragOver={
                        lectureSeule
                          ? undefined
                          : (e) => {
                              if (!glisse.current && !glisseDepannage.current) return;
                              e.preventDefault();
                              if (survol !== cle) setSurvol(cle);
                            }
                      }
                      onDragLeave={lectureSeule ? undefined : () => setSurvol((s) => (s === cle ? null : s))}
                      onDrop={
                        lectureSeule
                          ? undefined
                          : (e) => {
                              e.preventDefault();
                              deposer(jour.date, t.id);
                            }
                      }
                      className={`min-h-[70px] space-y-1.5 rounded-lg border border-t-2 border-dashed p-1.5 ${couleur.bordure} ${
                        survol === cle ? "border-brand-green bg-brand-green/10" : "border-slate-200 bg-white/60"
                      }`}
                    >
                      {depannagesVisibles
                        .filter((d) => d.date === jour.date && d.technicienIds.includes(t.id))
                        .map((d) => (
                          <DepannageCarte
                            key={d.cle}
                            depannage={d}
                            lienBi={!lectureSeule}
                            onDragStart={
                              lectureSeule || d.etat !== "a_faire" || !d.demandeId
                                ? undefined
                                : (e) => {
                                    glisseDepannage.current = { depannage: d, source: t.id };
                                    e.dataTransfer.effectAllowed = "move";
                                    e.dataTransfer.setData("text/plain", d.cle);
                                  }
                            }
                          />
                        ))}
                      {creneauxCellule.map((c) => (
                        <CreneauCarte
                          key={c.id}
                          creneau={c}
                          cliquable={!lectureSeule}
                          onClick={() => setDetail(c)}
                          masquerHeures={lectureSeule && !!c.devis_id}
                          onDragStart={
                            lectureSeule || (c.bi && c.bi.statut !== "brouillon")
                              ? undefined
                              : (e) => {
                                  glisse.current = { creneauId: c.id, source: t.id };
                                  e.dataTransfer.effectAllowed = "move";
                                  e.dataTransfer.setData("text/plain", c.id);
                                }
                          }
                        />
                      ))}
                      {!lectureSeule && (
                        <button
                          onClick={() => setFormulaire({ date: jour.date, technicienId: t.id })}
                          className="flex w-full items-center justify-center rounded-lg py-1 text-slate-300 hover:bg-slate-50 hover:text-slate-500"
                        >
                          <Plus className="h-4 w-4" strokeWidth={2.5} />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            );
          })}
        </div>
      </div>

      {deplacementDepannage && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-5 shadow-xl">
            <h2 className="mb-3 text-base font-bold text-slate-900">
              Dépannage {deplacementDepannage.depannage.numero} — {deplacementDepannage.depannage.client_nom}
            </h2>
            <p className="mb-4 text-sm text-slate-700">
              Déplacer de <strong>{techniciens.find((x) => x.id === deplacementDepannage.source)?.name}</strong> le{" "}
              <strong>{formaterJourCourt(deplacementDepannage.depannage.date)}</strong> vers{" "}
              <strong>{techniciens.find((x) => x.id === deplacementDepannage.cible)?.name}</strong> le{" "}
              <strong>{formaterJourCourt(deplacementDepannage.date)}</strong> ?
            </p>
            {deplacementDepannage.source !== deplacementDepannage.cible && (
              <p className="mb-4 text-xs text-slate-500">Les deux techniciens sont prévenus sur leur téléphone.</p>
            )}
            {erreurDepannage && <p className="mb-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{erreurDepannage}</p>}
            <div className="flex justify-end gap-2">
              <button
                onClick={() => setDeplacementDepannage(null)}
                disabled={envoiDepannage}
                className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-60"
              >
                Annuler
              </button>
              <button
                autoFocus
                disabled={envoiDepannage}
                onClick={async () => {
                  const cible = deplacementDepannage;
                  if (!cible.depannage.demandeId) return;
                  setEnvoiDepannage(true);
                  const r = await deplacerDepannage(cible.depannage.demandeId, cible.date, cible.cible);
                  setEnvoiDepannage(false);
                  if (!r.ok) {
                    setErreurDepannage(r.erreur);
                    return;
                  }
                  setDeplacementDepannage(null);
                  router.refresh();
                }}
                className="rounded-xl bg-brand-green px-4 py-2 text-sm font-semibold text-white hover:bg-brand-green-dark disabled:opacity-60"
              >
                {envoiDepannage ? "Déplacement..." : "Déplacer"}
              </button>
            </div>
          </div>
        </div>
      )}

      {deplacement && (
        <FenetreDeplacement
          key={`${deplacement.creneauId}-${deplacement.date}-${deplacement.cible}`}
          deplacement={deplacement}
          onFerme={fermerDeplacement}
          onReussi={() => {
            deplacementReussi.current = true;
          }}
        />
      )}

      {detail && (
        <CreneauDetail
          creneau={detail}
          onModifier={() => {
            setFormulaire({ date: detail.date, creneau: detail });
            setDetail(null);
          }}
          onFerme={() => setDetail(null)}
          onChangerDate={lectureSeule ? undefined : (date) => changerDate(detail, date)}
        />
      )}

      {formulaire && (
        <NouveauCreneauForm
          sites={sites}
          techniciens={techniciens}
          postesHorsClient={postesHorsClient}
          devisARealiser={devisARealiser}
          joursFeries={joursFeries}
          dateInitiale={formulaire.date}
          technicienInitialId={formulaire.technicienId}
          creneauAModifier={formulaire.creneau}
          techniciensDuCreneau={formulaire.creneau?.techniciens?.map((t) => t.id)}
          onFerme={fermerFormulaire}
          onVoirCreneau={voirCreneau}
          devisInitialId={formulaire.creneau ? undefined : devisAPlanifier?.id}
          visiteInitiale={formulaire.creneau ? undefined : (visiteAPlanifier ?? undefined)}
          onEnregistre={() => setDevisPlanifie(true)}
        />
      )}
    </div>
  );
}
