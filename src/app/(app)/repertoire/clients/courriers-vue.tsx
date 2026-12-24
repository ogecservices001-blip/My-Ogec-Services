"use client";

import { useState, useTransition, type DragEvent } from "react";
import { useRouter } from "next/navigation";
import { FileText, Inbox, Pencil, Send, Trash2, Upload, X } from "lucide-react";
import { Tableur } from "@/components/tableur";
import { ListeRecherche } from "@/components/liste-recherche";
import { LienDocument } from "@/components/visionneuse";
import { useChampManquant } from "@/components/champ-manquant";
import { createClient } from "@/lib/supabase/client";
import { abandonnerFichier, enregistrerCourrier, lireCourrier, modifierCourrier, supprimerCourrier, type SaisieCourrier, type Sens } from "./courriers-actions";

export type CourrierLigne = {
  id: string;
  numero: string;
  siteId: string;
  site: string;
  sens: Sens;
  dateCourrier: string;
  objet: string;
  correspondant: string;
  fichierNom: string;
  archiveLe: string;
};

const fr = (iso: string) => (iso ? iso.slice(0, 10).split("-").reverse().join("/") : "");
const CHAMP = "w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-brand-green focus:ring-2 focus:ring-brand-green/20";
const ETIQUETTE = "mb-1 block text-xs font-medium text-slate-600";
const LIBELLE_SENS: Record<Sens, string> = { envoi: "Envois", reception: "Réception" };

type Import = { siteId: string; chemin: string; nom: string; lecture: boolean; saisie: SaisieCourrier };
type Edition = { ligne: CourrierLigne; saisie: SaisieCourrier & { sens: Sens } };

