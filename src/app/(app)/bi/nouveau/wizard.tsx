"use client";

import { ListeRecherche } from "@/components/liste-recherche";
import { motifDeLEquipement } from "@/lib/depannage/motifs";
import { ChoixGroupe, groupesDe } from "@/components/choix-groupe";
import { RepereCerfa } from "@/components/cerfa/repere-cerfa";
import { etatCerfa } from "@/lib/cerfa/regles";
import { AutresSeries } from "@/components/bi/autres-series";
import { aucuneSerieCommune, compterFrequences, libelleSeries, serieEquipement, type Serie } from "@/lib/planning/series-visite";
import { RelevesVisite, type EquipementVisite } from "@/components/bi/releves-visite";
import { familleTechnicien } from "@/lib/gmao/realisation";
import type { HeureJourVisite } from "@/lib/planning/intervention";
import { ChoixClientSite } from "@/components/choix-client-site";
import { dateFrVersIso, formaterDate } from "@/lib/format";
import { interlocuteursSite } from "@/lib/repertoire/interlocuteurs";

import { useChampManquant, type CibleChamp } from "@/components/champ-manquant";
import { useEffect, useMemo, useRef, useState, useTransition, type Dispatch, type SetStateAction } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Camera, CloudOff, Eye, ImageIcon, Pencil, X, Plus, Minus } from "lucide-react";
import { modifierInfosEquipement } from "@/app/(app)/gmao/clients/[id]/equipements/[equipementId]/infos/actions";
import { ajouterEnvoi, ecrireFichier, effacerBrouillon, effacerFichier, estErreurReseau } from "@/lib/hors-ligne/stockage";
import { useSauvegardeLocale } from "@/lib/hors-ligne/use-sauvegarde-locale";
import {
  CLE_BROUILLON_BI,
  clePhoto,
  effacerPhotosLocales,
  photosServeur,
  televerserPhoto,
  televerserPhotosLocales,
  type BiEnAttente,
  type ExtrasLocaux,
  type InstantaneBI,
  type PhotoBI,
} from "@/lib/hors-ligne/bi";
import { ChampEnTeteField, TypeEquipementSelects } from "@/components/gmao/champs-famille";
import { SignaturePad, type SignaturePadHandle } from "@/components/bi/signature-pad";
import { NATURE_MULTIPLE, type PaveDevis } from "@/lib/devis/paves";
import type { TypeEquipement, ReferenceHoraire, ChampsEnTeteEquipement } from "@/lib/gmao/types";
import {
  Poles,
  labelPole,
  avecAffaire,
  avecPeriode,
  avecEquipementObligatoire,
  avecGroupesEntretien,
  avecEquipementOptionnel,
  avecEquipementLibre,
  avecNouvelEquipement,
  avecTempsLibre,
  avecFournitureMateriel,
  CHAMPS_MATERIEL_EXCLUS_BI,
  CHAMPS_MATERIEL_FACULTATIFS_BI, SANS_GROUPE, groupeEntretien } from "@/lib/bi/constants";
import { today, tempsStandard, multiplierDuree, periodeOuvree, ETATS_EQUIPEMENT } from "@/lib/bi/format";
import { FAMILLES_DESENFUMAGE } from "@/lib/gmao/desenfumage";
import { chargerEquipementsDuSite, chargerDevisDuSite, chargerModeleBI, chargerInfosNouvelEquipement, enregistrerBI, type EquipementDuSite, type DevisDuSite, type DevisARealiser, type ModeleBI, type PrestaInput, type DepannageEnCours, type InterventionSupplementaireInput, type BrouillonBI, proposerVisiteBI } from "./actions";

type SiteOption = {
  id: string;
  nom: string;
  site: string;
  hors_contrat: boolean;
  adresse: string;
  code_postal: string;
  commune: string;
  interlocuteur_site: string;
  tel_fixe_interlocuteur_site: string;
  portable_interlocuteur_site: string;
  courriel_interlocuteur_site: string;
  interlocuteur_site_2: string;
  tel_fixe_interlocuteur_site_2: string;
  portable_interlocuteur_site_2: string;
  courriel_interlocuteur_site_2: string;
  interlocuteur_site_3: string;
  tel_fixe_interlocuteur_site_3: string;
  portable_interlocuteur_site_3: string;
  courriel_interlocuteur_site_3: string;
  interlocuteur_site_4: string;
  tel_fixe_interlocuteur_site_4: string;
  portable_interlocuteur_site_4: string;
  courriel_interlocuteur_site_4: string;
};

const ACCENT = "bg-violet-600";
const AUTRE_SIGNATAIRE = "autre";

const COULEURS_POLES: Record<string, string> = {
  [Poles.depannage]: "#E53935",
  [Poles.remplacementIdentique]: "#1E88E5",
  [Poles.installationNeuve]: "#43A047",
  [Poles.reparationEquipement]: "#FB8C00",
  [Poles.reparationDiverse]: "#8D6E63",
  [Poles.entretienSousContrat]: "#00897B",
  [Poles.entretienHorsContrat]: "#8E24AA",
  [Poles.miseADisposition]: "#546E7A",
  [Poles.livraisonMateriel]: "#3949AB",
};

const TOTAL_ETAPES = 4;

/// Pôles avec compte rendu pré-rempli (étape 2/3) et résumé avant
/// signature (étape 3/3) — Entretien sous contrat a son propre
/// mécanisme dédié (une ligne par groupe coché, voir plus bas).
const POLES_AVEC_RESUME = new Set<string>([
  Poles.remplacementIdentique,
  Poles.reparationEquipement,
  Poles.reparationDiverse,
  Poles.installationNeuve,
  Poles.entretienHorsContrat,
  Poles.miseADisposition,
  Poles.livraisonMateriel,
]);

function champsPertinents(type: TypeEquipement | null): TypeEquipement["champs_en_tete_supplementaires"] {
  if (!type) return [];
  return type.champs_en_tete_supplementaires.filter((c) => !CHAMPS_MATERIEL_EXCLUS_BI.has(c.cle));
}

function champTexte(champs: ChampsEnTeteEquipement, cle: string): string {
  const v = champs[cle];
  return typeof v === "string" ? v : "";
}

function valeurChamp(champs: ChampsEnTeteEquipement, cle: string): string {
  const v = champs[cle];
  return typeof v === "number" ? String(v) : champTexte(champs, cle).trim();
}

const CHAMPS_INFOS_BI = ["marque", "referenceUInt", "referenceUExt", "numSerieUInt", "numSerieUExt"];

