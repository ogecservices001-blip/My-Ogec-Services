"use client";

import { ListeRecherche } from "@/components/liste-recherche";
import { AlerteImpayes } from "@/components/alerte-impayes";
import { ListeMultiRecherche } from "@/components/liste-multi-recherche";
import { ChoixClientSite } from "@/components/choix-client-site";
import { useChampManquant } from "@/components/champ-manquant";
import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, CalendarClock, CheckCircle2, Mail, Plus, X } from "lucide-react";
import {
  chargerChargeCollaborateurs,
  chargerEquipementsTache,
  chargerInfoVisiteSite,
  chargerOptionsTache,
  type OptionsTache,
  type ChargeJourCollaborateur,
  chargerInterlocuteursSite,
  type InterlocuteurSite,
  chercherConflitsAbsence,
  creerCreneaux,
  modifierCreneau,
  verifierQuotaJours,
  type ConflitAbsence,
  type GroupeVisiteSite,
  type HeuresVisitePlanning,
  type InfoVisiteSite,
  type PosteHorsClientOption,
} from "./actions";
import { AutresSeries } from "@/components/bi/autres-series";
import { cleSerie, libelleSeries, trierSeries, type Serie } from "@/lib/planning/series-visite";
import type { DevisARealiser } from "@/app/(app)/bi/nouveau/actions";
import type { CreneauAffiche } from "./creneau-carte";
import { DemandeValidation } from "./demande-validation";
import { formaterJourLong } from "@/lib/planning/dates";
import { estTechnicien } from "@/lib/gmao/realisation";
import { NATURES_DEMANDE } from "@/lib/planning/demande-client";
import { TYPES_TACHE } from "@/lib/planning/tache";
import { formaterHeures, joursDeLaPeriode, journeeType, proposerVisiteSuivante } from "@/lib/planning/periode";

type SiteOption = { id: string; nom: string; site: string; hors_contrat: boolean; technicien_requis?: boolean };
type TechnicienOption = { id: string; name: string; qualite?: string | null };
type Onglet = "sous_contrat" | "prestation" | "hors_client" | "demande" | "tache";
type Visite = { numero: number; total: number; annee: number };
type LigneGroupe = { cle: number; groupes: string[]; technicienIds: string[] };

export type CreneauAModifier = CreneauAffiche & {
  site_id: string | null;
  devis_id: string | null;
  visite_numero?: number | null;
  visite_total?: number | null;
  visite_annee?: number | null;
  autres_series?: Serie[];
  groupes?: string[];
  tache_site_id?: string | null;
  tache_equipement_id?: string | null;
  tache_fournisseur_id?: string | null;
  tache_commande_id?: string | null;
  tache_contact?: string;
};

const CHAMP =
  "w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-base outline-none focus:border-brand-green focus:ring-2 focus:ring-brand-green/20 sm:py-2 sm:text-sm";
const ETIQUETTE = "mb-1 block text-xs font-medium text-slate-600";

const dateFr = (d: string) => d.split("-").reverse().join("/");