/// Courriers d'un site (ou de tous les sites d'un client, avec une colonne
/// Site) : Envois / Réception, import d'un PDF lu automatiquement.
export function CourriersVue({ courriers, sites }: { courriers: CourrierLigne[]; sites: { id: string; site: string }[] }) {
  const router = useRouter();
  const { signaler, fenetre } = useChampManquant();
  const [sens, setSens] = useState<Sens>("reception");
  const [siteImport, setSiteImport] = useState(sites.length === 1 ? sites[0].id : "");
  const [envoi, setEnvoi] = useState<Import | null>(null);
  const [edition, setEdition] = useState<Edition | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [survol, setSurvol] = useState(false);
  const [pending, start] = useTransition();
  const plusieursSites = sites.length > 1;
  const lignes = courriers.filter((c) => c.sens === sens);

  async function deposer(fichier: File) {
    setErreur(null);
    if (!siteImport) return signaler("Choisis d'abord le site du courrier", "courrier-site");
    if (!(fichier.type === "application/pdf" || fichier.type.startsWith("image/"))) return setErreur("Un PDF ou une image est attendu.");
    const extension = fichier.type === "application/pdf" ? "pdf" : (fichier.name.split(".").pop() ?? "jpg").toLowerCase();
    const chemin = `${siteImport}/${crypto.randomUUID()}.${extension}`;
    const vide: SaisieCourrier = { dateCourrier: "", objet: "", correspondant: "" };
    setEnvoi({ siteId: siteImport, chemin, nom: fichier.name, lecture: true, saisie: vide });
    const { error } = await createClient().storage.from("courriers").upload(chemin, fichier, { contentType: fichier.type });
    if (error) {
      setEnvoi(null);
      return setErreur(`Envoi du fichier impossible : ${error.message}`);
    }
    const r = await lireCourrier(siteImport, chemin, sens);
    setEnvoi((e) =>
      e && e.chemin === chemin
        ? { ...e, lecture: false, saisie: r.ok ? { dateCourrier: r.lu.date, objet: r.lu.objet, correspondant: r.lu.correspondant } : vide }
        : e,
    );
    if (!r.ok) setErreur(`${r.erreur} Remplis les champs à la main.`);
  }

  function enregistrerImport() {
    if (!envoi) return;
    if (!envoi.saisie.objet.trim()) return signaler("Renseigne l'objet du courrier", "courrier-objet");
    start(async () => {
      const r = await enregistrerCourrier(envoi.siteId, sens, envoi.chemin, envoi.nom, envoi.saisie);
      if (!r.ok) return setErreur(r.erreur);
      setEnvoi(null);
      router.refresh();
    });
  }

  function annulerImport() {
    if (envoi) void abandonnerFichier(envoi.siteId, envoi.chemin);
    setEnvoi(null);
    setErreur(null);
  }

  function enregistrerEdition() {
    if (!edition) return;
    if (!edition.saisie.objet.trim()) return signaler("Renseigne l'objet du courrier", "courrier-objet");
    start(async () => {
      const r = await modifierCourrier(edition.ligne.id, edition.saisie);
      if (!r.ok) return setErreur(r.erreur);
      setEdition(null);
      router.refresh();
    });
  }

  function supprimer(l: CourrierLigne) {
    if (!window.confirm(`Supprimer définitivement le courrier « ${l.objet} » et son fichier ?`)) return;
    start(async () => {
      const r = await supprimerCourrier(l.id);
      if (!r.ok) setErreur(r.erreur);
      router.refresh();
    });
  }

  const champsSaisie = (saisie: SaisieCourrier, maj: (s: SaisieCourrier) => void) => (
    <div className="grid gap-3 sm:grid-cols-[170px_1fr_1fr]">
      <div>
        <label htmlFor="courrier-date" className={ETIQUETTE}>Date du courrier</label>
        <input id="courrier-date" type="date" value={saisie.dateCourrier} onChange={(e) => maj({ ...saisie, dateCourrier: e.target.value })} className={CHAMP} />
      </div>
      <div>
        <label htmlFor="courrier-objet" className={ETIQUETTE}>Objet *</label>
        <input id="courrier-objet" value={saisie.objet} onChange={(e) => maj({ ...saisie, objet: e.target.value })} className={CHAMP} />
      </div>
      <div>
        <label htmlFor="courrier-correspondant" className={ETIQUETTE}>{sens === "envoi" ? "Destinataire" : "Expéditeur"}</label>
        <input id="courrier-correspondant" value={saisie.correspondant} onChange={(e) => maj({ ...saisie, correspondant: e.target.value })} className={CHAMP} />
      </div>
    </div>
  );

  return (
    <div>
      {fenetre}
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <div className="flex gap-1.5 rounded-xl bg-slate-100 p-1">
          {(["reception", "envoi"] as Sens[]).map((s) => {
            const Icone = s === "envoi" ? Send : Inbox;
            return (
              <button
                key={s}
                type="button"
                onClick={() => {
                  setSens(s);
                  annulerImport();
                }}
                className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-sm font-semibold ${sens === s ? "bg-brand-green text-white shadow-sm" : "text-slate-500 hover:text-slate-900"}`}
              >
                <Icone className="h-4 w-4" strokeWidth={2} />
                {LIBELLE_SENS[s]} ({courriers.filter((c) => c.sens === s).length})
              </button>
            );
          })}
        </div>
      </div>

      {!envoi && (
        <div className="mb-4 rounded-2xl bg-white p-4 shadow-sm">
          {plusieursSites && (
            <div className="mb-3 max-w-md">
              <label htmlFor="courrier-site" className={ETIQUETTE}>Site du courrier *</label>
              <ListeRecherche
                id="courrier-site"
                options={sites.map((s) => ({ valeur: s.id, label: s.site || "Site sans nom" }))}
                valeur={siteImport}
                onChange={setSiteImport}
                placeholder="Tape pour chercher un site"
                vide="Aucun site"
              />
            </div>
          )}
          <label
            onDragOver={(e) => {
              e.preventDefault();
              setSurvol(true);
            }}
            onDragLeave={() => setSurvol(false)}
            onDrop={(e: DragEvent) => {
              e.preventDefault();
              setSurvol(false);
              const f = e.dataTransfer.files?.[0];
              if (f) void deposer(f);
            }}
            className={`flex cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed p-6 text-center text-sm ${
              survol ? "border-brand-green bg-brand-green/5" : "border-slate-200 text-slate-500 hover:bg-slate-50"
            }`}
          >
            <Upload className="h-6 w-6 text-slate-400" strokeWidth={2} />
            <span className="font-semibold text-slate-700">Ajouter un courrier en {LIBELLE_SENS[sens].toLowerCase()}</span>
            <span className="text-xs">Glisse le PDF ici ou clique pour le choisir : la date, l&apos;objet et le correspondant sont lus automatiquement.</span>
            <input
              type="file"
              accept="application/pdf,image/*"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                e.target.value = "";
                if (f) void deposer(f);
              }}
            />
          </label>
        </div>
      )}

      {erreur && <p className="mb-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{erreur}</p>}

      {envoi && (
        <div className="mb-4 rounded-2xl border border-brand-green/30 bg-white p-4 shadow-sm">
          <div className="mb-3 flex items-center justify-between gap-2">
            <p className="flex min-w-0 items-center gap-1.5 text-sm font-bold text-slate-900">
              <FileText className="h-4 w-4 shrink-0 text-brand-green-dark" />
              <span className="truncate">{envoi.nom}</span>
            </p>
            <button type="button" onClick={annulerImport} title="Annuler" className="rounded-lg p-1 text-slate-400 hover:bg-slate-100">
              <X className="h-5 w-5" />
            </button>
          </div>
          {envoi.lecture ? (
            <p className="py-3 text-sm text-slate-500">Lecture du courrier…</p>
          ) : (
            <>
              {champsSaisie(envoi.saisie, (s) => setEnvoi((e) => (e ? { ...e, saisie: s } : e)))}
              <div className="mt-3 flex justify-end gap-2">
                <button type="button" onClick={annulerImport} className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50">
                  Annuler
                </button>
                <button
                  type="button"
                  onClick={enregistrerImport}
                  disabled={pending}
                  className="rounded-xl bg-brand-green px-5 py-2 text-sm font-semibold text-white shadow-sm hover:bg-brand-green-dark disabled:opacity-60"
                >
                  {pending ? "Enregistrement..." : "Archiver le courrier"}
                </button>
              </div>
            </>
          )}
        </div>
      )}

      <Tableur
        colonnes={[
          { titre: "N°", largeur: "95px" },
          { titre: "Date du courrier", largeur: "130px" },
          ...(plusieursSites ? [{ titre: "Site" }] : []),
          { titre: "Objet", retourLigne: true },
          { titre: sens === "envoi" ? "Destinataire" : "Expéditeur", retourLigne: true },
          { titre: "Archivé le", largeur: "110px" },
          { titre: "", largeur: "130px" },
        ]}
        lignes={lignes.map((l) => [
          <span key="n" className="font-semibold text-slate-900">{l.numero || "—"}</span>,
          fr(l.dateCourrier) || "—",
          ...(plusieursSites ? [l.site] : []),
          l.objet,
          l.correspondant,
          fr(l.archiveLe),
          <span key="a" className="inline-flex items-center gap-1">
            <LienDocument href={`/repertoire/courriers/${l.id}/pdf`} titre={l.objet || l.fichierNom} className="rounded-lg p-1.5 text-violet-700 hover:bg-violet-50">
              <FileText className="h-4 w-4" />
            </LienDocument>
            <button
              type="button"
              title="Modifier"
              onClick={() => setEdition({ ligne: l, saisie: { dateCourrier: l.dateCourrier, objet: l.objet, correspondant: l.correspondant, sens: l.sens } })}
              className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
            >
              <Pencil className="h-4 w-4" />
            </button>
            <button type="button" title="Supprimer" onClick={() => supprimer(l)} className="rounded-lg p-1.5 text-red-500 hover:bg-red-50">
              <Trash2 className="h-4 w-4" />
            </button>
          </span>,
        ])}
        valeurs={lignes.map((l) => [l.numero, fr(l.dateCourrier), ...(plusieursSites ? [l.site] : []), l.objet, l.correspondant, fr(l.archiveLe), null])}
        vide={`Aucun courrier en ${LIBELLE_SENS[sens].toLowerCase()}.`}
      />

      {edition && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="w-full max-w-3xl rounded-2xl bg-white p-5 shadow-xl">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900">Modifier le courrier</h2>
              <button type="button" onClick={() => setEdition(null)} className="rounded-lg p-1 text-slate-400 hover:bg-slate-100">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="mb-3 flex gap-1.5">
              {(["reception", "envoi"] as Sens[]).map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setEdition((e) => (e ? { ...e, saisie: { ...e.saisie, sens: s } } : e))}
                  className={`rounded-lg px-3 py-1.5 text-sm font-semibold ${edition.saisie.sens === s ? "bg-brand-green text-white" : "bg-slate-100 text-slate-600"}`}
                >
                  {LIBELLE_SENS[s]}
                </button>
              ))}
            </div>
            {champsSaisie(edition.saisie, (s) => setEdition((e) => (e ? { ...e, saisie: { ...s, sens: e.saisie.sens } } : e)))}
            <div className="mt-4 flex justify-end">
              <button
                type="button"
                onClick={enregistrerEdition}
                disabled={pending}
                className="rounded-xl bg-brand-green px-5 py-2 text-sm font-semibold text-white shadow-sm hover:bg-brand-green-dark disabled:opacity-60"
              >
                {pending ? "Enregistrement..." : "Enregistrer"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