function InfosEquipement({
  equipement,
  siteId,
  type,
  onModifie,
}: {
  equipement: EquipementDuSite;
  siteId: string;
  type: TypeEquipement | undefined;
  onModifie: (champs: ChampsEnTeteEquipement) => void;
}) {
  const c = equipement.champs_en_tete ?? {};
  const [edition, setEdition] = useState(false);
  const [saisie, setSaisie] = useState<ChampsEnTeteEquipement>({});
  const [enCours, setEnCours] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const champsFamille = (type?.champs_en_tete_supplementaires ?? []).filter((ch) => CHAMPS_INFOS_BI.includes(ch.cle));
  const cles = new Set(champsFamille.map((ch) => ch.cle));
  const nonRenseigne = "non renseigné";
  const paire = (libUI: string, libUE: string, cleUI: string, cleUE: string) => {
    const ui = valeurChamp(c, cleUI);
    const ue = valeurChamp(c, cleUE);
    const avecUE = cles.has(cleUE) || ue;
    const avecUI = cles.has(cleUI) || ui;
    if (!ui && !ue) return "";
    return [avecUI && `${libUI} : ${ui || nonRenseigne}`, avecUE && `${libUE} : ${ue || nonRenseigne}`].filter(Boolean).join(" · ");
  };
  const typeTexte = ["typeEquipement1", "typeEquipement2", "typeEquipement3"]
    .map((cle) => valeurChamp(c, cle))
    .filter(Boolean)
    .join(" - ");
  const marque = valeurChamp(c, "marque");
  const lignes = [
    equipement.localisation && `Localisation : ${equipement.localisation}`,
    typeTexte && `Type : ${typeTexte}`,
    marque && `Marque : ${marque}`,
    paire("Réf. UI", "Réf. UE", "referenceUInt", "referenceUExt"),
    paire("N° série UI", "N° série UE", "numSerieUInt", "numSerieUExt"),
  ].filter(Boolean);

  function ouvrir() {
    setSaisie(Object.fromEntries(champsFamille.map((ch) => [ch.cle, valeurChamp(c, ch.cle)])));
    setErreur(null);
    setEdition(true);
  }

  async function enregistrer() {
    setEnCours(true);
    setErreur(null);
    try {
      const r = await modifierInfosEquipement(siteId, equipement.id, saisie);
      if (!r.ok) {
        setErreur(r.erreur);
        return;
      }
      onModifie({ ...c, ...saisie });
      setEdition(false);
    } catch {
      setErreur("Enregistrement impossible sans réseau. Réessaie quand tu as du réseau.");
    } finally {
      setEnCours(false);
    }
  }

  return (
    <div className="mt-1.5">
      <div className="flex items-end gap-2">
        <div className="min-w-0 flex-1 space-y-0.5 text-xs font-semibold text-teal-700">
          {lignes.map((l) => (
            <p key={l} className="break-words">{l}</p>
          ))}
        </div>
        {champsFamille.length > 0 && !edition && (
          <button
            type="button"
            onClick={ouvrir}
            className="inline-flex shrink-0 items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold text-white shadow-sm bg-brand-green hover:bg-brand-green-dark"
          >
            <Pencil className="h-3.5 w-3.5 text-slate-600" strokeWidth={2} />
            Modifier
          </button>
        )}
      </div>
      {edition && type && (
        <div className="mt-3 space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
          {champsFamille.map((ch) => (
            <ChampEnTeteField
              key={ch.cle}
              familleId={type.id}
              champ={ch}
              valeur={typeof saisie[ch.cle] === "string" ? (saisie[ch.cle] as string) : ""}
              onChange={(v) => setSaisie((prev) => ({ ...prev, [ch.cle]: v }))}
            />
          ))}
          {erreur && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{erreur}</p>}
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setEdition(false)}
              disabled={enCours}
              className="rounded-lg px-4 py-2 text-sm font-semibold text-white shadow-sm bg-slate-600 hover:bg-slate-700"
            >
              Annuler
            </button>
            <button
              type="button"
              onClick={enregistrer}
              disabled={enCours}
              className="rounded-lg bg-brand-green px-4 py-2 text-sm font-semibold text-white hover:bg-brand-green-dark disabled:opacity-60"
            >
              {enCours ? "Enregistrement..." : "Enregistrer"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

/// Pages d'un devis à plusieurs pavés (ou à plusieurs natures), une par pavé
/// dans l'ordre du devis ; null pour un devis à un seul pavé.
function pagesDuDevis(d: { nature: string; paves: unknown }): PaveDevis[] | null {
  const paves = (d.paves as PaveDevis[] | null) ?? [];
  if (paves.length > 1 || (d.nature === NATURE_MULTIPLE && paves.length > 0)) return paves;
  return null;
}

/// Mot du compte rendu qui laisse penser qu'un devis est à faire
/// (« prévoir remplacement… »), avec les deux mots qui suivent.
export function indiceDevisDans(texte: string): string | null {
  for (const mot of [/pr[ée]voir/, /[àa] remplacer/, /remplacer/, /remplacement/, /devis/, /[àa] changer/, /hors service/, /\bHS\b/]) {
    const m = texte.match(new RegExp(mot.source + String.raw`([ \t]+[^\s,.;:!?]+){0,2}`, "i"));
    if (m) return m[0].trim();
  }
  return null;
}

/// Proposition d'objet du devis : la ligne du compte rendu qui parle de
/// remplacement, sans le « prévoir » du début.
function objetDevisPropose(texte: string): string {
  const lignes = texte.split(/\n/).map((l) => l.trim()).filter(Boolean);
  const propre = (t: string) => t.replace(/[\s,;.:]+$/, "").trim();
  for (const l of lignes) {
    const m = l.match(/pr[ée]voir\s+(.+)/i);
    if (m && propre(m[1])) return propre(m[1]);
  }
  for (const mot of [/[àa] remplacer/i, /[àa] changer/i, /hors service/i, /\bHS\b/i, /devis/i, /remplace/i]) {
    const l = lignes.find((x) => mot.test(x) && propre(x).length > 3);
    if (l) return propre(l);
  }
  return "";
}

function etatsDepuisReponses(devisAEtablir: boolean | null, horsService: boolean | null): string[] {
  const etats: string[] = [];
  if (devisAEtablir) etats.push("devis_a_etablir");
  if (horsService === true) etats.push("hors_service");
  if (horsService === false) etats.push("operationnel");
  return etats;
}

export function BiWizard({
  sites,
  techniciensDisponibles,
  typesEquipement,
  references,
  nomUtilisateur,
  accesComplet = true,
  depannagesEnCours,
  devisARealiser,
  brouillon,
  techniciensCreneau = [],
  periodeCreneau = null,
  groupesPassage = [],
  visiteCreneau = null,
  heuresVisite = [],
  local = null,
  sauvegardeActive = false,
}: {
  sites: SiteOption[];
  techniciensDisponibles: string[];
  typesEquipement: TypeEquipement[];
  references: ReferenceHoraire[];
  nomUtilisateur: string;
  accesComplet?: boolean;
  depannagesEnCours: DepannageEnCours[];
  devisARealiser: DevisARealiser[];
  brouillon: BrouillonBI | null;
  techniciensCreneau?: string[];
  periodeCreneau?: { debut: string; fin: string } | null;
  /// Groupes prévus pour le passage du créneau (répartition du planning) :
  /// cochés d'office, ajoutés à ceux déjà faits dans le brouillon.
  groupesPassage?: string[];
  /// Visite portée par le créneau du planning (avec ses autres séries).
  visiteCreneau?: { numero: number; total: number; annee: number; autres: Serie[] } | null;
  heuresVisite?: HeureJourVisite[];
  /// Saisie reprise depuis le téléphone (voir wizard-hors-ligne.tsx).
  local?: ExtrasLocaux | null;
  /// Garder la saisie sur le téléphone au fil de l'eau.
  sauvegardeActive?: boolean;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();

  // Boutons contextuels (carte devis dans /prestations, carte ticket
  // dans /depannages) et liens de la sidebar : pré-remplissage calculé
  // dès le premier rendu, pas dans un effet après coup — /bi/nouveau
  // est la même route pour tous les BI, donc la page (Server Component)
  // met pole/devisId/depannageId en `key` du wizard pour forcer un vrai
  // remontage (et donc un nouveau calcul ici) quand on passe d'un
  // contexte à l'autre, plutôt que de réutiliser une instance déjà
  // montée dont les useState ne se réinitialiseraient pas tout seuls.
  function calculerEtatInitial() {
    const poleParam = searchParams.get("pole") ?? "";
    const devisIdParam = searchParams.get("devisId");
    const depannageIdParam = searchParams.get("depannageId");

    if (brouillon) {
      const s = sites.find((site) => site.id === brouillon.site_id);
      return {
        etape: 1,
        pole: brouillon.pole,
        devisId: brouillon.devis_id ?? "",
        depannageId: brouillon.depannage_id,
        clientNom: s?.nom ?? "",
        siteId: brouillon.site_id,
        equipementId: brouillon.equipement_id ?? "",
        compteRendu: brouillon.compte_rendu,
      };
    }
    if (devisIdParam) {
      const d = devisARealiser.find((x) => x.id === devisIdParam);
      if (d) {
        const pages = pagesDuDevis(d);
        return {
          etape: 1,
          pole: pages ? pages[0].nature : d.nature,
          devisId: d.id,
          depannageId: null as string | null,
          clientNom: d.client_nom,
          siteId: d.site_id,
          equipementId: pages ? (pages[0].equipementId ?? "") : (d.equipement_id ?? ""),
          compteRendu: "",
        };
      }
    }
    if (depannageIdParam) {
      const d = depannagesEnCours.find((x) => x.id === depannageIdParam);
      if (d) {
        const s = sites.find((site) => site.id === d.site_id);
        return {
          etape: 1,
          pole: Poles.depannage,
          devisId: "",
          depannageId: d.id,
          clientNom: s?.nom ?? "",
          siteId: s?.id ?? "",
          equipementId: d.equipement_id ?? "",
          compteRendu: "",
        };
      }
    }
    // BI à facturer (entretien d'équipements hors contrat), ouvert depuis un BI
    // Entretien sous contrat : site, équipements et compte rendu pré-remplis.
    const siteIdParam = searchParams.get("siteId");
    if (poleParam && siteIdParam && searchParams.get("facturable") === "1") {
      const s = sites.find((site) => site.id === siteIdParam);
      const noms = (searchParams.get("noms") ?? "").split("|").filter(Boolean);
      return {
        etape: 1,
        pole: poleParam,
        devisId: "",
        depannageId: null as string | null,
        clientNom: s?.nom ?? "",
        siteId: siteIdParam,
        equipementId: (searchParams.get("equipementIds") ?? "").split(",")[0] ?? "",
        compteRendu: noms.length > 0 ? `Entretien hors contrat (à facturer) : ${noms.join(", ")}.` : "",
      };
    }
    // Site déjà choisi sur l'écran d'entrée (Dépannage) : client et site remplis.
    if (poleParam && siteIdParam) {
      const s = sites.find((site) => site.id === siteIdParam);
      return {
        etape: 1,
        pole: poleParam,
        devisId: "",
        depannageId: null as string | null,
        clientNom: s?.nom ?? "",
        siteId: s ? siteIdParam : "",
        equipementId: "",
        compteRendu: "",
      };
    }
    if (poleParam) {
      return { etape: 1, pole: poleParam, devisId: "", depannageId: null as string | null, clientNom: "", siteId: "", equipementId: "", compteRendu: "" };
    }
    return { etape: 1, pole: "", devisId: "", depannageId: null as string | null, clientNom: "", siteId: "", equipementId: "", compteRendu: "" };
  }
  const etatInitial = calculerEtatInitial();
  // Première étape réellement affichée — si on arrive pré-rempli
  // (Dépannage, ticket, carte devis), l'étape Pôle est sautée et ne
  // doit jamais réapparaître via "Précédent" : revenir en arrière
  // depuis cette toute première étape sort de l'assistant au lieu de
  // révéler une étape jamais montrée.
  const [etapeDepart] = useState(etatInitial.etape);
  // BI à facturer sans devis (hors contrat) et BI d'entretien à reprendre ensuite.
  const sansDevis = local ? local.sansDevis : searchParams.get("facturable") === "1";
  const retourBrouillon = local ? local.retour : searchParams.get("retour");

  const [etape, setEtape] = useState(local?.etape ?? etatInitial.etape);
  const [pole, setPole] = useState(etatInitial.pole);
  const [enregistrement, startEnregistrement] = useTransition();
  const [erreur, setErreur] = useState<string | null>(null);

  // Brouillon repris (voir /prestations "Reprendre le BI") : les
  // sauvegardes suivantes mettent à jour cette même ligne, jamais une
  // nouvelle — évite exactement le bug "3 clics = 3 BI différents".
  const [brouillonId, setBrouillonId] = useState<string | null>(brouillon?.id || null);
  const [cleEnvoi] = useState(() => local?.cleEnvoi ?? crypto.randomUUID());
  const [misEnAttente, setMisEnAttente] = useState(false);
  /// Transmis ou mis en file : plus rien à garder sur le téléphone.
  const finiRef = useRef(false);
  /// Dernier état enregistré au bureau en brouillon : inutile de le garder
  /// aussi sur le téléphone tant que rien n'a changé.
  const enregistreRef = useRef("");
  const [brouillonConfirme, setBrouillonConfirme] = useState(false);

  const [depannageId, setDepannageId] = useState<string | null>(etatInitial.depannageId);

  // ---------- Étape 1 : Client ----------
  const [clientNom, setClientNom] = useState(etatInitial.clientNom);
  const [siteId, setSiteId] = useState(etatInitial.siteId);
  const [devisId, setDevisId] = useState(etatInitial.devisId);
  const [devisDuSite, setDevisDuSite] = useState<DevisDuSite[]>([]);
  const [equipementsSiteTous, setEquipementsSite] = useState<EquipementDuSite[]>([]);
  const [equipementId, setEquipementId] = useState(etatInitial.equipementId);
  const [chargementSite, startChargementSite] = useTransition();

  const [typeActifId, setTypeActifId] = useState(brouillon?.materiel_type_equipement_id ?? "");
  const [materielChamps, setMaterielChamps] = useState<Record<string, string>>(
    brouillon?.materiel_champs_en_tete ?? {},
  );
  // Type Equipement 2/3 ne sont jamais des listes (ChampListeLigne[]) côté
  // BI — seul le formulaire GMAO complet gère les champs_listes — d'où ce
  // recast pour réutiliser TypeEquipementSelects sans dupliquer son état.
  const setMaterielChampsTypeEquipement = setMaterielChamps as unknown as Dispatch<SetStateAction<ChampsEnTeteEquipement>>;
  const brouillonNouvelEquipement = brouillon && !brouillon.equipement_id ? brouillon : null;
  const [installationNom, setInstallationNom] = useState(brouillonNouvelEquipement?.equipement_nom ?? "");
  const [installationLocalisation, setInstallationLocalisation] = useState(
    brouillonNouvelEquipement?.equipement_localisation ?? "",
  );
  const [installationGroupe, setInstallationGroupe] = useState(brouillonNouvelEquipement?.equipement_groupe ?? "");
  const [equipementLibre, setEquipementLibre] = useState(brouillonNouvelEquipement?.equipement_nom ?? "");
  const [groupesSelectionnes, setGroupesSelectionnes] = useState<Set<string>>(
    new Set([...(brouillon?.entretien_groupes ?? []), ...groupesPassage]),
  );
  const groupesDuPassage = new Set(groupesPassage);
  const [nonDesservisIds, setNonDesservisIds] = useState<Set<string>>(new Set(local?.nonDesservisIds ?? []));
  const [blocNonEntretenusOuvert, setBlocNonEntretenusOuvert] = useState(false);
  const [groupesNonEntretenusOuverts, setGroupesNonEntretenusOuverts] = useState<Set<string>>(new Set());
  const [motifsNonDesservi, setMotifsNonDesservi] = useState<Record<string, string>>(local?.motifs ?? {});

  // "Dépannage — Clients sous/hors contrat" (sidebar) : pré-filtre la
  // liste de clients proposée, pour que le technicien n'ait pas à
  // chercher parmi tous les clients confondus.
  const horsContratParam = searchParams.get("horsContrat");
  // Entretien sous contrat : uniquement les clients sous contrat.
  const sitesFiltres = useMemo(() => {
    if (pole === Poles.entretienSousContrat) return sites.filter((s) => !s.hors_contrat);
    return horsContratParam !== null ? sites.filter((s) => s.hors_contrat === (horsContratParam === "1")) : sites;
  }, [sites, horsContratParam, pole]);
  const site = sites.find((s) => s.id === siteId) ?? null;
  const typeActif = typesEquipement.find((t) => t.id === typeActifId) ?? null;
  const equipementsReserves = useMemo(
    () => (pole === Poles.entretienSousContrat && !devisId && !accesComplet ? equipementsSiteTous.filter((e) => familleTechnicien(e.type_equipement_id)) : []),
    [equipementsSiteTous, pole, devisId, accesComplet],
  );
  const equipementsSite = useMemo(
    () => (equipementsReserves.length ? equipementsSiteTous.filter((e) => !familleTechnicien(e.type_equipement_id)) : equipementsSiteTous),
    [equipementsSiteTous, equipementsReserves],
  );
  const equipement = equipementsSite.find((e) => e.id === equipementId) ?? null;

  useEffect(() => {
    if (!siteId) {
      setEquipementsSite([]);
      setDevisDuSite([]);
      return;
    }
    startChargementSite(async () => {
      try {
        const [eqs, dvs] = await Promise.all([
          chargerEquipementsDuSite(siteId),
          avecAffaire(pole) ? chargerDevisDuSite(siteId, pole) : Promise.resolve([]),
        ]);
        setEquipementsSite(eqs);
        setDevisDuSite(dvs);
      } catch (e) {
        if (!estErreurReseau(e)) throw e;
        setErreur("Pas de réseau : les équipements de ce site n'ont pas pu être chargés. Réessaie dès que le réseau revient.");
      }
    });
    // Redéclenché aussi si le technicien revient à l'étape 0 pour
    // changer de pôle sans changer de client — la liste de devis est
    // filtrée par nature (voir chargerDevisDuSite) et deviendrait
    // sinon obsolète.
  }, [siteId, pole]);

  const premierSiteEffectRef = useRef(true);
  useEffect(() => {
    const premier = premierSiteEffectRef.current;
    premierSiteEffectRef.current = false;
    if (!site) return;
    // Un brouillon repris a déjà ses propres coordonnées saisies (ou
    // volontairement laissées vides) — ne pas les écraser avec celles
    // du site au premier rendu.
    if (premier && brouillon) return;
    setSignataire(site.interlocuteur_site);
    setSignataireTelPortable(site.portable_interlocuteur_site);
    setSignataireTelFixe(site.tel_fixe_interlocuteur_site);
    setEmail(site.courriel_interlocuteur_site);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- pré-remplissage ponctuel au choix du site, pas une synchro continue
  }, [siteId]);

  useEffect(() => {
    if (!avecNouvelEquipement(pole) || !devisId) return;
    chargerInfosNouvelEquipement(devisId).then((infos) => {
      if (!infos) return;
      if (infos.nom && !installationNom.trim()) setInstallationNom(infos.nom);
      if (infos.localisation && !installationLocalisation.trim()) setInstallationLocalisation(infos.localisation);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- pré-remplissage ponctuel au choix du devis, pas une synchro continue
  }, [devisId, pole]);

  function annulerDepannage() {
    setDepannageId(null);
  }

  const groupesDisponibles = useMemo(
    () =>
      [...new Set(equipementsSite.map((e) => groupeEntretien(e.groupe)))].sort((a, b) =>
        a === SANS_GROUPE ? 1 : b === SANS_GROUPE ? -1 : a.localeCompare(b, "fr"),
      ),
    [equipementsSite],
  );
  const groupesRetenus = [...groupesSelectionnes].filter(
    (g) => !equipementsReserves.some((e) => groupeEntretien(e.groupe) === g) || groupesDisponibles.includes(g),
  );
  const equipementsGroupesSelectionnes = equipementsSite.filter((e) => groupesSelectionnes.has(groupeEntretien(e.groupe)));

  function toggleGroupe(groupe: string, coche: boolean) {
    setGroupesSelectionnes((prev) => {
      const next = new Set(prev);
      if (coche) next.add(groupe);
      else next.delete(groupe);
      return next;
    });
    if (!coche) {
      const idsDuGroupe = new Set(equipementsSite.filter((e) => groupeEntretien(e.groupe) === groupe).map((e) => e.id));
      setNonDesservisIds((prev) => new Set([...prev].filter((id) => !idsDuGroupe.has(id))));
    }
  }

  function toggleNonDesservi(eq: EquipementDuSite) {
    setNonDesservisIds((prev) => {
      const next = new Set(prev);
      if (next.has(eq.id)) next.delete(eq.id);
      else next.add(eq.id);
      return next;
    });
  }

  // Visite d'entretien saisie par le technicien (pré-remplie, modifiable) :
  // celle du brouillon, sinon celle du créneau.
  const [visiteNumero, setVisiteNumero] = useState(String(brouillon?.visite_numero ?? visiteCreneau?.numero ?? ""));
  const [visiteTotal, setVisiteTotal] = useState(String(brouillon?.visite_total ?? visiteCreneau?.total ?? ""));
  const [visiteAnnee, setVisiteAnnee] = useState(String(brouillon?.visite_annee ?? visiteCreneau?.annee ?? ""));
  const [autresSeries, setAutresSeries] = useState<Serie[]>(brouillon ? (brouillon.autres_series ?? []) : (visiteCreneau?.autres ?? []));
  const autresSeriesUtiles = autresSeries.filter((s) => s.total !== Number(visiteTotal));
  const seriesBI: Serie[] = visiteNumero ? [{ numero: Number(visiteNumero), total: Number(visiteTotal) || 0 }, ...autresSeriesUtiles] : [];
  const freqDe = (e: EquipementDuSite) => String(e.champs_en_tete?.freqEntretienAnnuelle ?? "");
  const aucuneCommune = aucuneSerieCommune(equipementsSite.filter((e) => !e.hors_contrat).map(freqDe), seriesBI);
  /// Équipement d'une autre fréquence, dont la visite n'est pas dans ce BI.
  const horsSerie = (e: EquipementDuSite) =>
    pole === Poles.entretienSousContrat && seriesBI.length > 0 && !e.hors_contrat && !serieEquipement(freqDe(e), seriesBI, seriesBI[0], aucuneCommune);
  const libelleVisiteBI = seriesBI.length ? `visite ${libelleSeries(seriesBI)}${visiteAnnee ? ` — ${visiteAnnee}` : ""}` : "";

  // Compte rendu auto-généré pour Entretien sous contrat, une ligne par
  // groupe coché — ne réécrit jamais un texte déjà modifié à la main.
  const texteAutoEntretienRef = useRef("");
  // Rattrapage : équipements ayant déjà eu cette visite (remontés par le bloc des relevés).
  const [dejaFaits, setDejaFaits] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!avecGroupesEntretien(pole)) return;
    const actuel = compteRenduRef.current.trim();
    if (actuel && actuel !== texteAutoEntretienRef.current.trim()) return;
    // Seuls les équipements entretenus dans CE BI : ni les non entretenus, ni
    // ceux qui ont déjà eu cette visite par un autre BI (rattrapage).
    const lignes: string[] = [];
    const visite = libelleVisiteBI || "visite";
    for (const groupe of groupesSelectionnes) {
      const eqs = equipementsSite.filter(
        (e) => groupeEntretien(e.groupe) === groupe && !nonDesservisIds.has(e.id) && !dejaFaits[e.id] && !e.hors_contrat && !horsSerie(e),
      );
      if (eqs.length === 0) continue;
      const rattrapage = equipementsSite.some((e) => groupeEntretien(e.groupe) === groupe && dejaFaits[e.id]);
      const n = eqs.length;
      lignes.push(
        rattrapage
          ? `Entretien ${groupe} : ${eqs.map((e) => e.nom).join(", ")} — rattrapage de la ${visite}.`
          : `Entretien ${groupe} : ${n} équipement${n > 1 ? "s" : ""}.`,
      );
    }
    const nbDeja = Object.keys(dejaFaits).length;
    if (nbDeja > 0) {
      const bis = [...new Set(Object.values(dejaFaits))].join(" ; ");
      lignes.push(`${nbDeja} équipement${nbDeja > 1 ? "s" : ""} déjà entretenu${nbDeja > 1 ? "s" : ""} ${bis}.`);
    }
    const texte = lignes.join("\n");
    texteAutoEntretienRef.current = texte;
    setCompteRendu(texte);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [groupesSelectionnes, equipementsSite, nonDesservisIds, dejaFaits, libelleVisiteBI]);

  // Compte rendu auto-généré pour les pôles à résumé (nature + ce qui
  // est déjà connu de l'étape 1) — ne réécrit jamais un texte déjà
  // modifié à la main, même principe que l'auto-texte Entretien sous
  // contrat ci-dessus.
  const texteAutoRef = useRef("");
  useEffect(() => {
    if (!POLES_AVEC_RESUME.has(pole)) return;
    const actuel = compteRenduRef.current.trim();
    if (actuel && actuel !== texteAutoRef.current.trim()) return;

    let texte = labelPole(pole);
    if (avecNouvelEquipement(pole)) {
      const lignes = [
        typeActif?.nom,
        installationLocalisation && `Localisation : ${installationLocalisation}`,
        installationGroupe && `Groupe : ${installationGroupe}`,
        champTexte(materielChamps, "typeEquipement2") && `Type Equipement 2 : ${champTexte(materielChamps, "typeEquipement2")}`,
        champTexte(materielChamps, "typeEquipement3") &&
          `Type Equipement 3 (puissance) : ${champTexte(materielChamps, "typeEquipement3")}`,
      ].filter((v): v is string => Boolean(v));
      texte = [labelPole(pole), ...lignes].join("\n");
    } else {
      const nom = equipement ? equipement.nom : avecEquipementLibre(pole) ? equipementLibre.trim() : "";
      const localisation = equipement?.localisation ?? "";
      if (nom) texte = [labelPole(pole), [nom, localisation].filter(Boolean).join(" – ")].join(" — ");
    }
    const devisLie = devisId ? devisDuSite.find((d) => d.id === devisId) : undefined;
    const pavesDevis = ((devisLie?.paves as PaveDevis[] | null) ?? []).filter((p) => p.lignes?.length);
    const pave =
      pavesDevis.find((p) => equipementId && p.equipementId === equipementId) ?? (pavesDevis.length === 1 ? pavesDevis[0] : undefined);
    const lignesDevis = (pave?.lignes ?? [])
      .filter((l) => l.designation?.trim())
      .map((l) => {
        const qte = [l.quantite?.trim(), l.unite?.trim()].filter(Boolean).join(" ");
        return `- ${l.designation.trim()}${qte ? ` (${qte})` : ""}`;
      });
    if (lignesDevis.length > 0) texte = [texte, ...lignesDevis].join("\n");
    texteAutoRef.current = texte;
    setCompteRendu(texte);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    pole,
    equipementId,
    equipementsSite,
    equipementLibre,
    typeActifId,
    installationLocalisation,
    installationGroupe,
    materielChamps,
    devisId,
    devisDuSite,
  ]);

  // ---------- Étape 2 : Compte rendu + photos ----------
  const [compteRendu, setCompteRendu] = useState(etatInitial.compteRendu);
  const compteRenduRef = useRef("");
  compteRenduRef.current = compteRendu;
  const [obsTech, setObsTech] = useState(brouillon?.obs_tech ?? "");
  const [obsClient, setObsClient] = useState(brouillon?.obs_client ?? "");
  const [photos, setPhotos] = useState<(PhotoBI & { preview: string; enCours: boolean })[]>(
    brouillon?.photos.map((p) => ({ ...p, enCours: false })) ?? [],
  );
  const [fourniture, setFourniture] = useState<PrestaInput[]>(
    brouillon && brouillon.prestas.length > 0 ? brouillon.prestas : [{ designation: "", quantite: "" }],
  );

  // Pôle Dépannage uniquement : remplace "Observation technicien" (texte
  // libre, par visite) par un état par équipement. Coché seul ou avec
  // "Devis à établir", "Équipement opérationnel" vide le tableau au
  // moment d'enregistrer plutôt que d'y ajouter une valeur.
  // État de l'équipement : répondu via 2 popups au clic sur "Suivant"
  // (jamais coché à la main) — un technicien livré à lui-même ne
  // remplit pas des cases libres. `null` = pas encore répondu.
  const [devisAEtablir, setDevisAEtablir] = useState<boolean | null>(local?.devisAEtablir ?? null);
  const [etatHorsService, setEtatHorsService] = useState<boolean | null>(local?.etatHorsService ?? null);
  const [popupDevis, setPopupDevis] = useState(false);
  const [relanceDevis, setRelanceDevis] = useState<string | null>(null);
  const [devisObjet, setDevisObjet] = useState(local?.devisObjet ?? "");
  const [popupObjet, setPopupObjet] = useState(false);
  const [popupFluide, setPopupFluide] = useState(false);
  const [popupEtat, setPopupEtat] = useState(false);
  const [apresQuestions, setApresQuestions] = useState<"suivant" | "autre">("suivant");
  const etatEquipement = etatsDepuisReponses(devisAEtablir, etatHorsService);
  function etatEquipementAEnregistrer(etats: string[]): string[] {
    return etats.filter((e) => e !== "operationnel");
  }

  // Pôle Dépannage uniquement : un technicien touche souvent plusieurs
  // équipements dans la même visite. Chaque "Autre équipement" referme
  // l'intervention en cours (équipement/compte rendu/fourniture) ici et
  // ramène à l'étape équipement pour la suivante ; obs/photos restent
  // communes à la visite entière.
  const [interventionsSupplementaires, setInterventionsSupplementaires] = useState<InterventionSupplementaireInput[]>(
    brouillon?.interventions_supplementaires ?? [],
  );

  // Devis à plusieurs équipements : même mécanisme que le Dépannage, un
  // seul BI, le prochain équipement du devis étant proposé d'office.
  const devisCourant = devisDuSite.find((d) => d.id === devisId) ?? null;
  // Devis à plusieurs natures : une page par pavé, chacune avec son type.
  const pagesDevis = devisCourant ? pagesDuDevis(devisCourant) : null;
  const modePages = pagesDevis !== null;
  const indexPage = interventionsSupplementaires.length;
  const pageSuivante = pagesDevis?.[indexPage + 1] ?? null;
  const equipementsDuDevis = devisCourant && !modePages
    ? [devisCourant.equipement_id, ...devisCourant.equipements_supplementaires].filter((id): id is string => Boolean(id))
    : [];
  // Tous les équipements du devis doivent être faits avant de continuer,
  // hors équipement supprimé du parc depuis (il bloquerait à vie). Pas de
  // liste pour une Installation neuve : les équipements n'existent pas encore.
  const equipementsRestants = avecNouvelEquipement(pole)
    ? []
    : equipementsDuDevis.filter(
        (id) =>
          id !== equipementId &&
          equipementsSite.some((e) => e.id === id) &&
          !interventionsSupplementaires.some((i) => i.equipement_id === id),
      );
  const resteAFaire = pole !== Poles.depannage && equipementsRestants.length > 0;
  function lieuDuDepannage(d: DepannageEnCours): string {
    if (equipementId && (d.equipements_supplementaires ?? []).includes(equipementId)) {
      return equipementsSite.find((e) => e.id === equipementId)?.localisation || d.lieu_panne;
    }
    return d.lieu_panne;
  }
  const depannageCourant = pole === Poles.depannage ? (depannagesEnCours.find((d) => d.id === depannageId) ?? null) : null;
  const restantsDepannage = depannageCourant
    ? [depannageCourant.equipement_id, ...(depannageCourant.equipements_supplementaires ?? [])].filter(
        (id): id is string =>
          Boolean(id) &&
          id !== equipementId &&
          equipementsSite.some((e) => e.id === id) &&
          !interventionsSupplementaires.some((i) => i.equipement_id === id),
      )
    : [];
  const plusieursEquipements =
    pole === Poles.depannage ||
    avecNouvelEquipement(pole) ||
    equipementsDuDevis.length > 1 ||
    interventionsSupplementaires.length > 0;
  const autreEquipementPossible = !modePages && (pole === Poles.depannage || avecNouvelEquipement(pole) || resteAFaire || Boolean(devisCourant));

  function pageActuelle(): InterventionSupplementaireInput {
    const neuve = avecNouvelEquipement(pole);
    return {
      pole,
      equipement_id: neuve ? null : (equipement?.id ?? null),
      equipement_nom: neuve ? installationNom.trim() || (typeActif?.nom ?? "") : equipement ? equipement.nom : equipementLibre.trim(),
      equipement_groupe: neuve ? installationGroupe.trim() : (equipement?.groupe ?? ""),
      equipement_localisation: neuve ? installationLocalisation.trim() : (equipement?.localisation ?? ""),
      compte_rendu: compteRendu.trim(),
      prestas: [],
      etat_equipement: [],
      materiel_type_equipement_id: typeActif?.id ?? null,
      materiel_champs_en_tete: materielChamps,
      modele_champs: modeleChamps,
      checklist_values: checklistValues,
    };
  }

  function passerPageSuivante() {
    if (!pageSuivante) return;
    setInterventionsSupplementaires((prev) => [...prev, pageActuelle()]);
    const neuve = avecNouvelEquipement(pageSuivante.nature);
    setPole(pageSuivante.nature);
    setEquipementId(pageSuivante.equipementId ?? "");
    setEquipementLibre(!pageSuivante.equipementId && !neuve ? pageSuivante.equipementNom : "");
    setTypeActifId("");
    setMaterielChamps({});
    setInstallationNom(neuve ? pageSuivante.equipementNom : "");
    setInstallationLocalisation(neuve ? pageSuivante.localisation : "");
    setInstallationGroupe("");
    setCompteRendu("");
    setModeleChamps({});
    setChecklistValues({});
    setEtape(1);
  }

  function retour() {
    if (etape > etapeDepart) setEtape(etape - 1);
    else if (modePages && indexPage > 0) {
      setErreur("Les pages précédentes sont déjà validées : le bureau pourra les corriger à la vérification.");
    } else if (searchParams.get("siteId") && pole === Poles.depannage && !retourBrouillon) {
      // Retour à l'écran de choix du site du dépannage.
      router.push(`/bi/depannage?horsContrat=${searchParams.get("horsContrat") ?? "0"}`);
    } else router.push("/");
  }

  function ajouterAutreEquipement(etats: string[]) {
    const nom = avecNouvelEquipement(pole)
      ? installationNom.trim() || (typeActif?.nom ?? "")
      : equipement
        ? equipement.nom
        : equipementLibre.trim();
    if (!nom) return;
    setInterventionsSupplementaires((prev) => [
      ...prev,
      {
        equipement_id: equipement?.id ?? null,
        equipement_nom: nom,
        equipement_groupe: avecNouvelEquipement(pole) ? installationGroupe.trim() : (equipement?.groupe ?? ""),
        equipement_localisation: avecNouvelEquipement(pole) ? installationLocalisation.trim() : (equipement?.localisation ?? ""),
        compte_rendu: compteRendu.trim(),
        prestas: fourniture.filter((p) => p.designation.trim()),
        etat_equipement: etatEquipementAEnregistrer(etats),
        devis_objet: etats.includes("devis_a_etablir") ? devisObjet.trim() : "",
        ...(pole === Poles.remplacementIdentique ? { materiel_champs_en_tete: materielChamps } : {}),
        ...(avecNouvelEquipement(pole)
          ? { materiel_champs_en_tete: materielChamps, materiel_type_equipement_id: typeActif?.id ?? null }
          : {}),
      },
    ]);
    if (pole !== Poles.depannage) {
      setTypeActifId("");
      setMaterielChamps({});
    }
    if (avecNouvelEquipement(pole)) {
      setInstallationNom("");
      setInstallationLocalisation("");
      setInstallationGroupe("");
    }
    setEquipementId(pole === Poles.depannage ? (restantsDepannage[0] ?? "") : (equipementsRestants[0] ?? ""));
    setEquipementLibre("");
    setCompteRendu("");
    setFourniture([{ designation: "", quantite: "" }]);
    setDevisAEtablir(null);
    setDevisObjet("");
    setEtatHorsService(null);
    setEtape(1);
  }

  function retirerAutreEquipement(index: number) {
    setInterventionsSupplementaires((prev) => prev.filter((_, i) => i !== index));
  }

  // Modèle du pôle (voir Référentiel BI) — champs guidés + checklist,
  // consultés en direct à chaque changement de pôle, jamais mis en
  // cache au-delà de cette session de l'assistant.
  const [modele, setModele] = useState<ModeleBI | null>(null);
  const [modeleChamps, setModeleChamps] = useState<Record<string, string>>(brouillon?.modele_champs ?? {});
  const [checklistValues, setChecklistValues] = useState<Record<string, boolean | string>>(
    brouillon?.checklist_values ?? {},
  );

  const premierModeleEffectRef = useRef(true);
  useEffect(() => {
    const premier = premierModeleEffectRef.current;
    premierModeleEffectRef.current = false;
    if (!pole) {
      setModele(null);
      return;
    }
    let annule = false;
    chargerModeleBI(pole).then((m) => {
      if (annule) return;
      setModele(m);
      // Un brouillon repris a déjà ses champs guidés/checklist restaurés
      // (voir useState plus haut) — ne pas les effacer au premier rendu.
      if (!(premier && brouillon)) {
        setModeleChamps({});
        setChecklistValues({});
      }
      if (m?.texte_type && !compteRenduRef.current.trim()) setCompteRendu(m.texte_type);
    });
    return () => {
      annule = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `brouillon` ne change jamais après montage (voir `key` du wizard)
  }, [pole]);

  async function redimensionner(fichier: File, maxDim = 1600): Promise<Blob> {
    const bitmap = await createImageBitmap(fichier);
    const echelle = Math.min(1, maxDim / Math.max(bitmap.width, bitmap.height));
    const largeur = Math.round(bitmap.width * echelle);
    const hauteur = Math.round(bitmap.height * echelle);
    const canvas = document.createElement("canvas");
    canvas.width = largeur;
    canvas.height = hauteur;
    const ctx = canvas.getContext("2d");
    if (!ctx) return fichier;
    ctx.drawImage(bitmap, 0, 0, largeur, hauteur);
    return new Promise((resolve) => canvas.toBlob((b) => resolve(b ?? fichier), "image/jpeg", 0.85));
  }

  /// La photo est aussi gardée sur le téléphone : sans réseau, elle partira
  /// avec le BI.
  /// `horodatage` : date de la photo prise dans la galerie (jour de sa prise de vue).
  async function ajouterPhoto(fichier: File, horodatage = today()) {
    if (photos.length >= 4) return;
    const preview = URL.createObjectURL(fichier);
    const localId = crypto.randomUUID();
    const retirer = () => setPhotos((prev) => prev.filter((p) => p.local_id !== localId));
    setPhotos((prev) => [
      ...prev,
      { type: "defaut", storage_path: "", preview, enCours: true, horodatage, local_id: localId },
    ]);
    let blob: Blob;
    try {
      blob = await redimensionner(fichier);
    } catch {
      retirer();
      return;
    }
    let gardee = false;
    try {
      await ecrireFichier(clePhoto(localId), blob);
      gardee = true;
    } catch {
      // Stockage du téléphone indisponible : envoi direct seulement.
    }
    try {
      const chemin = await televerserPhoto(localId, blob);
      setPhotos((prev) => prev.map((p) => (p.local_id === localId ? { ...p, storage_path: chemin ?? "", enCours: false } : p)));
    } catch (e) {
      if (gardee && estErreurReseau(e)) {
        setPhotos((prev) => prev.map((p) => (p.local_id === localId ? { ...p, enCours: false } : p)));
      } else retirer();
    }
  }

  // ---------- Étape 3 : Techniciens + Dates + Signatures ----------
  const [techniciens, setTechniciens] = useState<string[]>(
    brouillon && brouillon.techniciens.length > 0
      ? brouillon.techniciens
      : [...new Set([nomUtilisateur, ...techniciensCreneau].filter(Boolean))],
  );
  const [heuresJours, setHeuresJours] = useState<HeureJourVisite[]>(
    brouillon?.heures_jours?.length ? brouillon.heures_jours : heuresVisite,
  );
  const totalHeuresJours = heuresJours.reduce((t, h) => t + (Number.isFinite(h.heures) ? h.heures : 0), 0);
  const [dateDebut, setDateDebut] = useState(brouillon?.date_debut || periodeCreneau?.debut || today());
  const [dateFin, setDateFin] = useState(brouillon?.date_fin || periodeCreneau?.fin || today());
  const [dateIntervention, setDateIntervention] = useState(brouillon?.date_intervention || periodeCreneau?.fin || today());
  const [tempsPasse, setTempsPasse] = useState(brouillon?.temps_passe ?? "");
  // Si un temps était déjà saisi sur le brouillon, ne pas le laisser
  // recalculer/écraser par l'effet de temps standard ci-dessous.
  const [tempsManuel, setTempsManuel] = useState(local ? local.tempsManuel : Boolean(brouillon?.temps_passe));
  const [signataire, setSignataire] = useState(brouillon?.signataire ?? "");
  const [signataireTelPortable, setSignataireTelPortable] = useState(brouillon?.signataire_tel_portable ?? "");
  const [signataireTelFixe, setSignataireTelFixe] = useState(brouillon?.signataire_tel_fixe ?? "");
  const [email, setEmail] = useState(brouillon?.email ?? "");
  const sigTechRef = useRef<SignaturePadHandle>(null);
  const sigClientRef = useRef<SignaturePadHandle>(null);
  const [sigTechVide, setSigTechVide] = useState(true);
  const [sigClientVide, setSigClientVide] = useState(true);
  const [nombreDeplacements, setNombreDeplacements] = useState<number | "">(
    local ? local.nombreDeplacements : (brouillon?.nombre_deplacements ?? ""),
  );
  const [sigInitiales] = useState({ tech: local?.sigTech ?? "", client: local?.sigClient ?? "" });
  /// Signatures connues, même quand les pavés ne sont pas affichés.
  const derniereSigRef = useRef({ tech: local?.sigTech ?? "", client: local?.sigClient ?? "" });
  const [alerteHeures, setAlerteHeures] = useState(false);
  const [alerteDeplacements, setAlerteDeplacements] = useState(false);
  const [alerteTechnicien, setAlerteTechnicien] = useState(false);
  const [alerteSignature, setAlerteSignature] = useState(false);
  const [champEnEvidence, setChampEnEvidence] = useState<string | null>(null);
  const [apercuEnCours, setApercuEnCours] = useState(false);
  const [erreurApercu, setErreurApercu] = useState<string | null>(null);
  const tempsPasseRef = useRef<HTMLInputElement>(null);
  const nombreDeplacementsRef = useRef<HTMLInputElement>(null);
  const techniciensRef = useRef<HTMLDivElement>(null);
  const signataireRef = useRef<HTMLInputElement>(null);
  const interlocuteurs = useMemo(() => interlocuteursSite(site), [site]);
  const choixInterlocuteur = (() => {
    const n = interlocuteurs.findIndex((i) => (i.nom ? i.nom === signataire.trim() : i.courriel === email.trim()));
    return n >= 0 ? String(n) : AUTRE_SIGNATAIRE;
  })();
  function choisirInterlocuteur(valeur: string) {
    const i = valeur === AUTRE_SIGNATAIRE ? null : interlocuteurs[Number(valeur)];
    setSignataire(i?.nom ?? "");
    setSignataireTelPortable(i?.portable ?? "");
    setSignataireTelFixe(i?.fixe ?? "");
    setEmail(i?.courriel ?? "");
    if (!i) setTimeout(() => signataireRef.current?.focus(), 0);
  }
  const sigTechZoneRef = useRef<HTMLDivElement>(null);
  const sigClientZoneRef = useRef<HTMLDivElement>(null);

  function pointerVers(ref: { current: HTMLElement | null }, cle: string) {
    ref.current?.scrollIntoView({ behavior: "smooth", block: "center" });
    setChampEnEvidence(cle);
    setTimeout(() => setChampEnEvidence((v) => (v === cle ? null : v)), 2500);
  }

  useEffect(() => {
    if (heuresJours.length > 0) {
      const minutes = Math.round(totalHeuresJours * 60);
      const m = minutes % 60;
      setTempsPasse(`${Math.floor(minutes / 60)}h${m ? String(m).padStart(2, "0") : ""}`);
      return;
    }
    if (tempsManuel) return;
    const base = avecTempsLibre(pole)
      ? ""
      : avecPeriode(pole)
        ? periodeOuvree(dateDebut, dateFin).temps
        : tempsStandard(dateIntervention);
    setTempsPasse(base ? multiplierDuree(base, techniciens.length) : "");
  }, [pole, dateIntervention, dateDebut, dateFin, techniciens.length, tempsManuel, heuresJours.length, totalHeuresJours]);

  // Période : un déplacement par jour ouvré (lundi au vendredi), tant que le
  // technicien n'a pas corrigé lui-même.
  const [deplacementsManuel, setDeplacementsManuel] = useState(local?.deplacementsManuel ?? false);
  useEffect(() => {
    if (!avecPeriode(pole) || deplacementsManuel) return;
    const { jours } = periodeOuvree(dateDebut, dateFin);
    if (jours > 0) setNombreDeplacements(jours);
  }, [pole, dateDebut, dateFin, deplacementsManuel]);

  // Calcul automatique (journée type) à faire confirmer : certains clients ne
  // reçoivent que le matin, ce n'est pas toujours une journée complète.
  const [popupHeures, setPopupHeures] = useState(false);
  const heuresConfirmeesRef = useRef(false);

  function ajouterTechnicien(nom: string) {
    if (!nom || techniciens.includes(nom)) return;
    setTechniciens((prev) => [...prev, nom]);
  }
  function retirerTechnicien(nom: string) {
    setTechniciens((prev) => prev.filter((t) => t !== nom));
  }

  // ==================== Validation des étapes ====================

  const materielComplet = useMemo(() => {
    if (!typeActif) return false;
    return champsPertinents(typeActif)
      .filter((c) => !CHAMPS_MATERIEL_FACULTATIFS_BI.has(c.cle))
      .every((c) => (materielChamps[c.cle] ?? "").trim() !== "");
  }, [typeActif, materielChamps]);

  const { signaler, fenetre: fenetreChampManquant } = useChampManquant();

  const [controleDesenfumage, setControleDesenfumage] = useState(Boolean(brouillon?.controle_desenfumage_fait));
  const siteAvecDesenfumage = equipementsSite.some((e) => FAMILLES_DESENFUMAGE.includes(e.type_equipement_id) && !e.hors_contrat);
  const visiteModifiee = useRef(local ? local.visiteModifiee : Boolean(brouillon?.visite_numero || visiteCreneau));
  const clePropositionVisite = [siteId, [...groupesRetenus].sort().join("|"), [...nonDesservisIds].sort().join("|"), dateDebut, dateFin].join("#");
  useEffect(() => {
    if (pole !== Poles.entretienSousContrat || !siteId || groupesSelectionnes.size === 0 || visiteModifiee.current) return;
    let annule = false;
    proposerVisiteBI({
      siteId,
      groupes: groupesRetenus,
      nonDesservis: equipementsGroupesSelectionnes.filter((e) => nonDesservisIds.has(e.id)).map((e) => e.nom),
      dateDebut,
      dateFin,
    }).then((v) => {
      if (annule || visiteModifiee.current) return;
      setVisiteNumero(String(v.numero));
      setVisiteTotal(String(v.total));
      setVisiteAnnee(String(v.annee));
    });
    return () => {
      annule = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- recalcul seulement quand site, groupes ou dates changent
  }, [pole, clePropositionVisite]);

  function manqueVisite(): [string, CibleChamp] | null {
    if (pole !== Poles.entretienSousContrat) return null;
    const total = Number(visiteTotal);
    if (!Number.isInteger(total) || total < 1 || total > 12) return ["Indique le nombre de visites par an (1 à 12)", "wizard-visite-total"];
    const numero = Number(visiteNumero);
    if (!Number.isInteger(numero) || numero < 1 || numero > total) return [`Indique le n° de la visite (1 à ${total})`, "wizard-visite-numero"];
    const annee = Number(visiteAnnee);
    if (!Number.isInteger(annee) || annee < 2020 || annee > 2100) return ["Indique l'année du contrat (ex : 2026)", "wizard-visite-annee"];
    return null;
  }

  function manqueEtapeClient(): [string, CibleChamp] | null {
    if (!clientNom) return ["Choisis le client", "wizard-client"];
    if (!siteId) return ["Choisis le site", "wizard-site"];
    if (avecAffaire(pole) && !devisId && !sansDevis) return ["Choisis l'affaire (devis commandé)", "wizard-devis"];
    if (avecEquipementObligatoire(pole) && !equipementId) return ["Choisis l'équipement", "wizard-equipement"];
    if (avecNouvelEquipement(pole)) {
      if (!typeActif) return ["Choisis la famille d'équipement", "wizard-famille"];
      if (!installationLocalisation.trim()) return ["Renseigne la localisation", "wizard-localisation"];
    }
    if ((pole === Poles.remplacementIdentique || avecNouvelEquipement(pole)) && !materielComplet) {
      if (!typeActif) return ["Choisis le type du nouveau matériel", "wizard-materiel"];
      const manquant = champsPertinents(typeActif)
        .filter((c) => !CHAMPS_MATERIEL_FACULTATIFS_BI.has(c.cle))
        .find((c) => (materielChamps[c.cle] ?? "").trim() === "");
      return [`Complète les caractéristiques du matériel${manquant ? ` : ${manquant.label}` : ""}`, "wizard-materiel"];
    }
    if (avecGroupesEntretien(pole)) {
      if (groupesSelectionnes.size === 0) return ["Coche au moins un groupe à entretenir", "wizard-groupes"];
      for (const id of nonDesservisIds) {
        if (!(motifsNonDesservi[id] ?? "").trim()) return ["Indique le motif de non-entretien", `wizard-motif-${id}`];
      }
    }
    return manqueVisite();
  }

  const peutAvancerEtapeClient = useMemo(() => {
    if (!siteId) return false;
    if (avecAffaire(pole) && !devisId && !sansDevis) return false;
    if (avecEquipementObligatoire(pole) && !equipementId) return false;
    if (pole === Poles.remplacementIdentique && !materielComplet) return false;
    if (avecNouvelEquipement(pole)) {
      if (!installationLocalisation.trim()) return false;
      if (!materielComplet) return false;
    }
    if (avecGroupesEntretien(pole)) {
      if (groupesSelectionnes.size === 0) return false;
      for (const id of nonDesservisIds) {
        if (!(motifsNonDesservi[id] ?? "").trim()) return false;
      }
    }
    return true;
  }, [siteId, pole, devisId, sansDevis, equipementId, materielComplet, installationLocalisation, groupesSelectionnes, nonDesservisIds, motifsNonDesservi]);

  const photosEnCours = photos.some((p) => p.enCours);

  // Résumé affiché juste avant signature (étape 3) : le client doit
  // voir ce qu'il signe, surtout quand plusieurs équipements ont été
  // traités dans la même visite.
  const recapInterventions =
    pole === Poles.depannage || interventionsSupplementaires.length > 0
      ? [
          ...interventionsSupplementaires,
          {
            pole,
            equipement_nom: avecNouvelEquipement(pole)
              ? installationNom.trim() || (typeActif?.nom ?? "")
              : equipement
                ? equipement.nom
                : equipementLibre.trim(),
            compte_rendu: compteRendu.trim(),
            prestas: fourniture.filter((p) => p.designation.trim()),
            etat_equipement: etatEquipementAEnregistrer(etatEquipement),
          },
        ]
      : [];

  // Titre de la tuile résumé (étape 3) pour les pôles de POLES_AVEC_RESUME
  // — nom + localisation de l'équipement connu, famille posée pour une
  // installation neuve, ou rien pour un pôle sans équipement (le texte
  // du compte rendu suffit alors).
  const titreResume = avecNouvelEquipement(pole)
    ? [typeActif?.nom, installationLocalisation].filter(Boolean).join(" – ")
    : [equipement ? equipement.nom : avecEquipementLibre(pole) ? equipementLibre.trim() : "", equipement?.localisation ?? ""]
        .filter(Boolean)
        .join(" – ");

  // ==================== Construction + envoi ====================

  function construireInput(photosFinales = photos): Parameters<typeof enregistrerBI>[0] {
    const adresseParts = [site?.adresse ?? "", [site?.code_postal ?? "", site?.commune ?? ""].filter(Boolean).join(" ")].filter(
      (s) => s.trim(),
    );

    let equipementNomFinal = "";
    let equipementGroupeFinal = "";
    let equipementLocalisationFinal = "";
    if (avecNouvelEquipement(pole)) {
      equipementNomFinal = installationNom.trim();
      equipementGroupeFinal = installationGroupe.trim();
      equipementLocalisationFinal = installationLocalisation.trim();
    } else if (equipement) {
      equipementNomFinal = equipement.nom;
      equipementGroupeFinal = equipement.groupe;
      equipementLocalisationFinal = equipement.localisation;
    } else if (avecEquipementLibre(pole) && equipementLibre.trim()) {
      equipementNomFinal = equipementLibre.trim();
    }

    const devis = devisDuSite.find((d) => d.id === devisId) ?? null;

    const input = {
      pole,
      site_id: siteId,
      client_nom: site?.nom ?? "",
      site: site?.site ?? "",
      adresse: adresseParts.join(", "),
      email: email.trim(),
      hors_contrat: site?.hors_contrat ?? false,
      equipement_id: avecNouvelEquipement(pole) ? null : (equipement?.id ?? null),
      equipement_nom: equipementNomFinal,
      equipement_groupe: equipementGroupeFinal,
      equipement_localisation: equipementLocalisationFinal,
      devis_id: devis?.id ?? null,
      creneau_id: brouillon?.creneau_id || searchParams.get("creneauId") || null,
      devis_numero: devis?.numero ?? "",
      devis_reference_client: devis?.reference_client ?? "",
      devis_date_commande_client: devis?.date_commande_client ?? "",
      devis_date_devis: devis?.date_devis ?? "",
      materiel_type_equipement_id: typeActif?.id ?? null,
      materiel_champs_en_tete: materielChamps,
      entretien_groupes: groupesRetenus,
      entretien_non_desservis: equipementsGroupesSelectionnes
        .filter((eq) => nonDesservisIds.has(eq.id) && !horsSerie(eq))
        .map((eq) => ({ nom: eq.nom, motif: (motifsNonDesservi[eq.id] ?? "").trim() })),
      visite_numero: pole === Poles.entretienSousContrat && visiteNumero ? Number(visiteNumero) : null,
      visite_total: pole === Poles.entretienSousContrat && visiteTotal ? Number(visiteTotal) : null,
      visite_annee: pole === Poles.entretienSousContrat && visiteAnnee ? Number(visiteAnnee) : null,
      autres_series: pole === Poles.entretienSousContrat ? autresSeriesUtiles : [],
      controle_desenfumage_fait: pole === Poles.entretienSousContrat && siteAvecDesenfumage && controleDesenfumage,
      date_debut: dateDebut,
      date_fin: dateFin,
      date_intervention: dateIntervention,
      temps_passe: avecTempsLibre(pole) ? multiplierDuree(tempsPasse.trim(), techniciens.length) : tempsPasse.trim(),
      heures_jours: heuresJours,
      techniciens,
      technicien_signataire: nomUtilisateur,
      compte_rendu: compteRendu.trim(),
      obs_tech: pole === Poles.depannage ? "" : obsTech.trim(),
      obs_client: obsClient.trim(),
      modele_champs: modeleChamps,
      checklist_values: checklistValues,
      prestas: avecFournitureMateriel(pole) ? fourniture.filter((p) => p.designation.trim()) : [],
      etat_equipement: pole === Poles.depannage ? etatEquipementAEnregistrer(etatEquipement) : [],
      devis_objet: pole === Poles.depannage && devisAEtablir ? devisObjet.trim() : "",
      interventions_supplementaires: interventionsSupplementaires,
      photos: photosServeur(photosFinales.filter((p) => !p.enCours)),
      sig_tech: sigTechRef.current?.getDataUrl() ?? "",
      sig_client: sigClientRef.current?.getDataUrl() ?? "",
      signataire: signataire.trim(),
      signataire_tel_portable: signataireTelPortable.trim(),
      signataire_tel_fixe: signataireTelFixe.trim(),
      depannage_id: depannageId,
      nombre_deplacements: nombreDeplacements === "" ? 1 : nombreDeplacements,
    };
    if (!modePages) return { ...input, pole_principal: "" };

    // BI à plusieurs pages : la première page dans les champs du bon, les
    // suivantes (chacune avec son type) dans interventions_supplementaires.
    const [premiere, ...suivantes] = [...interventionsSupplementaires, pageActuelle()];
    // Même type sur toutes les pages : le BI garde ce type (BI-15-…), sinon PN.
    const typeCommun = [premiere, ...suivantes].every((p) => p.pole === premiere.pole) ? premiere.pole : "";
    return {
      ...input,
      pole: typeCommun || NATURE_MULTIPLE,
      pole_principal: typeCommun ? "" : (premiere.pole ?? ""),
      equipement_id: premiere.equipement_id,
      equipement_nom: premiere.equipement_nom,
      equipement_groupe: premiere.equipement_groupe,
      equipement_localisation: premiere.equipement_localisation,
      materiel_type_equipement_id: premiere.materiel_type_equipement_id ?? null,
      materiel_champs_en_tete: premiere.materiel_champs_en_tete ?? {},
      modele_champs: premiere.modele_champs ?? {},
      checklist_values: premiere.checklist_values ?? {},
      compte_rendu: premiere.compte_rendu,
      prestas: [],
      etat_equipement: [],
      interventions_supplementaires: suivantes,
    };
  }

  // L'onglet s'ouvre avant l'appel réseau, sinon les navigateurs le
  // bloquent. Android n'affiche pas un PDF en mémoire dans un onglet :
  // il est téléchargé puis ouvert depuis la notification.
  async function ouvrirApercu() {
    setErreurApercu(null);
    setApercuEnCours(true);
    const onglet = /android/i.test(navigator.userAgent) ? null : window.open("", "_blank");
    try {
      const reponse = await fetch("/bi/apercu", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...construireInput(), sig_tech: "", sig_client: "", photos: [] }),
      });
      const estPdf = reponse.headers.get("Content-Type")?.includes("application/pdf");
      if (!reponse.ok || !estPdf) throw new Error("apercu");

      const url = URL.createObjectURL(await reponse.blob());
      if (onglet) {
        onglet.location.href = url;
      } else {
        const lien = document.createElement("a");
        lien.href = url;
        lien.download = "Apercu-BI.pdf";
        lien.click();
      }
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch {
      onglet?.close();
      setErreurApercu("Aperçu indisponible (connexion ?). La signature reste possible.");
    } finally {
      setApercuEnCours(false);
    }
  }

  // Dépannage : les 2 questions d'état sont posées à chaque sortie de
  // l'étape "Compte rendu" (Suivant ou Autre équipement), pour qu'aucun
  // équipement ne parte sans réponse et qu'une réponse reste corrigeable.
  function poserQuestions(apres: "suivant" | "autre") {
    setApresQuestions(apres);
    // Fiche d'intervention CERFA obligatoire dès qu'on manipule le fluide
    // d'un équipement soumis : on le demande avant les autres questions.
    if (equipement && etatCerfa(equipement.type_equipement_id, equipement.champs_en_tete)) setPopupFluide(true);
    else setPopupDevis(true);
  }

  function repondreFluide(manipule: boolean) {
    setPopupFluide(false);
    if (manipule && equipement) window.open(`/cerfa/nouveau?equipementId=${equipement.id}&retour=fermer`, "_blank", "noopener");
    setPopupDevis(true);
  }

  function avancerEtape() {
    if (etape === 1 && (!peutAvancerEtapeClient || manqueVisite())) {
      const manque = manqueEtapeClient();
      signaler(manque?.[0] ?? "Il manque une information pour continuer", manque?.[1] ?? null);
      return;
    }
    if (etape === 2 && resteAFaire) {
      signaler(
        "Ce devis couvre d'autres équipements",
        "wizard-autre-equipement",
        { detail: "Renseigne-les tous avec « Autre équipement » avant de continuer." },
      );
      return;
    }
    if (etape === 2 && pole === Poles.depannage) {
      poserQuestions("suivant");
      return;
    }
    setEtape(etape + 1);
  }

  function repondreDevis(reponse: boolean, confirme = false) {
    setPopupDevis(false);
    setRelanceDevis(null);
    const indice = !reponse && !confirme ? indiceDevisDans(compteRendu) : null;
    if (indice) {
      setRelanceDevis(indice);
      return;
    }
    if (reponse) {
      if (!devisObjet.trim()) setDevisObjet(objetDevisPropose(compteRendu));
      setPopupObjet(true);
      return;
    }
    setDevisObjet("");
    setDevisAEtablir(false);
    setPopupEtat(true);
  }

  function validerObjetDevis() {
    if (!devisObjet.trim()) return;
    setPopupObjet(false);
    setDevisAEtablir(true);
    setPopupEtat(true);
  }

  function repondreEtat(horsService: boolean) {
    setEtatHorsService(horsService);
    setPopupEtat(false);
    if (apresQuestions === "autre") ajouterAutreEquipement(etatsDepuisReponses(devisAEtablir, horsService));
    else setEtape(etape + 1);
  }

  // BI Entretien sous contrat : équipements sans relevé technique, signalés
  // (sans bloquer) à la transmission.
  const [relevesManquants, setRelevesManquants] = useState<EquipementVisite[]>([]);
  const relevesParGroupe: [string, string][] = [
    ...relevesManquants.reduce((m, e) => m.set(groupeEntretien(e.groupe), (m.get(groupeEntretien(e.groupe)) ?? 0) + 1), new Map<string, number>()),
  ].map(([g, n]) => [g, String(n)]);
  const [horsContratAFacturer, setHorsContratAFacturer] = useState<{ id: string; nom: string }[]>([]);
  const [popupHorsContrat, setPopupHorsContrat] = useState(false);

  /// Le BI d'entretien est sauvegardé en brouillon, puis le BI à facturer
  /// s'ouvre pré-rempli ; une fois transmis, on revient sur ce brouillon.
  function ouvrirBiAFacturer() {
    setPopupHorsContrat(false);
    startEnregistrement(async () => {
      let res: Awaited<ReturnType<typeof enregistrerBI>>;
      try {
        const photosFinales = await televerserPhotosLocales(photos);
        setPhotos(photosFinales);
        res = await enregistrerBI(construireInput(photosFinales), "brouillon", brouillonId ?? undefined);
      } catch (e) {
        if (!estErreurReseau(e)) throw e;
        signaler("Pas de réseau", null, {
          detail: "Le BI à facturer ne peut pas être préparé maintenant. Ta saisie est gardée sur ce téléphone : réessaie dès que le réseau revient.",
        });
        return;
      }
      if (!res.ok || !res.id) {
        setErreur(res.ok ? "Enregistrement impossible." : res.erreur);
        return;
      }
      // Le BI d'entretien est au bureau en brouillon : rien à garder ici.
      finiRef.current = true;
      await effacerBrouillon(CLE_BROUILLON_BI);
      const params = new URLSearchParams({
        pole: Poles.entretienHorsContrat,
        siteId,
        equipementIds: horsContratAFacturer.map((e) => e.id).join(","),
        noms: horsContratAFacturer.map((e) => e.nom).join("|"),
        facturable: "1",
        retour: res.id,
      });
      router.push(`/bi/nouveau?${params.toString()}`);
    });
  }
  const [popupReleves, setPopupReleves] = useState(false);
  const relevesConfirmesRef = useRef(false);

  function soumettre(statut: "brouillon" | "averif") {
    if (statut === "averif" && (resteAFaire || pageSuivante)) {
      signaler("Ce devis couvre d'autres équipements", null, {
        detail: "Renseigne-les tous avant de transmettre le BI.",
      });
      return;
    }
    if (statut === "averif" && tempsPasse.trim() === "") {
      setAlerteHeures(true);
      return;
    }
    if (statut === "averif" && nombreDeplacements === "") {
      setAlerteDeplacements(true);
      return;
    }
    if (statut === "averif" && techniciens.length === 0) {
      setAlerteTechnicien(true);
      return;
    }
    if (statut === "averif" && (signataire.trim() === "" || sigTechVide || sigClientVide)) {
      setAlerteSignature(true);
      return;
    }
    if (statut === "averif" && pole === Poles.entretienSousContrat && horsContratAFacturer.length > 0) {
      setPopupHorsContrat(true);
      return;
    }
    if (statut === "averif" && !heuresConfirmeesRef.current) {
      setPopupHeures(true);
      return;
    }
    if (
      statut === "averif" &&
      pole === Poles.entretienSousContrat &&
      relevesManquants.length > 0 &&
      !relevesConfirmesRef.current
    ) {
      setPopupReleves(true);
      return;
    }
    setErreur(null);
    setBrouillonConfirme(false);
    startEnregistrement(async () => {
      let photosFinales = photos;
      let res: Awaited<ReturnType<typeof enregistrerBI>>;
      try {
        photosFinales = await televerserPhotosLocales(photos);
        if (photosFinales.some((p, i) => p !== photos[i]) || photosFinales.length !== photos.length) setPhotos(photosFinales);
        res = await enregistrerBI({ ...construireInput(photosFinales), cle_envoi: cleEnvoi }, statut, brouillonId ?? undefined);
      } catch (e) {
        if (!estErreurReseau(e)) throw e;
        if (statut === "brouillon") {
          signaler("Pas de réseau : brouillon non enregistré au bureau", null, {
            detail: "Ta saisie est gardée sur ce téléphone. Enregistre-la ou transmets-la dès que le réseau revient.",
          });
          return;
        }
        await mettreEnAttente(photosFinales);
        return;
      }
      if (!res.ok) {
        setErreur(res.erreur);
        return;
      }
      if (statut === "brouillon") {
        enregistreRef.current = empreinte();
        await effacerBrouillon(CLE_BROUILLON_BI);
        // Reste sur l'assistant : le technicien est encore sur le
        // chantier, "Enregistrer brouillon" n'est qu'une sauvegarde de
        // ce qu'il a déjà saisi, pas une sortie de l'assistant. Les
        // clics suivants mettent à jour ce même brouillon (jamais une
        // nouvelle ligne).
        setBrouillonId(res.id ?? null);
        setBrouillonConfirme(true);
        return;
      }
      finiRef.current = true;
      await effacerBrouillon(CLE_BROUILLON_BI);
      await effacerPhotosLocales(photosFinales);
      router.push(retourBrouillon ? `/bi/nouveau?brouillonId=${retourBrouillon}` : "/");
      router.refresh();
    });
  }

  /// Signé sans réseau : le BI complet (signatures comprises) est gardé sur
  /// le téléphone et transmis au bureau dès le retour du réseau.
  async function mettreEnAttente(photosFinales: typeof photos) {
    const envoi: BiEnAttente = {
      input: { ...construireInput(photosFinales), cle_envoi: cleEnvoi },
      photos: photosFinales.map(({ type, storage_path, horodatage, local_id }) => ({ type, storage_path, horodatage, local_id })),
      brouillonId,
    };
    try {
      await ajouterEnvoi("bi", libelleSaisie, envoi);
    } catch {
      signaler("Pas de réseau", null, {
        detail: "Ce téléphone ne peut pas garder le BI. Ne quitte pas cet écran et réessaie dès que le réseau revient.",
      });
      return;
    }
    finiRef.current = true;
    await effacerBrouillon(CLE_BROUILLON_BI);
    setMisEnAttente(true);
  }

  // ==================== Saisie gardée sur le téléphone ====================

  const libelleSaisie = `BI ${labelPole(pole)} — ${[site?.nom, site?.site].filter(Boolean).join(" — ")}`;

  function instantaneBrut(): InstantaneBI {
    if (sigTechRef.current) derniereSigRef.current.tech = sigTechRef.current.getDataUrl();
    if (sigClientRef.current) derniereSigRef.current.client = sigClientRef.current.getDataUrl();
    const neuve = avecNouvelEquipement(pole);
    return {
      brouillon: {
        id: brouillonId ?? "",
        pole,
        site_id: siteId,
        depannage_id: depannageId,
        creneau_id: brouillon?.creneau_id || searchParams.get("creneauId") || null,
        equipement_id: neuve ? null : equipementId || null,
        equipement_nom: neuve ? installationNom : equipementLibre,
        equipement_groupe: installationGroupe,
        equipement_localisation: installationLocalisation,
        devis_id: devisId || null,
        materiel_type_equipement_id: typeActifId || null,
        materiel_champs_en_tete: materielChamps,
        entretien_groupes: groupesRetenus,
        entretien_non_desservis: [],
        visite_numero: visiteNumero ? Number(visiteNumero) : null,
        visite_total: visiteTotal ? Number(visiteTotal) : null,
        visite_annee: visiteAnnee ? Number(visiteAnnee) : null,
        autres_series: autresSeriesUtiles,
        controle_desenfumage_fait: controleDesenfumage,
        date_debut: dateDebut,
        date_fin: dateFin,
        date_intervention: dateIntervention,
        temps_passe: tempsPasse,
        heures_jours: heuresJours,
        techniciens,
        compte_rendu: compteRendu,
        obs_tech: obsTech,
        obs_client: obsClient,
        modele_champs: modeleChamps,
        checklist_values: checklistValues,
        prestas: fourniture,
        etat_equipement: [],
        interventions_supplementaires: interventionsSupplementaires,
        photos: photos
          .filter((p) => p.storage_path || p.local_id)
          .map(({ type, storage_path, horodatage, local_id, preview }) => ({
            type,
            storage_path,
            horodatage,
            local_id,
            preview: preview.startsWith("blob:") ? "" : preview,
          })),
        signataire,
        signataire_tel_portable: signataireTelPortable,
        signataire_tel_fixe: signataireTelFixe,
        email,
        nombre_deplacements: nombreDeplacements === "" ? 1 : nombreDeplacements,
      },
      extras: {
        etape,
        sansDevis,
        retour: retourBrouillon,
        cleEnvoi,
        nonDesservisIds: [...nonDesservisIds],
        motifs: motifsNonDesservi,
        devisAEtablir,
        devisObjet,
        etatHorsService,
        tempsManuel,
        deplacementsManuel,
        visiteModifiee: visiteModifiee.current,
        nombreDeplacements,
        sigTech: derniereSigRef.current.tech,
        sigClient: derniereSigRef.current.client,
      },
    };
  }

  function empreinte(s = instantaneBrut()): string {
    return JSON.stringify({ ...s, brouillon: { ...s.brouillon, id: "" }, extras: { ...s.extras, etape: 0 } });
  }

  useSauvegardeLocale(
    CLE_BROUILLON_BI,
    libelleSaisie,
    sauvegardeActive && !!siteId && !misEnAttente,
    () => {
      if (finiRef.current) return null;
      const s = instantaneBrut();
      if (enregistreRef.current && empreinte(s) === enregistreRef.current) return null;
      return s;
    },
    [
      etape, pole, siteId, devisId, equipementId, typeActifId, materielChamps, installationNom, installationLocalisation,
      installationGroupe, equipementLibre, groupesSelectionnes, nonDesservisIds, motifsNonDesservi, compteRendu, obsTech,
      obsClient, photos, fourniture, devisAEtablir, etatHorsService, interventionsSupplementaires, modeleChamps,
      checklistValues, techniciens, heuresJours, dateDebut, dateFin, dateIntervention, tempsPasse, signataire, signataireTelPortable,
      signataireTelFixe, email, nombreDeplacements, visiteNumero, visiteTotal, visiteAnnee, autresSeries, brouillonId, depannageId,
      sigTechVide, sigClientVide,
    ],
  );

  // ==================== UI ====================

  if (misEnAttente) {
    return (
      <div className="mx-auto max-w-xl rounded-2xl border border-amber-300 bg-amber-50 p-6 text-center">
        <CloudOff className="mx-auto h-10 w-10 text-amber-600" />
        <p className="mt-3 text-base font-bold text-amber-900">Pas de réseau : BI gardé sur ce téléphone</p>
        <p className="mt-1 text-sm text-amber-900">
          Il sera transmis au bureau tout seul dès le retour du réseau (pastille en haut de l&apos;écran). D&apos;ici là,
          ne vide pas les données de l&apos;appli sur ce téléphone.
        </p>
        {retourBrouillon && (
          <p className="mt-2 text-sm text-amber-900">Le BI d&apos;entretien sera à reprendre depuis ton planning.</p>
        )}
        <Link
          href="/"
          className="mt-5 inline-block rounded-xl bg-amber-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-amber-700"
        >
          Retour à l&apos;accueil
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl">
      <div className="mb-4 flex items-center gap-3">
        <button
          onClick={retour}
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white text-slate-600 shadow-sm hover:bg-slate-50"
        >
          <ArrowLeft className="h-4 w-4" strokeWidth={2.5} />
        </button>
        <div className="flex-1">
          <p className="text-sm font-bold text-slate-900">
            Bon d&apos;intervention — Étape {etape - etapeDepart + 1}/{TOTAL_ETAPES - etapeDepart}
          </p>
          {modePages && etape < TOTAL_ETAPES - 1 && (
            <p className="text-xs font-semibold text-violet-700">
              Page {indexPage + 1}/{pagesDevis?.length} · {labelPole(pole)}
            </p>
          )}
          <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-violet-100">
            <div
              className={`h-full ${ACCENT}`}
              style={{ width: `${((etape - etapeDepart + 1) / (TOTAL_ETAPES - etapeDepart)) * 100}%` }}
            />
          </div>
        </div>
      </div>

      {erreur && <p className="mb-4 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">{erreur}</p>}

      {etape === 1 && (
        <div className="space-y-4">
          <div
            className="rounded-xl border px-3.5 py-2.5"
            style={{ borderColor: `${COULEURS_POLES[pole]}66`, backgroundColor: `${COULEURS_POLES[pole]}1a` }}
          >
            <p className="text-sm font-bold" style={{ color: COULEURS_POLES[pole] }}>
              {labelPole(pole)}
            </p>
          </div>

          {brouillon && (
            <div className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-2.5">
              <p className="text-sm font-semibold text-amber-800">Brouillon repris — rien n&apos;a été perdu.</p>
            </div>
          )}

          {pole === Poles.depannage && depannageId && (
            <div className="flex items-center justify-between gap-2 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm">
              <p className="text-sm text-slate-700">
                Pré-rempli depuis le dépannage{" "}
                <span className="font-bold">
                  N°{depannagesEnCours.find((d) => d.id === depannageId)?.numero}
                </span>
              </p>
              <button onClick={annulerDepannage} className="shrink-0 text-xs font-semibold text-slate-500 hover:text-slate-700">
                Annuler
              </button>
            </div>
          )}

          <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm">
            <ChoixClientSite
              sites={sitesFiltres}
              clientNom={clientNom}
              siteId={siteId}
              idClient="wizard-client"
              idSite="wizard-site"
              onChange={(choix) => {
                setClientNom(choix.clientNom);
                setSiteId(choix.siteId);
              }}
            />
          </div>

          {siteId && avecAffaire(pole) && !sansDevis && (
            <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm">
              <label className="mb-1 block text-xs font-medium text-slate-600">Affaire (devis commandé)</label>
              <ListeRecherche
                id="wizard-devis"
                valeur={devisId}
                disabled={chargementSite}
                placeholder={chargementSite ? "Chargement..." : "Tape pour chercher l'affaire"}
                vide="Aucune affaire trouvée"
                options={devisDuSite.map((d) => ({
                  valeur: d.id,
                  label: `${d.numero || "(sans référence)"} — ${d.libelle}`,
                }))}
                onChange={(id) => {
                  setDevisId(id);
                  const d = devisDuSite.find((x) => x.id === id);
                  const pages = d ? pagesDuDevis(d) : null;
                  if (pages) {
                    setPole(pages[0].nature);
                    setEquipementId(pages[0].equipementId ?? "");
                    return;
                  }
                  if (!avecNouvelEquipement(pole) && !avecEquipementLibre(pole) && !equipementId) {
                    if (d?.equipement_id) setEquipementId(d.equipement_id);
                  }
                }}
              />
              {devisId && devisDuSite.find((d) => d.id === devisId)?.libelle && (
                <p className="mt-1.5 text-xs text-slate-600">{devisDuSite.find((d) => d.id === devisId)?.libelle}</p>
              )}
              {!chargementSite && devisDuSite.length === 0 && siteId && (
                <p className="mt-1.5 text-xs text-amber-700">
                  Aucune affaire de cette nature pour ce site — importer un devis depuis le module Devis.
                </p>
              )}
            </div>
          )}

          {siteId && avecGroupesEntretien(pole) && (
            <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm">
              <p id="wizard-groupes" className="mb-2 text-xs font-medium text-slate-600">Groupes à entretenir</p>
              {groupesPassage.length > 0 && (
                <p className="mb-2 rounded-lg bg-teal-50 px-3 py-2 text-xs text-teal-800">
                  Prévu pour ce passage : <strong>{groupesPassage.join(", ")}</strong>. Coche d&apos;autres groupes si tu as le temps, décoche ce que tu
                  n&apos;as pas pu faire.
                </p>
              )}
              {equipementsReserves.length > 0 && (
                <p className="mb-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">
                  {equipementsReserves.length} équipement{equipementsReserves.length > 1 ? "s" : ""} réservé{equipementsReserves.length > 1 ? "s" : ""} au
                  technicien ({[...new Set(equipementsReserves.map((e) => groupeEntretien(e.groupe)))].join(", ")}) : pas dans ce BI.
                </p>
              )}
              {equipementsSite.length === 0 ? (
                <p className="text-sm text-slate-400">Aucun équipement enregistré sur ce site.</p>
              ) : (
                <div className="space-y-1.5">
                  {groupesDisponibles.map((groupe) => (
                    <label key={groupe} className="flex items-center gap-2 text-sm">
                      <input
                        type="checkbox"
                        checked={groupesSelectionnes.has(groupe)}
                        onChange={(e) => toggleGroupe(groupe, e.target.checked)}
                        className="h-4 w-4 accent-violet-600"
                      />
                      {groupe}{" "}
                      {groupesDuPassage.has(groupe) && (
                        <span className="rounded-full bg-teal-100 px-1.5 py-0.5 text-[10px] font-bold text-teal-700">ce passage</span>
                      )}{" "}
                      <span className="text-xs text-slate-400">
                        ({equipementsSite.filter((e) => groupeEntretien(e.groupe) === groupe).length} équipement(s))
                      </span>
                    </label>
                  ))}
                </div>
              )}
              {groupesSelectionnes.size > 0 && equipementsGroupesSelectionnes.length > 0 && (
                <div className="mt-3 space-y-2 border-t border-slate-100 pt-3">
                  <button
                    type="button"
                    onClick={() => setBlocNonEntretenusOuvert((v) => !v)}
                    className="flex w-full items-center justify-between gap-2 text-left text-base font-bold text-red-600"
                  >
                    <span>
                      Équipements non entretenus (optionnel)
                      {nonDesservisIds.size > 0 && <span className="ml-1 text-sm">— {nonDesservisIds.size} coché{nonDesservisIds.size > 1 ? "s" : ""}</span>}
                    </span>
                    <span className="text-sm">{blocNonEntretenusOuvert || nonDesservisIds.size > 0 ? "▾ replier" : "▸ afficher"}</span>
                  </button>
                  {(blocNonEntretenusOuvert || nonDesservisIds.size > 0) &&
                  [...new Set(equipementsGroupesSelectionnes.filter((eq) => !horsSerie(eq)).map((eq) => groupeEntretien(eq.groupe)))]
                    .sort((a, b) => a.localeCompare(b, "fr"))
                    .map((nomGroupe) => {
                    const duGroupe = equipementsGroupesSelectionnes.filter((eq) => !horsSerie(eq) && groupeEntretien(eq.groupe) === nomGroupe);
                    const cochesGroupe = duGroupe.filter((eq) => nonDesservisIds.has(eq.id)).length;
                    const ouvert = groupesNonEntretenusOuverts.has(nomGroupe) || cochesGroupe > 0;
                    return (
                    <div key={nomGroupe} className="space-y-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          setGroupesNonEntretenusOuverts((s) => {
                            const n = new Set(s);
                            if (n.has(nomGroupe)) n.delete(nomGroupe);
                            else n.add(nomGroupe);
                            return n;
                          })
                        }
                        className="flex w-full items-center justify-between gap-2 rounded-lg bg-slate-50 px-2 py-1.5 text-left text-sm font-bold text-blue-700"
                      >
                        <span>
                          {nomGroupe} <span className="font-normal text-slate-500">({duGroupe.length})</span>
                          {cochesGroupe > 0 && <span className="ml-1 text-red-600">— {cochesGroupe} non entretenu{cochesGroupe > 1 ? "s" : ""}</span>}
                        </span>
                        <span>{ouvert ? "▾" : "▸"}</span>
                      </button>
                  {ouvert && duGroupe
                    .sort((a, b) => a.nom.localeCompare(b.nom, "fr", { numeric: true }))
                    .map((eq) => (
                    <div key={eq.id} className="pl-2">
                      <label className="flex items-center gap-2 text-sm">
                        <input
                          type="checkbox"
                          checked={nonDesservisIds.has(eq.id)}
                          onChange={() => toggleNonDesservi(eq)}
                          className="h-4 w-4 accent-red-600"
                        />
                        {eq.nom}
                      </label>
                      {nonDesservisIds.has(eq.id) && (
                        <input
                          id={`wizard-motif-${eq.id}`}
                          value={motifsNonDesservi[eq.id] ?? ""}
                          onChange={(e) => setMotifsNonDesservi((prev) => ({ ...prev, [eq.id]: e.target.value }))}
                          placeholder="Motif de non-entretien"
                          className="mt-1 ml-6 w-[calc(100%-1.5rem)] rounded-lg border border-slate-200 px-3 py-1.5 text-sm outline-none focus:border-violet-600"
                        />
                      )}
                    </div>
                  ))}
                    </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {siteId && pole === Poles.entretienSousContrat && groupesSelectionnes.size > 0 && (
            <div className="rounded-2xl border border-teal-200 bg-teal-50/60 p-4 shadow-sm">
              <p className="mb-2 text-xs font-bold uppercase tracking-wide text-teal-700">Visite d&apos;entretien</p>
              <div className="flex flex-wrap items-end gap-2 text-sm">
                <span className="pb-2 text-slate-600">Visite n°</span>
                <input
                  id="wizard-visite-numero"
                  value={visiteNumero}
                  onChange={(e) => {
                    visiteModifiee.current = true;
                    setVisiteNumero(e.target.value);
                  }}
                  inputMode="numeric"
                  className="w-14 rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-center text-sm outline-none focus:border-violet-600"
                />
                <span className="pb-2 text-slate-600">de</span>
                <input
                  id="wizard-visite-total"
                  value={visiteTotal}
                  onChange={(e) => {
                    visiteModifiee.current = true;
                    setVisiteTotal(e.target.value);
                  }}
                  inputMode="numeric"
                  className="w-14 rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-center text-sm outline-none focus:border-violet-600"
                />
                <span className="pb-2 text-slate-600">— année</span>
                <input
                  id="wizard-visite-annee"
                  value={visiteAnnee}
                  onChange={(e) => {
                    visiteModifiee.current = true;
                    setVisiteAnnee(e.target.value);
                  }}
                  inputMode="numeric"
                  className="w-20 rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-center text-sm outline-none focus:border-violet-600"
                />
              </div>
              <p className="mt-1.5 text-[11px] text-slate-500">
                {visiteCreneau ? "Visite du créneau" : "Proposée d'après les visites déjà faites"} — corrige si ce n&apos;est pas la bonne.
              </p>
              <AutresSeries
                frequences={compterFrequences(equipementsGroupesSelectionnes.filter((e) => !e.hors_contrat).map(freqDe))}
                totalPrincipal={Number(visiteTotal)}
                autres={autresSeriesUtiles}
                onChange={setAutresSeries}
              />
              {equipementsGroupesSelectionnes.some(horsSerie) && (
                <p className="mt-2 text-xs font-semibold text-amber-700">
                  {equipementsGroupesSelectionnes.filter(horsSerie).length} équipement(s) des groupes cochés ne sont pas prévus à cette visite (autre
                  fréquence) : ils ne seront pas comptés.
                </p>
              )}
              {siteAvecDesenfumage && (
                <label className="mt-3 flex items-start gap-2 rounded-xl border border-orange-200 bg-orange-50 px-3 py-2.5 text-sm text-slate-800">
                  <input
                    type="checkbox"
                    checked={controleDesenfumage}
                    onChange={(e) => setControleDesenfumage(e.target.checked)}
                    className="mt-0.5 h-5 w-5 shrink-0 accent-orange-600"
                  />
                  <span>
                    <span className="font-semibold">Contrôle désenfumage fait</span>
                    <span className="block text-xs text-slate-500">Contrôle annuel de tout le désenfumage du site, fait pendant cette intervention.</span>
                  </span>
                </label>
              )}
            </div>
          )}

          {siteId && avecEquipementObligatoire(pole) && (
            <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm">
              <label className="mb-1 block text-xs font-medium text-slate-600">Équipement</label>
              <div id="wizard-equipement">
                <SelectEquipement equipements={equipementsSite} value={equipementId} onChange={setEquipementId} disabled={chargementSite} />
              </div>
              {equipement && (
                <InfosEquipement
                  equipement={equipement}
                  siteId={siteId}
                  type={typesEquipement.find((t) => t.id === equipement.type_equipement_id)}
                  onModifie={(champs) =>
                    setEquipementsSite((prev) => prev.map((e) => (e.id === equipement.id ? { ...e, champs_en_tete: champs } : e)))
                  }
                />
              )}
              {equipement && (
                <div className="mt-2">
                  <RepereCerfa
                    typeEquipementId={equipement.type_equipement_id}
                    champs={equipement.champs_en_tete}
                    equipementId={equipement.id}
                    avecBouton
                    nouvelOnglet
                  />
                </div>
              )}
              {equipement && pole === Poles.remplacementIdentique && (
                <div id="wizard-materiel" className="mt-3 space-y-3 border-t border-slate-100 pt-3">
                  <p className="text-xs font-medium text-slate-600">Nouveau matériel</p>
                  <TypeActifSelector
                    typesEquipement={typesEquipement}
                    typeActifId={typeActifId}
                    forceTypeId={equipement.type_equipement_id}
                    onChange={(id) => {
                      setTypeActifId(id);
                      // Remplacement à l'identique : le nouveau matériel reprend
                      // par défaut les caractéristiques de l'ancien équipement
                      // (déjà connues), modifiables si le remplaçant diffère.
                      setMaterielChamps({
                        dateMES: today(),
                        typeEquipement2: champTexte(equipement.champs_en_tete, "typeEquipement2"),
                        typeEquipement3: champTexte(equipement.champs_en_tete, "typeEquipement3"),
                        puissance: champTexte(equipement.champs_en_tete, "puissance"),
                        tensionAlim: champTexte(equipement.champs_en_tete, "tensionAlim"),
                      });
                    }}
                  />
                  {typeActif?.type_equipement1_fixe && (
                    <TypeEquipementSelects
                      typeEquipement1Fixe={typeActif.type_equipement1_fixe}
                      references={references}
                      champsEnTete={materielChamps}
                      setChampsEnTete={setMaterielChampsTypeEquipement}
                    />
                  )}
                  {champsPertinents(typeActif).map((champ) => (
                    <ChampEnTeteField
                      key={champ.cle}
                      familleId={typeActif?.id}
                      champ={champ}
                      valeur={materielChamps[champ.cle]}
                      onChange={(v) => setMaterielChamps((prev) => ({ ...prev, [champ.cle]: v }))}
                    />
                  ))}
                </div>
              )}
            </div>
          )}

          {siteId && avecNouvelEquipement(pole) && (
            <div className="space-y-3 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm">
              <p className="text-xs font-medium text-slate-600">Nouvel équipement à installer</p>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">Famille d&apos;équipement</label>
                <ListeRecherche
                  id="wizard-famille"
                  valeur={typeActifId}
                  placeholder="Tape pour chercher la famille"
                  options={typesEquipement.map((t) => ({ valeur: t.id, label: t.nom }))}
                  onChange={(id) => {
                    setTypeActifId(id);
                    setMaterielChamps({ dateMES: today() });
                  }}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">Localisation</label>
                <input
                  id="wizard-localisation"
                  value={installationLocalisation}
                  onChange={(e) => setInstallationLocalisation(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-violet-600"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">Groupe (optionnel)</label>
                {groupesDisponibles.length > 0 ? (
                  <select
                    value={installationGroupe}
                    onChange={(e) => setInstallationGroupe(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-violet-600"
                  >
                    <option value="">—</option>
                    {groupesDisponibles.map((g) => (
                      <option key={g} value={g}>
                        {g}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    value={installationGroupe}
                    onChange={(e) => setInstallationGroupe(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-violet-600"
                  />
                )}
              </div>
              {typeActif && (
                <div id="wizard-materiel" className="space-y-3 border-t border-slate-100 pt-3">
                  <p className="text-xs font-medium text-slate-600">Caractéristiques du matériel</p>
                  {typeActif.type_equipement1_fixe && (
                    <TypeEquipementSelects
                      typeEquipement1Fixe={typeActif.type_equipement1_fixe}
                      references={references}
                      champsEnTete={materielChamps}
                      setChampsEnTete={setMaterielChampsTypeEquipement}
                    />
                  )}
                  {champsPertinents(typeActif).map((champ) => (
                    <ChampEnTeteField
                      key={champ.cle}
                      familleId={typeActif?.id}
                      champ={champ}
                      valeur={materielChamps[champ.cle]}
                      onChange={(v) => setMaterielChamps((prev) => ({ ...prev, [champ.cle]: v }))}
                    />
                  ))}
                </div>
              )}
            </div>
          )}

          {plusieursEquipements && interventionsSupplementaires.length > 0 && (
            <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm">
              <p className="mb-1.5 text-xs font-medium text-slate-600">Déjà renseignés sur cette visite</p>
              <div className="space-y-1.5">
                {interventionsSupplementaires.map((inter, i) => (
                  <div key={i} className="flex items-center justify-between gap-2 rounded-lg bg-slate-50 px-3 py-2 text-sm">
                    <span className="min-w-0 truncate font-medium text-slate-700">{inter.equipement_nom}</span>
                    {!modePages && (
                      <button onClick={() => retirerAutreEquipement(i)} className="shrink-0 text-red-500">
                        <X className="h-4 w-4" strokeWidth={2} />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {siteId && avecEquipementOptionnel(pole) && (
            <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm">
              <label className="mb-1 block text-xs font-medium text-slate-600">Équipement (optionnel)</label>
              <SelectEquipement equipements={equipementsSite} value={equipementId} onChange={setEquipementId} disabled={chargementSite} />
              {equipement && (
                <InfosEquipement
                  equipement={equipement}
                  siteId={siteId}
                  type={typesEquipement.find((t) => t.id === equipement.type_equipement_id)}
                  onModifie={(champs) =>
                    setEquipementsSite((prev) => prev.map((e) => (e.id === equipement.id ? { ...e, champs_en_tete: champs } : e)))
                  }
                />
              )}
              {equipement && (
                <div className="mt-2">
                  <RepereCerfa
                    typeEquipementId={equipement.type_equipement_id}
                    champs={equipement.champs_en_tete}
                    equipementId={equipement.id}
                    avecBouton
                    nouvelOnglet
                  />
                </div>
              )}
              {avecEquipementLibre(pole) && !equipementId && (
                <input
                  value={equipementLibre}
                  onChange={(e) => setEquipementLibre(e.target.value)}
                  placeholder="Ou décrire l'équipement (ex : calorifuge, purgeur)"
                  className="mt-2 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-violet-600"
                />
              )}
            </div>
          )}
        </div>
      )}

      {etape === 2 && (
        <div className="space-y-4">
          {pole === Poles.entretienSousContrat && siteId && site && (
            <RelevesVisite
              visite={libelleVisiteBI ? `V${libelleVisiteBI.slice(1)}` : ""}
              series={seriesBI}
              visiteAnnee={Number(visiteAnnee) || null}
              siteId={siteId}
              site={{ nom: site.nom, site: site.site }}
              equipements={equipementsGroupesSelectionnes.filter((e) => !nonDesservisIds.has(e.id) && !e.hors_contrat && !horsSerie(e))}
              equipementsHorsContrat={equipementsGroupesSelectionnes.filter((e) => !nonDesservisIds.has(e.id) && e.hors_contrat)}
              onHorsContratAFacturer={(l) =>
                setHorsContratAFacturer((prev) => (JSON.stringify(prev) === JSON.stringify(l) ? prev : l))
              }
              references={references}
              nomUtilisateur={nomUtilisateur}
              techniciens={techniciensDisponibles}
              onManquants={(l) =>
                setRelevesManquants((prev) => (prev.length === l.length && prev.every((e, i) => e.id === l[i].id) ? prev : l))
              }
              onDejaFaits={(d) =>
                setDejaFaits((prev) => (JSON.stringify(prev) === JSON.stringify(d) ? prev : d))
              }
            />
          )}
          {modePages && pageSuivante && (
            <p className="rounded-2xl border border-violet-200 bg-violet-50 px-4 py-2.5 text-sm text-violet-800">
              Page suivante : {labelPole(pageSuivante.nature)}
              {pageSuivante.equipementNom ? ` — ${pageSuivante.equipementNom}` : ""}.
            </p>
          )}
          {restantsDepannage.length > 0 && (
            <p className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-sm text-amber-800">
              Ce dépannage concerne aussi :{" "}
              {restantsDepannage.map((id) => equipementsSite.find((e) => e.id === id)?.nom ?? "un équipement").join(", ")}.
              Termine cet équipement, puis clique sur &quot;Autre équipement&quot; pour passer au suivant.
            </p>
          )}
          {pole !== Poles.depannage && equipementsRestants.length > 0 && (
            <p className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-sm text-amber-800">
              Ce devis couvre aussi :{" "}
              {equipementsRestants.map((id) => equipementsSite.find((e) => e.id === id)?.nom ?? "un équipement").join(", ")}.
              Termine cet équipement, puis clique sur &quot;Autre équipement&quot; : tous doivent être faits sur ce BI.
            </p>
          )}
          {modele && modele.champs.length > 0 && (
            <div className="space-y-3 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm">
              <p className="text-xs font-medium text-slate-600">Champs guidés</p>
              {modele.champs.map((champ) => (
                <ChampEnTeteField
                  key={champ.cle}
                  champ={champ}
                  valeur={modeleChamps[champ.cle]}
                  onChange={(v) => setModeleChamps((prev) => ({ ...prev, [champ.cle]: v }))}
                />
              ))}
            </div>
          )}

          {modele && modele.checklist.length > 0 && (
            <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm">
              <p className="mb-2 text-xs font-medium text-slate-600">Checklist</p>
              <div className="space-y-2">
                {modele.checklist.map((item) => (
                  <div key={item.rep} className="flex items-center justify-between gap-3">
                    <span className="text-sm text-slate-700">
                      {item.rep}. {item.label}
                    </span>
                    {item.typeValeur === "bool" && (
                      <input
                        type="checkbox"
                        checked={checklistValues[item.rep] === true}
                        onChange={(e) => setChecklistValues((prev) => ({ ...prev, [item.rep]: e.target.checked }))}
                        className="h-4 w-4 accent-violet-600"
                      />
                    )}
                    {item.typeValeur === "enum" && (
                      <select
                        value={typeof checklistValues[item.rep] === "string" ? (checklistValues[item.rep] as string) : ""}
                        onChange={(e) => setChecklistValues((prev) => ({ ...prev, [item.rep]: e.target.value }))}
                        className="rounded-lg border border-slate-200 px-2 py-1 text-xs outline-none focus:border-violet-600"
                      >
                        <option value="">—</option>
                        {item.options.map((o) => (
                          <option key={o} value={o}>
                            {o}
                          </option>
                        ))}
                      </select>
                    )}
                    {item.typeValeur === "text" && (
                      <input
                        value={typeof checklistValues[item.rep] === "string" ? (checklistValues[item.rep] as string) : ""}
                        onChange={(e) => setChecklistValues((prev) => ({ ...prev, [item.rep]: e.target.value }))}
                        className="w-32 rounded-lg border border-slate-200 px-2 py-1 text-xs outline-none focus:border-violet-600"
                      />
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm">
            <label className="mb-1 block text-xs font-medium text-slate-600">Compte rendu</label>
            {pole === Poles.depannage &&
              (() => {
                const d = depannagesEnCours.find((x) => x.id === depannageId);
                if (!d) return null;
                return (
                  <p className="mb-2 text-sm text-slate-700">
                    {lieuDuDepannage(d) && (
                      <>
                        Lieu : {lieuDuDepannage(d)}
                        <br />
                      </>
                    )}
                    Motif : {equipementId ? motifDeLEquipement(d, equipementId) : d.message}
                  </p>
                );
              })()}
            <textarea
              value={compteRendu}
              onChange={(e) => setCompteRendu(e.target.value)}
              rows={5}
              placeholder="Détail de l'intervention..."
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-violet-600"
            />
          </div>
          {pole !== Poles.depannage && (
            <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm">
              <label className="mb-1 block text-xs font-medium text-slate-600">Observation technicien</label>
              <textarea
                value={obsTech}
                onChange={(e) => setObsTech(e.target.value)}
                rows={2}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-violet-600"
              />
            </div>
          )}

          <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm">
            <p className="mb-2 text-xs font-medium text-slate-600">Photos ({photos.length}/4)</p>
            <div className="flex flex-wrap gap-2.5">
              {photos.map((p, i) => (
                <div key={i} className="relative h-24 w-24 shrink-0">
                  {/* eslint-disable-next-line @next/next/no-img-element -- aperçu local d'un fichier choisi par l'utilisateur */}
                  <img src={p.preview} alt="" className="h-24 w-24 rounded-xl object-cover" />
                  {p.enCours && (
                    <div className="absolute inset-0 flex items-center justify-center rounded-xl bg-black/40">
                      <div className="h-5 w-5 animate-spin rounded-full border-2 border-white border-t-transparent" />
                    </div>
                  )}
                  {!p.enCours && !p.storage_path && (
                    <span className="absolute left-1 top-1 rounded bg-amber-500 px-1 text-[9px] font-bold text-white">
                      Sur le tél.
                    </span>
                  )}
                  <button
                    onClick={() => {
                      if (p.local_id) effacerFichier(clePhoto(p.local_id));
                      setPhotos((prev) => prev.filter((_, idx) => idx !== i));
                    }}
                    className="absolute -right-1.5 -top-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-white text-red-600 shadow"
                  >
                    <X className="h-3.5 w-3.5" strokeWidth={2.5} />
                  </button>
                  <select
                    value={p.type}
                    onChange={(e) => setPhotos((prev) => prev.map((ph, idx) => (idx === i ? { ...ph, type: e.target.value } : ph)))}
                    className="mt-1 w-24 rounded-md border border-slate-200 px-1 py-0.5 text-[10px]"
                  >
                    <option value="avant">Avant</option>
                    <option value="defaut">Défaut</option>
                    <option value="pendant">Pendant</option>
                    <option value="apres">Après</option>
                    <option value="autre">Autre</option>
                  </select>
                </div>
              ))}
              {photos.length < 4 && (
                <label className="flex h-24 w-24 shrink-0 cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed border-slate-300 text-slate-400 hover:bg-slate-50">
                  <Camera className="h-6 w-6" strokeWidth={2} />
                  <span className="text-[10px] font-semibold">Photo</span>
                  <input
                    type="file"
                    accept="image/*"
                    capture="environment"
                    className="hidden"
                    onChange={(e) => {
                      const fichier = e.target.files?.[0];
                      e.target.value = "";
                      if (fichier) ajouterPhoto(fichier);
                    }}
                  />
                </label>
              )}
              {photos.length < 4 && (
                <label className="flex h-24 w-24 shrink-0 cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed border-slate-300 text-slate-400 hover:bg-slate-50">
                  <ImageIcon className="h-6 w-6" strokeWidth={2} />
                  <span className="text-[10px] font-semibold">Galerie</span>
                  <input
                    type="file"
                    accept="image/*"
                    multiple
                    className="hidden"
                    onChange={(e) => {
                      const fichiers = Array.from(e.target.files ?? []).slice(0, 4 - photos.length);
                      e.target.value = "";
                      for (const f of fichiers) {
                        const d = new Date(f.lastModified || Date.now());
                        ajouterPhoto(f, `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}/${d.getFullYear()}`);
                      }
                    }}
                  />
                </label>
              )}
            </div>
          </div>

          {avecFournitureMateriel(pole) && (
            <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm">
              <p className="mb-1 text-xs font-medium text-slate-600">Fourniture de matériel</p>
              <p className="mb-2 text-[11px] text-slate-400">Désignation et quantité uniquement — pas de devis pour ce pôle.</p>
              {fourniture.map((p, i) => (
                <div key={i} className="mb-2 flex gap-2">
                  <input
                    value={p.designation}
                    onChange={(e) => setFourniture((prev) => prev.map((f, idx) => (idx === i ? { ...f, designation: e.target.value } : f)))}
                    placeholder="Désignation"
                    className="flex-[3] rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-violet-600"
                  />
                  <input
                    value={p.quantite}
                    onChange={(e) => setFourniture((prev) => prev.map((f, idx) => (idx === i ? { ...f, quantite: e.target.value } : f)))}
                    placeholder="Qté"
                    className="flex-1 rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-violet-600"
                  />
                  <button
                    onClick={() => setFourniture((prev) => prev.filter((_, idx) => idx !== i))}
                    disabled={fourniture.length === 1}
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-red-500 disabled:opacity-30"
                  >
                    <Minus className="h-4 w-4" strokeWidth={2} />
                  </button>
                </div>
              ))}
              <button
                onClick={() => setFourniture((prev) => [...prev, { designation: "", quantite: "" }])}
                className="inline-flex items-center gap-1 text-sm font-medium text-violet-700"
              >
                <Plus className="h-4 w-4" strokeWidth={2} />
                Ajouter une ligne
              </button>
            </div>
          )}

          {plusieursEquipements && interventionsSupplementaires.length > 0 && (
            <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm">
              <p className="mb-1.5 text-xs font-medium text-slate-600">Déjà renseignés sur cette visite</p>
              <div className="space-y-1.5">
                {interventionsSupplementaires.map((inter, i) => (
                  <div key={i} className="flex items-center justify-between gap-2 rounded-lg bg-slate-50 px-3 py-2 text-sm">
                    <span className="min-w-0 truncate font-medium text-slate-700">{inter.equipement_nom}</span>
                    {!modePages && (
                      <button onClick={() => retirerAutreEquipement(i)} className="shrink-0 text-red-500">
                        <X className="h-4 w-4" strokeWidth={2} />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {etape === 3 && (
        <div className="space-y-4">
          {recapInterventions.length > 0 && (
            <div className="rounded-2xl border border-violet-200 bg-violet-50 p-4">
              <p className="mb-2 text-xs font-bold uppercase tracking-wide text-violet-700">
                Résumé de l&apos;intervention{recapInterventions.length > 1 ? "s" : ""}
              </p>
              <div className="space-y-2.5">
                {recapInterventions.map((r, i) => (
                  <div key={i} className={i > 0 ? "border-t border-violet-100 pt-2" : ""}>
                    <p className="text-sm font-bold text-slate-900">
                      {modePages && r.pole ? `${labelPole(r.pole)} — ` : ""}
                      {r.equipement_nom || "Équipement non précisé"}
                    </p>
                    <p className="text-sm text-slate-700">{r.compte_rendu || "—"}</p>
                    {r.etat_equipement.length > 0 && (
                      <div className="mt-1 flex flex-wrap gap-1">
                        {r.etat_equipement.map((e) => (
                          <span key={e} className="rounded-full bg-red-100 px-2 py-0.5 text-[11px] font-bold text-red-700">
                            {ETATS_EQUIPEMENT[e] ?? e}
                          </span>
                        ))}
                      </div>
                    )}
                    {r.prestas.length > 0 && (
                      <p className="mt-0.5 text-xs text-slate-500">
                        Fourniture : {r.prestas.map((p) => `${p.designation} ×${p.quantite}`).join(", ")}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {recapInterventions.length === 0 && POLES_AVEC_RESUME.has(pole) && (titreResume || compteRendu.trim()) && (
            <div className="rounded-2xl border border-violet-200 bg-violet-50 p-4">
              <p className="mb-2 text-xs font-bold uppercase tracking-wide text-violet-700">Résumé de l&apos;intervention</p>
              {titreResume && <p className="text-sm font-bold text-slate-900">{titreResume}</p>}
              {compteRendu.trim() && (
                <p className={`text-sm text-slate-700 ${titreResume ? "mt-1" : ""}`}>{compteRendu.trim()}</p>
              )}
            </div>
          )}

          <div
            ref={techniciensRef}
            className={`rounded-2xl border bg-white p-4 shadow-sm ${
              champEnEvidence === "techniciens" ? "border-red-500 ring-2 ring-red-300" : "border-slate-200/80"
            }`}
          >
            <p className="mb-2 text-xs font-medium text-slate-600">Techniciens intervenus</p>
            <div className="mb-2 flex flex-wrap gap-1.5">
              {techniciens.map((t) => (
                <span key={t} className="inline-flex items-center gap-1 rounded-full bg-violet-100 px-2.5 py-1 text-xs font-semibold text-violet-700">
                  {t}
                  <button onClick={() => retirerTechnicien(t)}>
                    <X className="h-3 w-3" strokeWidth={2.5} />
                  </button>
                </span>
              ))}
            </div>
            <ListeRecherche
              valeur=""
              placeholder="+ Ajouter un intervenant"
              vide="Aucun technicien trouvé"
              options={techniciensDisponibles.filter((t) => !techniciens.includes(t)).map((t) => ({ valeur: t, label: t }))}
              onChange={(t) => t && ajouterTechnicien(t)}
            />
          </div>

          {heuresJours.length > 0 && (
            <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm">
              <p className="mb-1 text-xs font-medium text-slate-600">Heures de la visite, par jour et par technicien</p>
              <p className="mb-2 text-xs text-slate-500">Reprises du planning : corrige si besoin.</p>
              <div className="divide-y divide-slate-100">
                {[...new Set(heuresJours.map((h) => h.date))].map((date) => (
                  <div key={date} className="py-1.5">
                    <p className="text-sm font-bold text-blue-700">{formaterDate(date)}</p>
                    {heuresJours.map((h, i) =>
                      h.date !== date ? null : (
                        <div key={`${h.date}|${h.technicien}`} className="mt-1 flex items-center justify-between gap-2 text-sm">
                          <span className="text-slate-700">{h.technicien}</span>
                          <span className="flex items-center gap-1">
                            <input
                              type="number"
                              step="0.25"
                              min="0"
                              value={Number.isFinite(h.heures) ? h.heures : ""}
                              onChange={(e) => {
                                const v = parseFloat(e.target.value.replace(",", "."));
                                setHeuresJours((prev) => prev.map((x, j) => (j === i ? { ...x, heures: Number.isFinite(v) ? v : 0 } : x)));
                              }}
                              className="w-20 rounded-lg border border-slate-200 px-2 py-1 text-right text-sm"
                            />
                            <span className="text-xs text-slate-400">h</span>
                          </span>
                        </div>
                      ),
                    )}
                  </div>
                ))}
              </div>
              <p className="mt-2 border-t border-slate-200 pt-2 text-sm font-bold text-slate-900">
                Total : {String(Math.round(totalHeuresJours * 100) / 100).replace(".", ",")} h
              </p>
            </div>
          )}

          <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm">
            <p className="mb-2 text-xs font-medium text-slate-600">Dates</p>
            {avecPeriode(pole) ? (
              <div className="grid grid-cols-2 gap-2">
                <ChampDate label="Date de début" valeur={dateDebut} onChange={setDateDebut} />
                <ChampDate label="Date de fin" valeur={dateFin} onChange={setDateFin} />
              </div>
            ) : (
              <ChampDate label="Date d'intervention" valeur={dateIntervention} onChange={setDateIntervention} />
            )}
            {/* Temps passé et déplacements : demandés pour tous les BI, période ou non. */}
            <div className="mt-2 grid grid-cols-2 gap-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">Temps passé</label>
                <input
                  ref={tempsPasseRef}
                  value={tempsPasse}
                  onChange={(e) => {
                    setTempsManuel(true);
                    setTempsPasse(e.target.value);
                  }}
                  className={`w-full rounded-lg border px-3 py-2 text-sm outline-none focus:border-violet-600 ${
                    champEnEvidence === "heures" ? "border-red-500 ring-2 ring-red-300" : "border-slate-200"
                  }`}
                />
                {avecTempsLibre(pole) && techniciens.length > 1 && tempsPasse.trim() && (
                  <p className="mt-1 text-xs font-semibold text-violet-700">
                    → {multiplierDuree(tempsPasse.trim(), techniciens.length)} au total pour {techniciens.length} techniciens
                  </p>
                )}
              </div>
              <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">Nombre de déplacements</label>
                  <input
                    ref={nombreDeplacementsRef}
                    type="number"
                    min={1}
                    value={nombreDeplacements}
                    onChange={(e) => {
                      const v = e.target.value;
                      setDeplacementsManuel(true);
                      setNombreDeplacements(v === "" ? "" : Math.max(1, parseInt(v, 10) || 1));
                    }}
                    className={`w-full rounded-lg border px-3 py-2 text-sm outline-none focus:border-violet-600 ${
                      champEnEvidence === "deplacements" ? "border-red-500 ring-2 ring-red-300" : "border-slate-200"
                    }`}
                  />
              </div>
            </div>
          </div>

          <div className="space-y-3 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm">
            <p className="text-xs font-medium text-slate-600">Signataire client</p>
            {interlocuteurs.length > 0 && (
              <select
                value={choixInterlocuteur}
                onChange={(e) => choisirInterlocuteur(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-violet-600"
              >
                {interlocuteurs.map((i, n) => (
                  <option key={n} value={String(n)}>
                    {i.nom || i.courriel}
                  </option>
                ))}
                <option value={AUTRE_SIGNATAIRE}>Autre personne</option>
              </select>
            )}
            <input
              ref={signataireRef}
              value={signataire}
              onChange={(e) => setSignataire(e.target.value)}
              placeholder="Nom du signataire"
              className={`w-full rounded-lg border px-3 py-2 text-sm outline-none focus:border-violet-600 ${
                champEnEvidence === "signataire" ? "border-red-500 ring-2 ring-red-300" : "border-slate-200"
              }`}
            />
            <input
              value={signataireTelPortable}
              onChange={(e) => setSignataireTelPortable(e.target.value)}
              placeholder="Téléphone portable"
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-violet-600"
            />
            <input
              value={signataireTelFixe}
              onChange={(e) => setSignataireTelFixe(e.target.value)}
              placeholder="Téléphone fixe"
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-violet-600"
            />
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Email du signataire"
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-violet-600"
            />
          </div>

          <div>
            <button
              type="button"
              onClick={ouvrirApercu}
              disabled={apercuEnCours}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-violet-200 bg-white px-4 py-2.5 text-sm font-semibold text-violet-700 shadow-sm hover:bg-violet-50 disabled:opacity-60"
            >
              <Eye className="h-4 w-4" strokeWidth={2} />
              {apercuEnCours ? "Préparation de l'aperçu..." : "Aperçu du BI"}
            </button>
            {erreurApercu && <p className="mt-2 text-sm text-red-600">{erreurApercu}</p>}
          </div>

          <div
            ref={sigTechZoneRef}
            className={`rounded-2xl border bg-white p-4 shadow-sm ${
              champEnEvidence === "sigTech" ? "border-red-500 ring-2 ring-red-300" : "border-slate-200/80"
            }`}
          >
            <SignaturePad ref={sigTechRef} titre="Signature technicien" onChange={setSigTechVide} initiale={sigInitiales.tech} />
          </div>

          <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm">
            <label className="mb-1 block text-xs font-medium text-slate-600">Observation client</label>
            <textarea
              value={obsClient}
              onChange={(e) => setObsClient(e.target.value)}
              rows={3}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-violet-600"
            />
          </div>

          <div
            ref={sigClientZoneRef}
            className={`rounded-2xl border bg-white p-4 shadow-sm ${
              champEnEvidence === "sigClient" ? "border-red-500 ring-2 ring-red-300" : "border-slate-200/80"
            }`}
          >
            <SignaturePad ref={sigClientRef} titre="Signature client" onChange={setSigClientVide} initiale={sigInitiales.client} />
          </div>
        </div>
      )}

      {brouillonConfirme && (
        <p className="mb-4 rounded-lg bg-green-50 px-3 py-2 text-sm text-brand-green-dark">
          Brouillon enregistré — retrouvable dans &quot;Prestation sur commande&quot;, bouton &quot;Reprendre le
          BI&quot;.
        </p>
      )}

      <div className="sticky bottom-0 mt-6 -mx-4 flex gap-2 border-t border-slate-200 bg-slate-50 px-4 py-3 sm:mx-0 sm:rounded-2xl sm:border">
        {etape > 0 && (
          <button
            onClick={retour}
            disabled={enregistrement}
            className="flex-1 rounded-xl px-4 py-2.5 text-sm font-semibold text-white shadow-sm bg-sky-600 hover:bg-sky-700"
          >
            Précédent
          </button>
        )}
        {etape === 2 && autreEquipementPossible && (
          <button
            id="wizard-autre-equipement"
            type="button"
            onClick={() => (pole === Poles.depannage ? poserQuestions("autre") : ajouterAutreEquipement([]))}
            disabled={!equipement && !equipementLibre.trim() && !avecNouvelEquipement(pole)}
            className="flex-1 rounded-xl bg-fuchsia-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-fuchsia-700 disabled:opacity-40"
          >
            Autre équipement
          </button>
        )}
        {etape > 0 && etape < TOTAL_ETAPES - 1 && (
          <button
            onClick={etape === 2 && pageSuivante ? passerPageSuivante : avancerEtape}
            className={`flex-1 rounded-xl px-4 py-2.5 text-sm font-semibold text-white shadow-sm disabled:opacity-40 ${ACCENT}`}
          >
            {etape === 2 && pageSuivante ? "Page suivante" : "Suivant"}
          </button>
        )}
        {etape === TOTAL_ETAPES - 1 && (
          <>
            <button
              onClick={() => soumettre("brouillon")}
              disabled={enregistrement}
              className="flex-1 rounded-xl px-4 py-2.5 text-sm font-semibold text-white shadow-sm bg-indigo-600 hover:bg-indigo-700"
            >
              Enregistrer brouillon
            </button>
            <button
              onClick={() => soumettre("averif")}
              disabled={enregistrement || photosEnCours}
              className={`flex-1 rounded-xl px-4 py-2.5 text-sm font-semibold text-white shadow-sm disabled:opacity-60 ${ACCENT}`}
            >
              {enregistrement ? "..." : "Transmettre au bureau"}
            </button>
          </>
        )}
      </div>

      {fenetreChampManquant}

      {popupHorsContrat && (
        <PopupChoix
          titre={`${horsContratAFacturer.map((e) => e.nom).join(", ")} ${horsContratAFacturer.length > 1 ? "sont" : "est"} hors contrat : un BI à facturer va être fait d'abord.`}
          lignes={[["Ensuite", "retour à ce BI d'entretien"]]}
          choix={[
            { label: "Faire le BI à facturer", onClick: ouvrirBiAFacturer },
            { label: "Annuler", onClick: () => setPopupHorsContrat(false) },
          ]}
        />
      )}

      {popupHeures && (
        <PopupChoix
          titre="Confirme avant de transmettre"
          lignes={[
            [
              "Temps passé",
              `${avecTempsLibre(pole) ? multiplierDuree(tempsPasse.trim(), techniciens.length) : tempsPasse || "—"} (${techniciens.length} technicien${techniciens.length > 1 ? "s" : ""})`,
            ],
            ["Déplacements", String(nombreDeplacements || 0)],
          ]}
          choix={[
            {
              label: "Oui, c'est juste",
              onClick: () => {
                setPopupHeures(false);
                heuresConfirmeesRef.current = true;
                soumettre("averif");
              },
            },
            {
              label: "Non, je corrige",
              onClick: () => {
                setPopupHeures(false);
                pointerVers(tempsPasseRef, "heures");
                tempsPasseRef.current?.focus();
              },
            },
          ]}
        />
      )}

      {popupReleves && (
        <PopupChoix
          titre={`${relevesManquants.length} équipement${relevesManquants.length > 1 ? "s" : ""} sans relevé technique. Transmettre quand même ?`}
          lignes={relevesParGroupe}
          choix={[
            {
              label: "Oui, transmettre",
              onClick: () => {
                setPopupReleves(false);
                relevesConfirmesRef.current = true;
                soumettre("averif");
              },
            },
            { label: "Non, je les fais", onClick: () => setPopupReleves(false) },
          ]}
        />
      )}

      {popupFluide && (
        <PopupChoix
          titre="As-tu manipulé du fluide frigorigène ?"
          choix={[
            { label: "Oui — faire le CERFA", onClick: () => repondreFluide(true) },
            { label: "Non", onClick: () => repondreFluide(false) },
          ]}
        />
      )}

      {popupDevis && (
        <PopupChoix
          titre="Devis à établir ?"
          choix={[
            { label: "Oui", onClick: () => repondreDevis(true) },
            { label: "Non", onClick: () => repondreDevis(false) },
          ]}
        />
      )}

      {relanceDevis && (
        <PopupChoix
          titre={`Tu as écrit « ${relanceDevis} ». Un devis est-il à établir ?`}
          choix={[
            { label: "Oui, devis à faire", onClick: () => repondreDevis(true) },
            { label: "Non, pas de devis", onClick: () => repondreDevis(false, true) },
          ]}
        />
      )}

      {popupObjet && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-xl">
            <h2 className="mb-1 text-base font-bold text-slate-900">Objet du devis ?</h2>
            <p className="mb-3 text-xs text-slate-500">Ce qu&apos;il faut chiffrer. Corrige si besoin.</p>
            <input
              autoFocus
              value={devisObjet}
              onChange={(e) => setDevisObjet(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") validerObjetDevis();
              }}
              placeholder="Ex : remplacement flow-switch"
              className="mb-3 w-full rounded-lg border border-amber-300 bg-amber-50/50 px-3 py-2.5 text-sm outline-none focus:border-amber-500"
            />
            <button
              onClick={validerObjetDevis}
              disabled={!devisObjet.trim()}
              className={`w-full rounded-xl px-4 py-3 text-sm font-semibold text-white shadow-sm disabled:opacity-50 ${ACCENT}`}
            >
              Valider
            </button>
          </div>
        </div>
      )}

      {popupEtat && (
        <PopupChoix
          titre="État de l'équipement"
          choix={[
            { label: "Hors service", onClick: () => repondreEtat(true) },
            { label: "En service", onClick: () => repondreEtat(false) },
          ]}
        />
      )}

      {alerteHeures && (
        <PopupAlerte
          titre="Remplir le nombre d'heure"
          onFermer={() => {
            setAlerteHeures(false);
            pointerVers(tempsPasseRef, "heures");
          }}
        />
      )}

      {alerteDeplacements && (
        <PopupAlerte
          titre="Remplir le nombre de déplacements"
          onFermer={() => {
            setAlerteDeplacements(false);
            pointerVers(nombreDeplacementsRef, "deplacements");
          }}
        />
      )}

      {alerteTechnicien && (
        <PopupAlerte
          titre="Assigner au moins un technicien"
          onFermer={() => {
            setAlerteTechnicien(false);
            pointerVers(techniciensRef, "techniciens");
          }}
        />
      )}

      {alerteSignature && (
        <PopupAlerte
          titre="Remplir la signature"
          onFermer={() => {
            setAlerteSignature(false);
            if (signataire.trim() === "") pointerVers(signataireRef, "signataire");
            else if (sigTechVide) pointerVers(sigTechZoneRef, "sigTech");
            else if (sigClientVide) pointerVers(sigClientZoneRef, "sigClient");
          }}
        />
      )}
    </div>
  );

  function PopupAlerte({ titre, onFermer }: { titre: string; onFermer: () => void }) {
    return (
      <div className="fixed inset-0 z-30 flex items-center justify-center bg-slate-900/40 p-4" onClick={onFermer}>
        <div className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-xl" onClick={(e) => e.stopPropagation()}>
          <h2 className="mb-3 text-base font-bold text-slate-900">{titre}</h2>
          <div className="flex justify-end">
            <button onClick={onFermer} className={`rounded-xl px-5 py-2 text-sm font-semibold text-white shadow-sm ${ACCENT}`}>
              OK
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Jamais de fermeture au clic en dehors ni de case à cocher libre —
  // le technicien doit choisir une des 2 réponses pour continuer.
  function PopupChoix({
    titre,
    lignes,
    choix,
  }: {
    titre: string;
    lignes?: [string, string][];
    choix: { label: string; onClick: () => void }[];
  }) {
    return (
      <div className="fixed inset-0 z-30 flex items-center justify-center bg-slate-900/40 p-4">
        <div className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-xl">
          <h2 className="mb-4 text-base font-bold text-slate-900">{titre}</h2>
          {lignes && (
            <div className="mb-4 max-h-[45vh] space-y-1.5 overflow-y-auto rounded-xl bg-slate-50 p-3">
              {lignes.map(([k, v]) => (
                <p key={k} className="flex justify-between gap-3 text-sm">
                  <span className="text-slate-600">{k}</span>
                  <span className="font-bold text-slate-900">{v}</span>
                </p>
              ))}
            </div>
          )}
          <div className="grid grid-cols-2 gap-2">
            {choix.map((c) => (
              <button
                key={c.label}
                onClick={c.onClick}
                className={`rounded-xl px-4 py-3 text-sm font-semibold text-white shadow-sm ${ACCENT}`}
              >
                {c.label}
              </button>
            ))}
          </div>
        </div>
      </div>
    );
  }

  function ChampDate({ label, valeur, onChange }: { label: string; valeur: string; onChange: (v: string) => void }) {
    return (
      <div>
        <label className="mb-1 block text-xs font-medium text-slate-600">{label}</label>
        <input
          type="date"
          value={dateFrVersIso(valeur)}
          onChange={(e) => onChange(formaterDate(e.target.value))}
          className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-violet-600"
        />
      </div>
    );
  }
}

function SelectEquipement({
  equipements,
  value,
  onChange,
  disabled,
}: {
  equipements: EquipementDuSite[];
  value: string;
  onChange: (v: string) => void;
  disabled?: boolean;
}) {
  const [groupe, setGroupe] = useState("");
  const groupes = groupesDe(equipements);
  const groupeActif = groupes.includes(groupe) ? groupe : "";
  const tries = [...equipements]
    .filter((eq) => eq.id === value || !groupeActif || eq.groupe.trim() === groupeActif)
    .sort((a, b) => (a.groupe + a.nom).localeCompare(b.groupe + b.nom, "fr", { numeric: true }));
  return (
    <>
      <ChoixGroupe
        groupes={groupes}
        valeur={groupeActif}
        disabled={disabled}
        onChange={(g) => {
          setGroupe(g);
          const choisi = equipements.find((eq) => eq.id === value);
          if (g && choisi && choisi.groupe.trim() !== g) onChange("");
        }}
      />
      <ListeRecherche
        valeur={value}
        disabled={disabled}
        placeholder={disabled ? "Chargement..." : "Tape pour chercher l'équipement"}
        vide="Aucun équipement trouvé"
        options={tries.map((eq) => ({
          valeur: eq.id,
          label: eq.nom,
          detail: [eq.groupe, eq.localisation].filter(Boolean).join(" — ") || undefined,
        }))}
        onChange={onChange}
      />
    </>
  );
}

function TypeActifSelector({
  typesEquipement,
  typeActifId,
  forceTypeId,
  onChange,
}: {
  typesEquipement: TypeEquipement[];
  typeActifId: string;
  forceTypeId: string;
  onChange: (id: string) => void;
}) {
  useEffect(() => {
    if (forceTypeId && typeActifId !== forceTypeId) onChange(forceTypeId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [forceTypeId]);
  const type = typesEquipement.find((t) => t.id === typeActifId);
  return (
    <p className="text-sm text-slate-700">
      Famille : <span className="font-semibold">{type?.nom ?? "—"}</span>
    </p>
  );
}