export function NouveauCreneauForm({
  sites,
  techniciens,
  postesHorsClient,
  devisARealiser,
  joursFeries,
  dateInitiale,
  technicienInitialId,
  creneauAModifier,
  techniciensDuCreneau,
  onFerme,
  onVoirCreneau,
  devisInitialId,
  visiteInitiale,
  onEnregistre,
}: {
  sites: SiteOption[];
  techniciens: TechnicienOption[];
  postesHorsClient: PosteHorsClientOption[];
  devisARealiser: DevisARealiser[];
  joursFeries: string[];
  dateInitiale?: string;
  technicienInitialId?: string;
  creneauAModifier?: CreneauAModifier;
  techniciensDuCreneau?: string[];
  onFerme: () => void;
  onVoirCreneau: (id: string, date: string) => void;
  devisInitialId?: string;
  /// Depuis « Visites à planifier » : site et n° de visite déjà choisis.
  visiteInitiale?: { siteId: string; numero: number; total: number; annee: number };
  onEnregistre?: () => void;
}) {
  const devisInitial = devisInitialId ? devisARealiser.find((d) => d.id === devisInitialId) : undefined;
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const verrou = useRef(false);
  const { signaler, fenetre } = useChampManquant();
  const modification = Boolean(creneauAModifier);

  const [onglet, setOnglet] = useState<Onglet>(
    creneauAModifier?.tache_type
      ? "tache"
      : creneauAModifier?.poste_hors_client_id
      ? "hors_client"
      : creneauAModifier?.demande_nature
        ? "demande"
        : creneauAModifier?.devis_id || devisInitial
          ? "prestation"
          : "sous_contrat",
  );
  const [demandeNature, setDemandeNature] = useState(creneauAModifier?.demande_nature ?? "");
  const [tacheType, setTacheType] = useState(creneauAModifier?.tache_type ?? "");
  const [tacheDescription, setTacheDescription] = useState(creneauAModifier?.tache_description ?? "");
  const [tacheEquipementId, setTacheEquipementId] = useState(creneauAModifier?.tache_equipement_id ?? "");
  const [tacheFournisseurId, setTacheFournisseurId] = useState(creneauAModifier?.tache_fournisseur_id ?? "");
  const [tacheCommandeId, setTacheCommandeId] = useState(creneauAModifier?.tache_commande_id ?? "");
  const [tacheContact, setTacheContact] = useState(creneauAModifier?.tache_contact ?? "");
  const [optionsTache, setOptionsTache] = useState<OptionsTache | null>(null);
  const [equipementsTache, setEquipementsTache] = useState<{ siteId: string; liste: { id: string; nom: string; groupe: string; localisation: string }[] } | null>(null);
  const [demandeObjet, setDemandeObjet] = useState(creneauAModifier?.demande_objet ?? "");
  const [demandeContact, setDemandeContact] = useState(creneauAModifier?.demande_contact ?? "");
  const [interlocuteurs, setInterlocuteurs] = useState<{ siteId: string; liste: InterlocuteurSite[] } | null>(null);
  const siteVisiteInitiale = visiteInitiale ? sites.find((s) => s.id === visiteInitiale.siteId) : undefined;
  const [clientNom, setClientNom] = useState(creneauAModifier?.client_nom ?? devisInitial?.client_nom ?? siteVisiteInitiale?.nom ?? "");
  const [siteId, setSiteId] = useState(creneauAModifier?.site_id ?? creneauAModifier?.tache_site_id ?? devisInitial?.site_id ?? siteVisiteInitiale?.id ?? "");
  const [devisId, setDevisId] = useState(creneauAModifier?.devis_id ?? devisInitial?.id ?? "");
  const [posteId, setPosteId] = useState(creneauAModifier?.poste_hors_client_id ?? "");
  const [technicienIds, setTechnicienIds] = useState<string[]>(
    techniciensDuCreneau ?? (technicienInitialId ? [technicienInitialId] : []),
  );
  const [dateDebut, setDateDebut] = useState(creneauAModifier?.date ?? dateInitiale ?? "");
  const [dateFin, setDateFin] = useState(creneauAModifier?.date ?? dateInitiale ?? "");
  const [heuresSaisies, setHeuresSaisies] = useState<Record<string, string>>(
    creneauAModifier ? { [creneauAModifier.date]: String(creneauAModifier.heures_prevues) } : {},
  );
  const [heureDebut, setHeureDebut] = useState(creneauAModifier?.heure_debut ?? "");
  const [observations, setObservations] = useState(creneauAModifier?.observations ?? "");
  const [groupes, setGroupes] = useState<string[]>(creneauAModifier?.groupes ?? []);
  const [lignesSupp, setLignesSupp] = useState<LigneGroupe[]>([]);

  const [visite, setVisite] = useState<Visite | null>(
    creneauAModifier?.visite_numero && creneauAModifier.visite_total && creneauAModifier.visite_annee
      ? { numero: creneauAModifier.visite_numero, total: creneauAModifier.visite_total, annee: creneauAModifier.visite_annee }
      : visiteInitiale && siteVisiteInitiale
        ? { numero: visiteInitiale.numero, total: visiteInitiale.total, annee: visiteInitiale.annee }
        : null,
  );
  /// null : séries proposées d'office d'après le mois du créneau.
  const [autresChoisies, setAutresChoisies] = useState<Serie[] | null>(creneauAModifier ? (creneauAModifier.autres_series ?? []) : null);
  const [infoBrut, setInfoBrut] = useState<{ cle: string; data: InfoVisiteSite | null } | null>(null);

  const [erreur, setErreur] = useState<string | null>(null);
  const [accordAnnule, setAccordAnnule] = useState(false);
  const [alertesQuota, setAlertesQuota] = useState<string[] | null>(null);
  const [conflits, setConflits] = useState<ConflitAbsence[] | null>(null);

  const [enregistre, setEnregistre] = useState<{
    ids: string[];
    jours: { date: string; heures: number }[];
    visite: Visite | null;
    autres: Serie[];
  } | null>(null);

  const sitesSousContrat = useMemo(
    () => sites.filter((s) => !s.hors_contrat || s.id === creneauAModifier?.site_id),
    [sites, creneauAModifier?.site_id],
  );
  const poste = postesHorsClient.find((p) => p.id === posteId);
  const estAbsence = onglet === "hors_client" && poste?.client.trim().toLowerCase() === "absence";

  const joursBase = useMemo(
    () =>
      modification
        ? dateDebut
          ? [{ date: dateDebut, heures: journeeType(dateDebut) }]
          : []
        : joursDeLaPeriode(dateDebut, dateFin, joursFeries, onglet === "hors_client"),
    [modification, dateDebut, dateFin, joursFeries, onglet],
  );
  const equipeComplete = useMemo(
    () => [...new Set([...technicienIds, ...(onglet === "sous_contrat" && !modification ? lignesSupp.flatMap((l) => l.technicienIds) : [])])].sort(),
    [technicienIds, lignesSupp, onglet, modification],
  );
  const equipesCharge = useMemo(
    () => [
      { cle: "principale", groupes, ids: technicienIds },
      ...(onglet === "sous_contrat" && !modification ? lignesSupp.map((l) => ({ cle: String(l.cle), groupes: l.groupes, ids: l.technicienIds })) : []),
    ],
    [groupes, technicienIds, lignesSupp, onglet, modification],
  );
  const nbFoisCollaborateur = useMemo(() => {
    const m = new Map<string, number>();
    for (const e of equipesCharge) for (const id of new Set(e.ids)) m.set(id, (m.get(id) ?? 0) + 1);
    return m;
  }, [equipesCharge]);
  const cleCharge = equipeComplete.length && joursBase.length ? `${equipeComplete.join()}|${joursBase.map((j) => j.date).join()}|${creneauAModifier?.id ?? ""}` : "";
  const [chargeBrut, setChargeBrut] = useState<{ cle: string; data: ChargeJourCollaborateur[] } | null>(null);
  const charge = useMemo(() => (chargeBrut && chargeBrut.cle === cleCharge ? chargeBrut.data : []), [chargeBrut, cleCharge]);
  useEffect(() => {
    if (!cleCharge) return;
    let annule = false;
    chargerChargeCollaborateurs(equipeComplete, joursBase.map((j) => j.date), creneauAModifier?.id).then((res) => {
      if (!annule) setChargeBrut({ cle: cleCharge, data: res });
    });
    return () => {
      annule = true;
    };
  }, [cleCharge, equipeComplete, joursBase, creneauAModifier?.id]);

  const jours = useMemo(() => {
    return joursBase.map((j) => {
      const restes = charge.filter((c) => c.date === j.date).map((c) => (c.quota - c.deja) / (nbFoisCollaborateur.get(c.technicienId) ?? 1));
      const reste = restes.length ? Math.min(...restes) : null;
      const parDefaut = reste !== null && reste > 0 && reste < j.heures ? reste : j.heures;
      const saisie = heuresSaisies[j.date];
      const n = saisie === undefined ? parDefaut : parseFloat(saisie.replace(",", "."));
      return { date: j.date, heures: Number.isFinite(n) ? n : 0, parDefaut };
    });
  }, [joursBase, charge, heuresSaisies, nbFoisCollaborateur]);

  const heuresParTechnicien = jours.reduce((t, j) => t + j.heures, 0);
  const dateInterditeEnModif =
    modification && onglet !== "hors_client" && !!dateDebut && joursDeLaPeriode(dateDebut, dateDebut, joursFeries).length === 0;

  const anneeVisite =
    visite && visite.annee >= 2000 && visite.annee <= 2100
      ? visite.annee
      : dateDebut
        ? Number(dateDebut.slice(0, 4))
        : new Date().getFullYear();

  const cleInfo = onglet === "sous_contrat" && siteId ? `${siteId}|${anneeVisite}` : "";
  const info = infoBrut && infoBrut.cle === cleInfo ? infoBrut.data : null;
  const chargementInfo = cleInfo !== "" && infoBrut?.cle !== cleInfo;

  useEffect(() => {
    if (!cleInfo) return;
    let annule = false;
    chargerInfoVisiteSite(siteId, anneeVisite, creneauAModifier ? [creneauAModifier.id] : []).then((res) => {
      if (annule) return;
      setInfoBrut({ cle: cleInfo, data: res });
      if (res) {
        setVisite((v) =>
          v && v.annee === res.annee
            ? { ...v, total: v.total || res.frequence }
            : { numero: res.series[0].prochaine ?? res.frequence, total: res.frequence, annee: res.annee },
        );
      }
    });
    return () => {
      annule = true;
    };
  }, [cleInfo, siteId, anneeVisite, creneauAModifier]);

  const avecOptionsTache = onglet === "tache";
  useEffect(() => {
    if (!avecOptionsTache || optionsTache) return;
    let annule = false;
    chargerOptionsTache().then((o) => {
      if (!annule) setOptionsTache(o);
    });
    return () => {
      annule = true;
    };
  }, [avecOptionsTache, optionsTache]);
  const siteTache = onglet === "tache" ? siteId : "";
  useEffect(() => {
    if (!siteTache) return;
    let annule = false;
    chargerEquipementsTache(siteTache).then((liste) => {
      if (!annule) setEquipementsTache({ siteId: siteTache, liste });
    });
    return () => {
      annule = true;
    };
  }, [siteTache]);
  const equipementsDuSite = equipementsTache && equipementsTache.siteId === siteTache ? equipementsTache.liste : [];
  const interlocuteursFournisseur = optionsTache?.fournisseurs.find((f) => f.id === tacheFournisseurId)?.interlocuteurs ?? [];
  const commandesTache = (optionsTache?.commandes ?? []).filter((c) => !tacheFournisseurId || c.fournisseur_id === tacheFournisseurId);

  const siteDemande = onglet === "demande" ? siteId : "";
  useEffect(() => {
    if (!siteDemande) return;
    let annule = false;
    chargerInterlocuteursSite(siteDemande).then((liste) => {
      if (!annule) setInterlocuteurs({ siteId: siteDemande, liste });
    });
    return () => {
      annule = true;
    };
  }, [siteDemande]);
  const interlocuteursSite = interlocuteurs && interlocuteurs.siteId === siteDemande ? interlocuteurs.liste : [];

  const serieInfo = info && visite ? info.series.find((s) => s.frequence === visite.total) : undefined;
  const visiteInfo = visite ? serieInfo?.visites.find((v) => v.numero === visite.numero) : undefined;

  const moisCreneau = dateDebut && visite && Number(dateDebut.slice(0, 4)) === visite.annee ? Number(dateDebut.slice(5, 7)) : null;
  const autresProposees = useMemo<Serie[]>(() => {
    if (!info || moisCreneau === null) return [];
    return info.series.flatMap((s) => {
      const due = s.visites.find(
        (v) =>
          !v.faite &&
          v.heures.total > 0 &&
          v.programmees < v.heures.total - 0.01 &&
          v.periode &&
          v.periode.debut <= moisCreneau &&
          v.periode.fin >= moisCreneau,
      );
      return due ? [{ numero: due.numero, total: s.frequence }] : [];
    });
  }, [info, moisCreneau]);
  const autres = useMemo(
    () => (autresChoisies ?? autresProposees).filter((s) => s.total !== visite?.total && info?.series.some((x) => x.frequence === s.total)),
    [autresChoisies, autresProposees, visite?.total, info],
  );
  const infoDe = (s: Serie) => info?.series.find((x) => x.frequence === s.total)?.visites.find((v) => v.numero === s.numero);
  const resteAvant =
    info && visiteInfo
      ? [visiteInfo, ...autres.flatMap((s) => infoDe(s) ?? [])].reduce((t, v) => t + Math.max(0, v.heures.total - v.programmees), 0)
      : null;
  const toutesPlacees = Boolean(info) && info!.series.every((s) => s.prochaine === null);

  const seriesCreneau: Serie[] = visite ? [{ numero: visite.numero, total: visite.total }, ...autres] : [];
  const groupeInfo = (nom: string) => info?.groupes.find((g) => g.nom === nom);
  const heuresGroupes = (noms: string[]): HeuresVisitePlanning =>
    noms.reduce(
      (t, nom) => {
        const g = groupeInfo(nom);
        for (const s of seriesCreneau) {
          const h = g?.heures[cleSerie(s)];
          if (h) t = { tech: t.tech + h.tech, assistant: t.assistant + h.assistant, total: t.total + h.total };
        }
        return t;
      },
      { tech: 0, assistant: 0, total: 0 },
    );
  const planifieesGroupe = (nom: string) => {
    const g = groupeInfo(nom);
    return seriesCreneau.reduce((t, s) => t + (g?.planifiees[cleSerie(s)] ?? 0), 0);
  };
  const groupesCoches = [...new Set([...groupes, ...(onglet === "sous_contrat" && !modification ? lignesSupp.flatMap((l) => l.groupes) : [])])];
  const estTech = (id: string) => estTechnicien(techniciens.find((t) => t.id === id)?.qualite);
  const groupeReserve = (noms: string[]) =>
    noms.length ? noms.some((n) => (groupeInfo(n)?.reserves ?? 0) > 0) : Boolean(sites.find((s) => s.id === siteId)?.technicien_requis);
  const optionsTechniciens = (noms: string[], choisis: string[]) => {
    const gs = noms.map(groupeInfo).filter((g): g is GroupeVisiteSite => Boolean(g));
    const technicienSeul = onglet === "sous_contrat" && gs.length > 0 && gs.every((g) => g.equipements > 0 && g.reserves === g.equipements);
    return techniciens
      .filter((t) => !technicienSeul || estTechnicien(t.qualite) || choisis.includes(t.id))
      .map((t) => ({ valeur: t.id, label: t.name, detail: estTechnicien(t.qualite) ? undefined : "assistant" }));
  };
  const multiGroupes = onglet === "sous_contrat" && !modification && lignesSupp.length > 0;
  const tousLesCollaborateurs = multiGroupes ? [...new Set([...technicienIds, ...lignesSupp.flatMap((l) => l.technicienIds)])] : technicienIds;
  const nbCollaborateurs = multiGroupes ? technicienIds.length + lignesSupp.reduce((t, l) => t + l.technicienIds.length, 0) : technicienIds.length;
  const heuresTotal = heuresParTechnicien * Math.max(1, nbCollaborateurs);

  function changerOnglet(o: Onglet) {
    setOnglet(o);
    setClientNom("");
    setSiteId("");
    setDevisId("");
    setPosteId("");
    setDemandeNature("");
    setDemandeObjet("");
    setDemandeContact("");
    setTacheType("");
    setTacheDescription("");
    setTacheEquipementId("");
    setTacheFournisseurId("");
    setTacheCommandeId("");
    setTacheContact("");
    setVisite(null);
    setAutresChoisies(null);
    setConflits(null);
    setAlertesQuota(null);
    setGroupes([]);
    setLignesSupp([]);
  }

  function changerHeures(date: string, valeur: string) {
    setHeuresSaisies((h) => ({ ...h, [date]: valeur }));
    setAlertesQuota(null);
  }

  function construireBase() {
    const series = onglet === "sous_contrat" && visite ? trierSeries([{ numero: visite.numero, total: visite.total }, ...autres]) : [];
    const site = sites.find((s) => s.id === siteId);
    const tache = onglet === "tache";
    const intervention = onglet !== "hors_client" && !tache;
    const fournisseur = tache && tacheFournisseurId ? optionsTache?.fournisseurs.find((f) => f.id === tacheFournisseurId) : undefined;
    return {
      site_id: intervention ? siteId || null : null,
      devis_id: onglet === "prestation" ? devisId || null : null,
      poste_hors_client_id: onglet === "hors_client" ? posteId || null : null,
      client_nom: tache ? (site ? clientNom : (fournisseur?.nom ?? "")) : intervention ? clientNom : (poste?.client ?? ""),
      site: tache ? (site ? site.site : (fournisseur?.commune ?? "")) : intervention ? (site?.site ?? "") : (poste?.site ?? ""),
      tache_type: tache ? tacheType : "",
      tache_description: tache ? tacheDescription.trim() : "",
      tache_site_id: tache ? siteId || null : null,
      tache_equipement_id: tache && siteId ? tacheEquipementId || null : null,
      tache_fournisseur_id: tache ? tacheFournisseurId || null : null,
      tache_commande_id: tache ? tacheCommandeId || null : null,
      tache_contact: tache && tacheFournisseurId ? tacheContact.trim() : "",
      heure_debut: heureDebut ? heureDebut.slice(0, 5) : null,
      observations,
      technicien_ids: technicienIds,
      visite_numero: series[0]?.numero ?? null,
      visite_total: series[0]?.total ?? null,
      autres_series: series.slice(1),
      visite_annee: onglet === "sous_contrat" ? (visite?.annee ?? null) : null,
      demande_nature: onglet === "demande" ? demandeNature : "",
      demande_objet: onglet === "demande" ? demandeObjet.trim() : "",
      demande_contact: onglet === "demande" ? demandeContact.trim() : "",
      groupes: onglet === "sous_contrat" ? groupes : [],
    };
  }

  /// Un seul enregistrement à la fois : le verrou est pris dès le clic, avant
  /// les contrôles, pour qu'un second clic ne crée pas de doublon.
  async function soumettre() {
    if (verrou.current) return;
    verrou.current = true;
    setPending(true);
    try {
      await controlerEtEnregistrer();
    } catch (e) {
      setErreur(`Enregistrement interrompu : ${e instanceof Error ? e.message : "erreur réseau"}. Vérifie le planning avant de recommencer.`);
    } finally {
      verrou.current = false;
      setPending(false);
    }
  }

  async function controlerEtEnregistrer() {
    setErreur(null);
    if (onglet === "prestation" && !devisId) return signaler("Choisis la prestation sur commande", "planning-prestation");
    if (onglet === "sous_contrat" && !clientNom) return signaler("Choisis le client", "planning-client");
    if (onglet === "sous_contrat" && !siteId) return signaler("Choisis le site", "planning-site");
    if (onglet === "hors_client" && !posteId) return signaler("Choisis le poste hors client", "planning-poste");
    if (onglet === "tache" && !tacheType) return signaler("Choisis le type de tâche", "planning-tache-type");
    if (onglet === "tache" && !tacheDescription.trim()) return signaler("Écris la description de la tâche", "planning-tache-description");
    if (onglet === "demande" && !clientNom) return signaler("Choisis le client", "planning-demande-client");
    if (onglet === "demande" && !siteId) return signaler("Choisis le site", "planning-demande-site");
    if (onglet === "demande" && !demandeNature) return signaler("Choisis la nature de la demande", "planning-demande-nature");
    if (onglet === "demande" && !demandeObjet.trim()) return signaler("Écris l'objet de la demande", "planning-demande-objet");
    if (onglet === "sous_contrat") {
      if (!visite || !(visite.numero >= 1) || !(visite.total >= 1) || visite.total > 12)
        return signaler("Renseigne la visite (n° et nombre de visites par an, 12 au plus)", "planning-visite-numero");
      if (visite.numero > visite.total)
        return signaler(`La visite ${visite.numero} dépasse le nombre de visites par an (${visite.total})`, "planning-visite-numero");
      if (!(visite.annee >= 2000 && visite.annee <= 2100)) return signaler("Renseigne l'année de la visite", "planning-visite-annee");
    }
    if (technicienIds.length === 0)
      return signaler(groupes.length && multiGroupes ? `Choisis au moins un collaborateur pour ${groupes.join(", ")}` : "Choisis au moins un technicien", "planning-techniciens");
    if (onglet === "sous_contrat") {
      if (multiGroupes && groupes.length === 0)
        return signaler("Coche les groupes de la première équipe (« Tout le site » n'est pas possible avec plusieurs équipes)", "planning-groupe");
      const vus = new Set<string>(groupes);
      for (const l of lignesSupp) {
        if (l.groupes.length === 0) return signaler("Coche au moins un groupe pour chaque équipe supplémentaire", `planning-groupe-${l.cle}`);
        const doublon = l.groupes.find((g) => vus.has(g));
        if (doublon) return signaler(`Le groupe ${doublon} est coché dans deux équipes`, `planning-groupe-${l.cle}`);
        l.groupes.forEach((g) => vus.add(g));
        if (l.technicienIds.length === 0) return signaler(`Choisis au moins un collaborateur pour ${l.groupes.join(", ")}`, `planning-techniciens-${l.cle}`);
      }
      const equipes = [
        { groupes, ids: technicienIds, champ: "planning-techniciens" },
        ...(multiGroupes ? lignesSupp.map((l) => ({ groupes: l.groupes, ids: l.technicienIds, champ: `planning-techniciens-${l.cle}` })) : []),
      ];
      const sansTechnicien = equipes.find((e) => groupeReserve(e.groupes) && !e.ids.some(estTech));
      if (sansTechnicien) {
        const reserves = sansTechnicien.groupes.filter((n) => (groupeInfo(n)?.reserves ?? 0) > 0);
        return signaler(
          `${reserves.length ? `${reserves.length > 1 ? "Les groupes" : "Le groupe"} ${reserves.join(", ")}` : "Ce site"} a des équipements réservés au technicien : un assistant ne peut pas y aller seul, ajoute un technicien`,
          sansTechnicien.champ,
        );
      }
    }
    if (!dateDebut) return signaler("Renseigne la date", "planning-date");
    if (!modification && dateFin && dateFin < dateDebut) return signaler("La date de fin est avant la date de début", "planning-date-fin");
    if (dateInterditeEnModif) return signaler("Impossible de planifier une intervention client un week-end ou un jour férié", "planning-date");
    if (jours.length === 0)
      return signaler(
        onglet === "hors_client" ? "Aucun jour de semaine dans la période" : "Aucun jour ouvré dans la période (week-ends et jours fériés exclus)",
        "planning-date",
      );
    const jourSansHeure = jours.find((j) => !(j.heures > 0));
    if (jourSansHeure) return signaler(`Heures du ${dateFr(jourSansHeure.date)} à renseigner`, `planning-heures-${jourSansHeure.date}`);

    if (estAbsence && conflits === null) {
      const trouves = await chercherConflitsAbsence(technicienIds, jours.map((j) => j.date));
      const autres = trouves.filter((c) => c.id !== creneauAModifier?.id);
      if (autres.length > 0) {
        setConflits(autres);
        return;
      }
    }
    if (alertesQuota === null) {
      const alertes = await verifierQuotaJours(tousLesCollaborateurs, jours, creneauAModifier?.id);
      if (alertes.length > 0) {
        setAlertesQuota(alertes);
        return;
      }
    }

    const base = construireBase();
    let ids: string[] = [];
    if (creneauAModifier) {
      const res = await modifierCreneau(creneauAModifier.id, { ...base, date: jours[0].date, heures_prevues: jours[0].heures });
      if (!res.ok) return setErreur(res.erreur);
      ids = [creneauAModifier.id];
      setAccordAnnule(Boolean(res.demandeAnnulee));
    } else {
      const res = await creerCreneaux(base, jours);
      if (!res.ok) return setErreur(res.erreur);
      ids = res.ids;
      if (multiGroupes) {
        for (const l of lignesSupp) {
          const r = await creerCreneaux({ ...base, groupes: l.groupes, technicien_ids: l.technicienIds }, jours);
          if (!r.ok) {
            router.refresh();
            return setErreur(`Équipe ${l.groupes.join(", ")} non enregistrée : ${r.erreur}. Les groupes précédents sont enregistrés : vérifie le planning.`);
          }
          ids = [...ids, ...r.ids];
        }
      }
    }
    router.refresh();
    if (onglet === "prestation") onEnregistre?.();
    if (onglet === "hors_client" || onglet === "tache") return onFerme();
    setEnregistre({ ids, jours, visite: onglet === "sous_contrat" ? visite : null, autres: onglet === "sous_contrat" ? autres : [] });
  }

  const suivante =
    enregistre?.visite && !modification
      ? proposerVisiteSuivante(
          // La série la plus fréquente donne la date de la prochaine intervention.
          { ...[enregistre.visite, ...enregistre.autres].reduce((m, s) => (s.total > m.total ? s : m)), annee: enregistre.visite.annee },
          enregistre.jours[0].date, enregistre.jours.length, joursFeries)
      : null;

  function planifierSuivante() {
    if (!suivante) return;
    setVisite(suivante.visite);
    setAutresChoisies(null);
    setDateDebut(suivante.debut);
    setDateFin(suivante.fin);
    setHeuresSaisies({});
    setObservations("");
    setAlertesQuota(null);
    setConflits(null);
    setEnregistre(null);
  }

  function champVisite(cle: keyof Visite, valeur: string) {
    setVisite((v) => ({ ...(v ?? { numero: 1, total: 1, annee: anneeVisite }), [cle]: Number(valeur) }));
  }

  return (
    <div className="fixed inset-0 z-30 flex bg-slate-900/40 p-1 sm:p-2">
      <div className="h-full w-full overflow-y-auto rounded-2xl bg-white p-4 shadow-xl sm:p-6">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-bold text-slate-900">
            {enregistre ? "Créneau enregistré" : modification ? "Modifier le créneau" : "Nouveau créneau"}
          </h2>
          <button onClick={onFerme} className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100">
            <X className="h-5 w-5" strokeWidth={2} />
          </button>
        </div>
        {fenetre}

        {enregistre ? (
          <div className="space-y-4">
            <div className="flex items-start gap-3 rounded-xl bg-green-50 p-4">
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-brand-green" />
              <div className="text-sm text-slate-700">
                <p className="font-semibold text-slate-900">
                  {enregistre.ids.length} créneau{enregistre.ids.length > 1 ? "x" : ""} enregistré{enregistre.ids.length > 1 ? "s" : ""} —{" "}
                  {clientNom}
                </p>
                <p>{enregistre.jours.map((j) => dateFr(j.date)).join(", ")}</p>
                {enregistre.visite && (
                  <p>
                    Visite {libelleSeries([enregistre.visite, ...enregistre.autres])} — {enregistre.visite.annee}
                  </p>
                )}
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 p-4">
              <p className="mb-2 flex items-center gap-1.5 text-sm font-bold text-slate-900">
                <Mail className="h-4 w-4" strokeWidth={2.25} />
                Demander l&apos;accord du client
              </p>
              <p className="mb-3 text-xs text-slate-500">
                Le client reçoit un lien pour confirmer ces dates ou en proposer d&apos;autres (jamais les noms des techniciens). Sans réponse, il
                est relancé automatiquement.
              </p>
              {accordAnnule && (
                <p className="mb-3 rounded-lg bg-red-50 px-3 py-2 text-sm font-semibold text-red-700">
                  La date a changé : l&apos;accord précédent du client est annulé. Envoie-lui la nouvelle date ci-dessous.
                </p>
              )}
              <DemandeValidation creneauId={enregistre.ids[0]} />
            </div>

            {suivante && (
              <div className="rounded-xl border border-brand-green/30 bg-brand-green/5 p-4">
                <p className="mb-2 flex items-center gap-1.5 text-sm font-bold text-slate-900">
                  <CalendarClock className="h-4 w-4" strokeWidth={2.25} />
                  Planifier la visite suivante ?
                </p>
                <p className="mb-3 text-sm text-slate-700">
                  Visite {suivante.visite.numero} de {suivante.visite.total} — {suivante.visite.annee}, vers le{" "}
                  <strong>
                    {formaterJourLong(suivante.debut)} {suivante.debut.slice(0, 4)}
                  </strong>
                  {suivante.fin !== suivante.debut && (
                    <>
                      {" "}
                      au {formaterJourLong(suivante.fin)} {suivante.fin.slice(0, 4)}
                    </>
                  )}
                  .
                </p>
                <button
                  onClick={planifierSuivante}
                  className="rounded-lg bg-brand-green px-4 py-2 text-sm font-semibold text-white hover:bg-brand-green-dark"
                >
                  Oui, planifier la visite suivante
                </button>
              </div>
            )}

            <div className="flex justify-end">
              <button onClick={onFerme} className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50">
                {suivante ? "Non, terminer" : "Fermer"}
              </button>
            </div>
          </div>
        ) : (
          <>
            <AlerteImpayes siteId={siteId} className="mb-3" />
            {erreur && <p className="mb-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{erreur}</p>}

            <div className="mb-4 grid grid-cols-2 gap-1.5 rounded-xl bg-slate-100 p-1 sm:grid-cols-5">
              {(
                [
                  { v: "sous_contrat", l: "Sous contrat" },
                  { v: "prestation", l: "Prestation sur commande" },
                  { v: "hors_client", l: "Poste hors client" },
                  { v: "demande", l: "Demande client" },
                  { v: "tache", l: "Tâche" },
                ] as { v: Onglet; l: string }[]
              ).map((o) => (
                <button
                  key={o.v}
                  type="button"
                  onClick={() => changerOnglet(o.v)}
                  className={`rounded-lg px-2 py-2 text-xs font-semibold sm:text-sm ${
                    onglet === o.v
                      ? o.v === "hors_client"
                        ? "bg-amber-500 text-white shadow-sm"
                        : o.v === "demande"
                          ? "bg-violet-600 text-white shadow-sm"
                          : o.v === "tache"
                          ? "bg-cyan-600 text-white shadow-sm"
                          : "bg-brand-green text-white shadow-sm"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  {o.l}
                </button>
              ))}
            </div>

            <div className="grid gap-5 md:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
              <div className="space-y-4">
                {onglet === "sous_contrat" && (
                  <>
                    <ChoixClientSite
                      sites={sitesSousContrat}
                      clientNom={clientNom}
                      siteId={siteId}
                      idClient="planning-client"
                      idSite="planning-site"
                      onChange={(choix) => {
                        setClientNom(choix.clientNom);
                        if (choix.siteId !== siteId) {
                          setSiteId(choix.siteId);
                          setVisite(null);
                          setAutresChoisies(null);
                          setGroupes([]);
                          setLignesSupp([]);
                        }
                      }}
                    />
                    {siteId && (
                      <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                        <p className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-500">Visite d&apos;entretien</p>
                        {chargementInfo && !info ? (
                          <p className="text-sm text-slate-400">Calcul…</p>
                        ) : (
                          <>
                            <div className="mb-3 flex flex-wrap items-center gap-2 text-sm text-slate-700">
                              Visite
                              <input
                                id="planning-visite-numero"
                                type="number"
                                min={1}
                                max={12}
                                value={visite?.numero || ""}
                                onChange={(e) => champVisite("numero", e.target.value)}
                                className="w-16 rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-center"
                              />
                              de
                              <input
                                type="number"
                                min={1}
                                max={12}
                                value={visite?.total || ""}
                                onChange={(e) => champVisite("total", e.target.value)}
                                className="w-16 rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-center"
                              />
                              —
                              <input
                                id="planning-visite-annee"
                                type="number"
                                min={2000}
                                max={2100}
                                value={visite?.annee || ""}
                                onChange={(e) => champVisite("annee", e.target.value)}
                                className="w-20 rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-center"
                              />
                            </div>
                            {info && (
                              <div className="space-y-1 text-sm">
                                {visite && !serieInfo && (
                                  <p className="font-semibold text-amber-700">
                                    Aucun équipement de ce site n&apos;est à {visite.total} visite{visite.total > 1 ? "s" : ""} par an (fréquences du parc :{" "}
                                    {info.series.map((s) => s.frequence).join(", ")}).
                                  </p>
                                )}
                                {toutesPlacees && (
                                  <p className="font-semibold text-amber-700">Toutes les visites {info.annee} sont faites ou planifiées.</p>
                                )}
                                {visiteInfo && (
                                  <p className="text-slate-700">
                                    <strong>Site</strong> — visite {visiteInfo.numero} de {visite!.total} : {formaterHeures(visiteInfo.heures.tech)} tech +{" "}
                                    {formaterHeures(visiteInfo.heures.assistant)} assistant ={" "}
                                    <strong>{formaterHeures(visiteInfo.heures.total)}</strong>
                                  </p>
                                )}
                                <p className="text-xs text-slate-400">
                                  Calculé sur {info.equipementsCalcules} équipement{info.equipementsCalcules > 1 ? "s" : ""} sous contrat (Référentiel
                                  Heures) · heures vendues au contrat : {formaterHeures(info.heuresContrat)} / an
                                </p>
                                {info.equipementsSansHeures > 0 && (
                                  <p className="text-xs text-amber-700">
                                    {info.equipementsSansHeures} équipement{info.equipementsSansHeures > 1 ? "s" : ""} sans heures (fréquence ou référence
                                    manquante dans la GMAO).
                                  </p>
                                )}
                                {visiteInfo?.faite && <p className="font-semibold text-amber-700">Cette visite est déjà faite (BI validé).</p>}
                                {visiteInfo && visiteInfo.programmees > 0 && (
                                  <p className="text-slate-600">Déjà programmé pour cette visite : {formaterHeures(visiteInfo.programmees)}</p>
                                )}
                                <AutresSeries
                                  frequences={info.series.map((s) => ({ freq: s.frequence, nb: s.equipements }))}
                                  totalPrincipal={visite?.total ?? 0}
                                  autres={autres}
                                  onChange={setAutresChoisies}
                                  detail={(s) => {
                                    const v = infoDe(s);
                                    if (!v) return "";
                                    const dejaPosees = v.programmees > 0 ? ` · ${formaterHeures(v.programmees)} déjà posées` : "";
                                    return `: ${formaterHeures(v.heures.total)}${v.faite ? " (déjà faite)" : dejaPosees}`;
                                  }}
                                />
                                {modification && info.series.length > 1 && (
                                  <p className="text-xs text-slate-400">Un changement de séries s&apos;applique à tous les créneaux de cette intervention.</p>
                                )}
                                {resteAvant !== null && (
                                  <p className="text-base font-bold text-slate-900">
                                    Heures à planifier : {formaterHeures(resteAvant)}
                                    {heuresTotal > 0 && (
                                      <span
                                        className={`ml-2 text-sm font-semibold ${
                                          resteAvant - heuresTotal < -0.01 ? "text-amber-600" : "text-brand-green-dark"
                                        }`}
                                      >
                                        → reste {formaterHeures(resteAvant - heuresTotal)} après ce créneau
                                      </span>
                                    )}
                                  </p>
                                )}
                                <div className="flex flex-wrap gap-1.5 pt-1">
                                  {(serieInfo?.visites ?? []).map((v) => (
                                    <span
                                      key={v.numero}
                                      className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
                                        v.faite
                                          ? "bg-slate-200 text-slate-600"
                                          : v.programmees > 0 && v.programmees >= v.heures.total - 0.01
                                            ? "bg-brand-green/15 text-brand-green-dark"
                                            : v.programmees > 0
                                              ? "bg-amber-100 text-amber-700"
                                              : "bg-white text-slate-500 ring-1 ring-slate-200"
                                      }`}
                                    >
                                      V{v.numero}{" "}
                                      {v.faite
                                        ? "faite"
                                        : `${v.programmees > 0 ? `${formaterHeures(v.programmees)} / ` : ""}${formaterHeures(v.heures.total)}`}
                                    </span>
                                  ))}
                                </div>
                              </div>
                            )}
                          </>
                        )}
                      </div>
                    )}
                    {siteId && info && (
                      <div className="rounded-xl border border-teal-200 bg-teal-50/40 p-4">
                        <label className={ETIQUETTE}>Groupes (facultatif — rien de coché = tout le site)</label>
                        <ChoixGroupes
                          id="planning-groupe"
                          groupes={info.groupes}
                          valeurs={groupes}
                          pris={lignesSupp.flatMap((l) => l.groupes)}
                          heures={(n) => heuresGroupes([n]).total}
                          planifiees={planifieesGroupe}
                          onChange={setGroupes}
                        />
                        {groupes.length > 0 && <ResumeGroupes gs={groupes.map(groupeInfo)} heures={heuresGroupes(groupes)} />}
                        {!modification && groupes.length > 0 && (
                          <div className="mt-4 space-y-3">
                            {lignesSupp.map((l) => (
                              <div key={l.cle} className="rounded-lg border border-slate-200 bg-white p-3">
                                <div className="mb-2 flex items-center justify-between gap-2">
                                  <p className="text-xs font-bold uppercase tracking-wide text-slate-500">Autre équipe, mêmes dates</p>
                                  <button
                                    type="button"
                                    onClick={() => setLignesSupp((ls) => ls.filter((x) => x.cle !== l.cle))}
                                    className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100"
                                    title="Retirer cette équipe"
                                  >
                                    <X className="h-4 w-4" />
                                  </button>
                                </div>
                                <label className={ETIQUETTE}>Groupes</label>
                                <ChoixGroupes
                                  id={`planning-groupe-${l.cle}`}
                                  groupes={info.groupes}
                                  valeurs={l.groupes}
                                  pris={[...groupes, ...lignesSupp.filter((x) => x.cle !== l.cle).flatMap((x) => x.groupes)]}
                                  heures={(n) => heuresGroupes([n]).total}
                                  planifiees={planifieesGroupe}
                                  onChange={(v) => setLignesSupp((ls) => ls.map((x) => (x.cle === l.cle ? { ...x, groupes: v } : x)))}
                                />
                                {l.groupes.length > 0 && <ResumeGroupes gs={l.groupes.map(groupeInfo)} heures={heuresGroupes(l.groupes)} />}
                                <label className={`${ETIQUETTE} mt-3`}>Collaborateur(s)</label>
                                <ListeMultiRecherche
                                  id={`planning-techniciens-${l.cle}`}
                                  valeurs={l.technicienIds}
                                  onChange={(v) => {
                                    setLignesSupp((ls) => ls.map((x) => (x.cle === l.cle ? { ...x, technicienIds: v } : x)));
                                    setAlertesQuota(null);
                                  }}
                                  placeholder="Tape pour chercher un collaborateur"
                                  vide="Aucun collaborateur trouvé"
                                  options={optionsTechniciens(l.groupes, l.technicienIds)}
                                />
                                {l.groupes.length > 0 && groupeReserve(l.groupes) && l.technicienIds.length > 0 && !l.technicienIds.some(estTech) && (
                                  <p className="mt-2 rounded-lg bg-orange-100 px-3 py-2 text-sm font-semibold text-orange-800">
                                    ⚠ Technicien requis : ce groupe a des équipements réservés au technicien.
                                  </p>
                                )}
                              </div>
                            ))}
                            <button
                              type="button"
                              onClick={() => setLignesSupp((ls) => [...ls, { cle: Date.now(), groupes: [], technicienIds: [] }])}
                              className="inline-flex items-center gap-1.5 rounded-lg bg-white px-3 py-1.5 text-sm font-semibold text-teal-700 shadow-sm ring-1 ring-teal-200 hover:bg-teal-50"
                            >
                              <Plus className="h-4 w-4" strokeWidth={2.25} />
                              D&apos;autres groupes avec un autre collaborateur
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                  </>
                )}

                {onglet === "demande" && (
                  <>
                    <ChoixClientSite
                      sites={sites}
                      clientNom={clientNom}
                      siteId={siteId}
                      idClient="planning-demande-client"
                      idSite="planning-demande-site"
                      onChange={(choix) => {
                        setClientNom(choix.clientNom);
                        setSiteId(choix.siteId);
                      }}
                    />
                    <div>
                      <label className={ETIQUETTE}>Nature de la demande</label>
                      <select id="planning-demande-nature" value={demandeNature} onChange={(e) => setDemandeNature(e.target.value)} className={CHAMP}>
                        <option value="">— choisir —</option>
                        {NATURES_DEMANDE.map((n) => (
                          <option key={n} value={n}>
                            {n}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className={ETIQUETTE}>Objet de la demande</label>
                      <textarea
                        id="planning-demande-objet"
                        value={demandeObjet}
                        onChange={(e) => setDemandeObjet(e.target.value)}
                        rows={3}
                        placeholder="Ex : remplacement d'un climatiseur classique dans une cabine du spa"
                        className={CHAMP}
                      />
                    </div>
                    <div>
                      <label className={ETIQUETTE}>Contact sur place (optionnel)</label>
                      {interlocuteursSite.length > 0 && (
                        <select
                          value=""
                          onChange={(e) => e.target.value && setDemandeContact(e.target.value)}
                          className={`${CHAMP} mb-2`}
                        >
                          <option value="">— choisir un interlocuteur du site —</option>
                          {interlocuteursSite.map((i) => (
                            <option key={i.role} value={i.texte}>
                              {i.role} : {i.texte}
                            </option>
                          ))}
                        </select>
                      )}
                      {siteId && interlocuteurs?.siteId === siteDemande && interlocuteursSite.length === 0 && (
                        <p className="mb-1 text-xs text-slate-400">Aucun interlocuteur renseigné sur la fiche de ce site.</p>
                      )}
                      <input
                        value={demandeContact}
                        onChange={(e) => setDemandeContact(e.target.value)}
                        placeholder="Ex : Eric NEANT — 0262 24 42 04"
                        className={CHAMP}
                      />
                    </div>
                  </>
                )}

                {onglet === "tache" && (
                  <>
                    <div>
                      <label className={ETIQUETTE}>Type de tâche</label>
                      <select id="planning-tache-type" value={tacheType} onChange={(e) => setTacheType(e.target.value)} className={CHAMP}>
                        <option value="">— choisir —</option>
                        {TYPES_TACHE.map((t) => (
                          <option key={t} value={t}>
                            {t}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className={ETIQUETTE}>Description</label>
                      <textarea
                        id="planning-tache-description"
                        value={tacheDescription}
                        onChange={(e) => setTacheDescription(e.target.value)}
                        rows={2}
                        placeholder="Ex : récupérer le compresseur commandé chez Clim Distribution"
                        className={CHAMP}
                      />
                    </div>
                    <div className="rounded-xl border border-cyan-200 bg-cyan-50/40 p-3">
                      <p className="mb-2 text-xs font-bold uppercase tracking-wide text-cyan-800">Client / site (facultatif)</p>
                      <ChoixClientSite
                        sites={sites}
                        clientNom={clientNom}
                        siteId={siteId}
                        obligatoire={false}
                        idClient="planning-tache-client"
                        idSite="planning-tache-site"
                        onChange={(choix) => {
                          setClientNom(choix.clientNom);
                          setSiteId(choix.siteId);
                          setTacheEquipementId("");
                        }}
                      />
                      {siteId && (
                        <div className="mt-2">
                          <label className={ETIQUETTE}>Équipement (facultatif)</label>
                          <div className="flex gap-2">
                            <div className="min-w-0 flex-1">
                              <ListeRecherche
                                id="planning-tache-equipement"
                                valeur={tacheEquipementId}
                                onChange={setTacheEquipementId}
                                placeholder="Tape un nom, un groupe, une localisation"
                                vide="Aucun équipement sur ce site"
                                options={equipementsDuSite.map((e) => ({
                                  valeur: e.id,
                                  label: e.nom || "(sans nom)",
                                  detail: [e.groupe, e.localisation].filter(Boolean).join(" — ") || undefined,
                                }))}
                              />
                            </div>
                            {tacheEquipementId && (
                              <button type="button" onClick={() => setTacheEquipementId("")} className="rounded-lg bg-slate-500 px-3 text-xs font-semibold text-white hover:bg-slate-600">
                                Retirer
                              </button>
                            )}
                          </div>
                        </div>
                      )}
                      {(siteId || clientNom) && (
                        <button
                          type="button"
                          onClick={() => {
                            setClientNom("");
                            setSiteId("");
                            setTacheEquipementId("");
                          }}
                          className="mt-2 rounded-lg bg-slate-500 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-600"
                        >
                          Retirer le client
                        </button>
                      )}
                    </div>
                    <div className="rounded-xl border border-cyan-200 bg-cyan-50/40 p-3">
                      <p className="mb-2 text-xs font-bold uppercase tracking-wide text-cyan-800">Fournisseur (facultatif)</p>
                      <div className="flex gap-2">
                        <div className="min-w-0 flex-1">
                          <ListeRecherche
                            id="planning-tache-fournisseur"
                            valeur={tacheFournisseurId}
                            onChange={(id) => {
                              if (id !== tacheFournisseurId) setTacheContact("");
                              setTacheFournisseurId(id);
                              if (tacheCommandeId && optionsTache?.commandes.find((c) => c.id === tacheCommandeId)?.fournisseur_id !== id) setTacheCommandeId("");
                            }}
                            placeholder={optionsTache ? "Tape pour chercher le fournisseur" : "Chargement…"}
                            vide="Aucun fournisseur trouvé"
                            options={(optionsTache?.fournisseurs ?? []).map((f) => ({ valeur: f.id, label: f.nom, detail: f.commune || undefined }))}
                          />
                        </div>
                        {tacheFournisseurId && (
                          <button
                            type="button"
                            onClick={() => {
                              setTacheFournisseurId("");
                              setTacheCommandeId("");
                              setTacheContact("");
                            }}
                            className="rounded-lg bg-slate-500 px-3 text-xs font-semibold text-white hover:bg-slate-600"
                          >
                            Retirer
                          </button>
                        )}
                      </div>
                      {tacheFournisseurId && (
                        <div className="mt-2">
                          <label className={ETIQUETTE}>Interlocuteur (facultatif)</label>
                          {interlocuteursFournisseur.length > 0 ? (
                            <select value="" onChange={(e) => e.target.value && setTacheContact(e.target.value)} className={`${CHAMP} mb-2`}>
                              <option value="">— choisir un interlocuteur du fournisseur —</option>
                              {interlocuteursFournisseur.map((i) => (
                                <option key={i} value={i}>
                                  {i}
                                </option>
                              ))}
                            </select>
                          ) : (
                            <p className="mb-1 text-xs text-slate-400">Aucun interlocuteur renseigné sur la fiche de ce fournisseur.</p>
                          )}
                          <input
                            id="planning-tache-contact"
                            value={tacheContact}
                            onChange={(e) => setTacheContact(e.target.value)}
                            placeholder="Ex : Jean MARTIN — 0692 12 34 56"
                            className={CHAMP}
                          />
                        </div>
                      )}
                      <div className="mt-2">
                        <label className={ETIQUETTE}>N° de commande (facultatif)</label>
                        <div className="flex gap-2">
                          <div className="min-w-0 flex-1">
                            <ListeRecherche
                              id="planning-tache-commande"
                              valeur={tacheCommandeId}
                              onChange={(id) => {
                                setTacheCommandeId(id);
                                const c = optionsTache?.commandes.find((x) => x.id === id);
                                if (c && c.fournisseur_id !== tacheFournisseurId) {
                                  setTacheFournisseurId(c.fournisseur_id);
                                  setTacheContact("");
                                }
                              }}
                              placeholder="Tape un n° de commande"
                              vide="Aucune commande"
                              options={commandesTache.map((c) => ({
                                valeur: c.id,
                                label: c.numero || "(sans numéro)",
                                detail: [optionsTache?.fournisseurs.find((f) => f.id === c.fournisseur_id)?.nom, c.date_commande ? dateFr(c.date_commande.slice(0, 10)) : ""]
                                  .filter(Boolean)
                                  .join(" — ") || undefined,
                              }))}
                            />
                          </div>
                          {tacheCommandeId && (
                            <button type="button" onClick={() => setTacheCommandeId("")} className="rounded-lg bg-slate-500 px-3 text-xs font-semibold text-white hover:bg-slate-600">
                              Retirer
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  </>
                )}

                {onglet === "prestation" && (
                  <div>
                    <label className={ETIQUETTE}>Prestation sur commande (devis à réaliser)</label>
                    <ListeRecherche
                      id="planning-prestation"
                      valeur={devisId}
                      onChange={(id) => {
                        const d = devisARealiser.find((x) => x.id === id);
                        setDevisId(id);
                        setClientNom(d?.client_nom ?? "");
                        setSiteId(d?.site_id ?? "");
                      }}
                      placeholder="Tape un client, un site ou un n° de devis"
                      vide="Aucune prestation à réaliser"
                      options={devisARealiser.map((d) => ({
                        valeur: d.id,
                        label: `${d.numero || "(sans référence)"} — ${d.client_nom} — ${d.client_site}`,
                        detail: d.libelle || undefined,
                      }))}
                    />
                    {devisId && devisARealiser.find((d) => d.id === devisId)?.libelle && (
                      <p className="mt-1.5 text-xs text-slate-600">{devisARealiser.find((d) => d.id === devisId)?.libelle}</p>
                    )}
                  </div>
                )}

                {onglet === "hors_client" && (
                  <div>
                    <label className={ETIQUETTE}>Poste hors client</label>
                    <ListeRecherche
                      id="planning-poste"
                      valeur={posteId}
                      onChange={(id) => {
                        setPosteId(id);
                        setConflits(null);
                      }}
                      placeholder="Tape pour chercher le poste"
                      vide="Aucun poste trouvé"
                      options={postesHorsClient.map((p) => ({ valeur: p.id, label: p.client, detail: p.site || undefined }))}
                    />
                  </div>
                )}

                <div>
                  <label className={ETIQUETTE}>Observations</label>
                  <textarea value={observations} onChange={(e) => setObservations(e.target.value)} rows={3} className={CHAMP} />
                </div>
              </div>

              <div className="space-y-4">
                <div>
                  <label className={ETIQUETTE}>{onglet === "sous_contrat" && groupes.length ? `Collaborateur(s) — ${groupes.join(", ")}` : "Technicien(s)"}</label>
                  <ListeMultiRecherche
                    id="planning-techniciens"
                    valeurs={technicienIds}
                    onChange={(v) => {
                      setTechnicienIds(v);
                      setConflits(null);
                      setAlertesQuota(null);
                    }}
                    placeholder="Tape pour chercher un technicien"
                    vide="Aucun technicien trouvé"
                    options={onglet === "sous_contrat" ? optionsTechniciens(groupes, technicienIds) : techniciens.map((t) => ({ valeur: t.id, label: t.name }))}
                  />
                  {onglet === "sous_contrat" && siteId && groupeReserve(groupes) && technicienIds.length > 0 && !technicienIds.some(estTech) && (
                    <p className="mt-2 rounded-lg bg-orange-100 px-3 py-2 text-sm font-semibold text-orange-800">
                      ⚠ Technicien requis : {groupes.length ? "ces groupes" : "ce site"} a des équipements réservés au technicien, et aucun technicien n&apos;est dans
                      l&apos;équipe.
                    </p>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className={ETIQUETTE}>{modification ? "Date" : "Du"}</label>
                    <input
                      id="planning-date"
                      type="date"
                      value={dateDebut}
                      onChange={(e) => {
                        const v = e.target.value;
                        setDateDebut(v);
                        if (!dateFin || dateFin < v || modification) setDateFin(v);
                        setConflits(null);
                        setAlertesQuota(null);
                      }}
                      className={CHAMP}
                    />
                  </div>
                  {modification ? (
                    <div>
                      <label className={ETIQUETTE}>Heure de début (optionnel)</label>
                      <input type="time" value={heureDebut} onChange={(e) => setHeureDebut(e.target.value)} className={CHAMP} />
                    </div>
                  ) : (
                    <div>
                      <label className={ETIQUETTE}>Au (inclus)</label>
                      <input
                        id="planning-date-fin"
                        type="date"
                        value={dateFin}
                        min={dateDebut || undefined}
                        onChange={(e) => {
                          setDateFin(e.target.value);
                          setConflits(null);
                          setAlertesQuota(null);
                        }}
                        className={CHAMP}
                      />
                    </div>
                  )}
                </div>
                {!modification && (
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className={ETIQUETTE}>Heure de début (optionnel)</label>
                      <input type="time" value={heureDebut} onChange={(e) => setHeureDebut(e.target.value)} className={CHAMP} />
                    </div>
                  </div>
                )}
                {dateInterditeEnModif && (
                  <p className="text-xs font-semibold text-red-600">Week-end ou jour férié : impossible pour une intervention client.</p>
                )}

                {jours.length > 0 && (
                  <div className="rounded-xl border border-slate-200">
                    <div className="max-h-80 divide-y divide-slate-100 overflow-y-auto">
                      {jours.map((j) => (
                        <div key={j.date} className="px-3 py-1.5 text-sm">
                        <div className="flex items-center justify-between gap-3">
                          <span className="text-slate-700">
                            {formaterJourLong(j.date)}
                            {joursFeries.includes(j.date) && <span className="ml-1 text-xs font-semibold text-red-600">férié</span>}
                          </span>
                          <span className="flex items-center gap-1">
                            <input
                              id={`planning-heures-${j.date}`}
                              type="number"
                              step="0.5"
                              min="0"
                              value={heuresSaisies[j.date] ?? String(j.parDefaut)}
                              onChange={(e) => changerHeures(j.date, e.target.value)}
                              className="w-20 rounded-lg border border-slate-200 px-2 py-1 text-right text-sm"
                            />
                            <span className="text-xs text-slate-400">h</span>
                          </span>
                        </div>
                        {equipesCharge
                          .filter((e) => e.ids.length > 0)
                          .map((e, idx, liste) => (
                            <div key={e.cle} className={liste.length > 1 ? "mt-1" : ""}>
                              {liste.length > 1 && (
                                <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
                                  Équipe {idx + 1}
                                  {e.groupes.length > 0 ? ` — ${e.groupes.join(", ")}` : ""}
                                </p>
                              )}
                              {e.ids.map((id) => {
                                const c = charge.find((x) => x.date === j.date && x.technicienId === id);
                                if (!c) return null;
                                const nb = nbFoisCollaborateur.get(id) ?? 1;
                                const reste = Math.round((c.quota - c.deja) * 100) / 100;
                                const besoin = j.heures * nb;
                                const nom = techniciens.find((t) => t.id === id)?.name ?? "";
                                const couleur = reste <= 0 ? "text-red-600" : besoin > reste + 0.01 ? "text-orange-600" : "font-semibold text-blue-700";
                                return (
                                  <p key={id} className={`mt-0.5 text-xs ${couleur}`} title={c.details.join("\n")}>
                                    {nom} : {c.deja > 0 ? <>déjà {formaterHeures(c.deja)} ce jour ({c.details.join(" · ")})</> : "libre ce jour"} —{" "}
                                    <strong>{reste <= 0 ? "complet" : `reste ${formaterHeures(reste)}`}</strong>
                                    {nb > 1 && (
                                      <strong>
                                        {" "}
                                        · dans {nb} équipes ce jour ({formaterHeures(besoin)})
                                      </strong>
                                    )}
                                  </p>
                                );
                              })}
                            </div>
                          ))}
                        </div>
                      ))}
                    </div>
                    <div className="border-t border-slate-200 bg-slate-50 px-3 py-2 text-sm">
                      <p className="text-slate-600">
                        {jours.length} jour{jours.length > 1 ? "s" : ""} · {formaterHeures(heuresParTechnicien)} par technicien
                      </p>
                      <p className="font-bold text-slate-900">
                        Heures prévues : {formaterHeures(heuresTotal)}
                        {nbCollaborateurs > 1 && <span className="font-normal text-slate-500"> ({nbCollaborateurs} collaborateurs)</span>}
                      </p>
                    </div>
                  </div>
                )}
                {!modification && onglet !== "hors_client" && dateDebut && (
                  <p className="text-xs text-slate-400">Les week-ends et jours fériés sont retirés automatiquement.</p>
                )}
                {onglet === "sous_contrat" && info && groupesCoches.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-xs font-bold uppercase tracking-wide text-slate-500">Déjà programmé pour cette visite</p>
                    {groupesCoches.map((nom) => {
                      const g = groupeInfo(nom);
                      const liste = seriesCreneau
                        .flatMap((s) => g?.creneaux[cleSerie(s)] ?? [])
                        .sort((a, b) => a.date.localeCompare(b.date));
                      const prevues = heuresGroupes([nom]).total;
                      const posees = planifieesGroupe(nom);
                      const reste = Math.round((prevues - posees) * 100) / 100;
                      return (
                        <div key={nom} className="rounded-xl border border-slate-200 text-sm">
                          <p className="border-b border-slate-100 bg-slate-50 px-3 py-1.5 font-bold text-blue-700">{nom}</p>
                          {liste.length === 0 ? (
                            <p className="px-3 py-2 text-xs text-slate-500">Rien de programmé pour l&apos;instant.</p>
                          ) : (
                            <ul className="divide-y divide-slate-100">
                              {liste.map((c) => {
                                const noms = c.techniciens.map((id) => techniciens.find((t) => t.id === id)?.name ?? "?");
                                const nb = Math.max(1, noms.length);
                                return (
                                  <li key={c.id} className="flex flex-wrap items-baseline justify-between gap-2 px-3 py-1.5 text-xs">
                                    <span className="font-semibold text-slate-700">{formaterJourLong(c.date)}</span>
                                    <span className="min-w-0 flex-1 text-slate-600">{noms.join(", ")}</span>
                                    <span className="font-semibold text-blue-700">
                                      {nb} × {formaterHeures(c.heures)} = {formaterHeures(c.part)}
                                    </span>
                                  </li>
                                );
                              })}
                            </ul>
                          )}
                          <p className="border-t border-slate-100 px-3 py-1.5 text-xs font-bold text-slate-800">
                            Total : {formaterHeures(posees)} / {formaterHeures(prevues)}
                            {reste > 0.01 ? <span className="text-red-600"> — reste {formaterHeures(reste)}</span> : <span className="text-green-700"> — complet</span>}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            {conflits && conflits.length > 0 && (
              <div className="mt-4 rounded-xl border border-amber-300 bg-amber-50 p-4">
                <p className="mb-2 flex items-center gap-1.5 text-sm font-bold text-amber-800">
                  <AlertTriangle className="h-4 w-4" strokeWidth={2.25} />
                  Déjà programmé sur un site ces jours-là
                </p>
                <ul className="mb-3 space-y-1.5">
                  {conflits.map((c) => (
                    <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 text-sm text-amber-900">
                      <span>
                        {dateFr(c.date)} — {c.client_nom} — {c.site} ({c.techniciens.join(", ")})
                      </span>
                      <button
                        type="button"
                        onClick={() => onVoirCreneau(c.id, c.date)}
                        className="rounded-lg bg-white px-3 py-1 text-xs font-semibold text-amber-800 shadow-sm hover:bg-amber-100"
                      >
                        Aller au créneau
                      </button>
                    </li>
                  ))}
                </ul>
                <p className="text-xs text-amber-800">L&apos;absence peut être enregistrée quand même ; ces créneaux restent à replanifier.</p>
              </div>
            )}

            {alertesQuota && alertesQuota.length > 0 && (
              <div className="mt-4 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-800">
                {alertesQuota.map((a, i) => (
                  <p key={i}>{a}</p>
                ))}
                <p className="mt-1 font-semibold">Continuer quand même ?</p>
              </div>
            )}

            <button
              onClick={soumettre}
              disabled={pending}
              className="mt-5 w-full rounded-xl bg-brand-green px-4 py-3 text-sm font-bold text-white shadow-sm hover:bg-brand-green-dark disabled:opacity-50"
            >
              {pending
                ? "Enregistrement..."
                : conflits?.length || alertesQuota?.length
                  ? "Enregistrer quand même"
                  : modification
                    ? "Enregistrer les modifications"
                    : jours.length > 1
                      ? `Enregistrer les ${jours.length} jours`
                      : "Enregistrer"}
            </button>
          </>
        )}
      </div>
    </div>
  );
}

function ChoixGroupes({
  id,
  groupes,
  valeurs,
  pris,
  heures,
  planifiees,
  onChange,
}: {
  id: string;
  groupes: GroupeVisiteSite[];
  valeurs: string[];
  pris: string[];
  heures: (nom: string) => number;
  planifiees: (nom: string) => number;
  onChange: (v: string[]) => void;
}) {
  if (groupes.length === 0) return <p className="text-sm text-slate-400">Aucun équipement sous contrat sur ce site.</p>;
  return (
    <div id={id} tabIndex={-1} className="grid gap-1.5 outline-none sm:grid-cols-2 xl:grid-cols-3">
      {groupes.map((g) => {
        const coche = valeurs.includes(g.nom);
        const ailleurs = !coche && pris.includes(g.nom);
        const prevues = heures(g.nom);
        const posees = planifiees(g.nom);
        const etat = posees > 0 && posees >= prevues - 0.01 ? "fait" : posees > 0 ? "partiel" : "";
        return (
          <label
            key={g.nom}
            className={`flex cursor-pointer items-start gap-2 rounded-lg border px-2.5 py-2 text-sm ${
              ailleurs
                ? "cursor-not-allowed border-slate-200 bg-slate-100 text-slate-400"
                : etat === "fait"
                  ? "border-green-300 bg-green-50"
                  : etat === "partiel"
                    ? "border-amber-300 bg-amber-50"
                    : "border-slate-200 bg-white"
            } ${coche ? "ring-2 ring-brand-green" : ""}`}
          >
            <input
              type="checkbox"
              checked={coche}
              disabled={ailleurs}
              onChange={(e) => onChange(e.target.checked ? [...valeurs, g.nom] : valeurs.filter((v) => v !== g.nom))}
              className="mt-0.5 h-4 w-4 accent-brand-green"
            />
            <span className="min-w-0 flex-1">
              <span className="block font-semibold text-slate-800">{g.nom}</span>
              <span className="block text-xs text-slate-500">
                {g.equipements} éq. · {formaterHeures(prevues)} prévues
                {posees > 0 && (
                  <span className={etat === "fait" ? "font-semibold text-green-700" : "font-semibold text-amber-700"}>
                    {" "}
                    / {formaterHeures(posees)} planifiées
                  </span>
                )}
                {etat === "partiel" && <span className="font-bold text-red-600"> · reste {formaterHeures(Math.round((prevues - posees) * 100) / 100)}</span>}
                {ailleurs && " · autre équipe"}
              </span>
            </span>
          </label>
        );
      })}
    </div>
  );
}

function ResumeGroupes({ gs, heures }: { gs: (GroupeVisiteSite | undefined)[]; heures: HeuresVisitePlanning }) {
  const liste = gs.filter((g): g is GroupeVisiteSite => Boolean(g));
  if (liste.length === 0) return null;
  const types = new Map<string, number>();
  for (const g of liste) for (const r of g.resume) types.set(r.libelle, (types.get(r.libelle) ?? 0) + r.nb);
  const reserves = liste.reduce((t, g) => t + g.reserves, 0);
  const equipements = liste.reduce((t, g) => t + g.equipements, 0);
  return (
    <div className="mt-3 space-y-1.5 text-sm">
      <p className="text-slate-700">
        <strong>{liste.length > 1 ? `${liste.length} groupes cochés` : "Groupe coché"}</strong> — cette visite : {formaterHeures(heures.tech)} tech +{" "}
        {formaterHeures(heures.assistant)} assistant = <strong>{formaterHeures(heures.total)}</strong>
      </p>
      <div className="flex flex-wrap gap-1.5">
        {[...types.entries()]
          .sort((a, b) => b[1] - a[1])
          .map(([libelle, nb]) => (
            <span key={libelle} className="rounded-full bg-white px-2 py-0.5 text-xs font-semibold text-slate-600 ring-1 ring-slate-200">
              {nb} × {libelle}
            </span>
          ))}
      </div>
      {reserves > 0 && (
        <p className="inline-block rounded-md bg-orange-100 px-1.5 py-0.5 text-[11px] font-bold text-orange-800">
          Technicien requis : {reserves} équipement{reserves > 1 ? "s" : ""} réservé{reserves > 1 ? "s" : ""}
          {reserves === equipements ? " (assistants non proposés)" : ""}
        </p>
      )}
    </div>
  );
}
