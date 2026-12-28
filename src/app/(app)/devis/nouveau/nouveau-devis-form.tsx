"use client";

import { ListeRecherche } from "@/components/liste-recherche";
import { AlerteImpayes } from "@/components/alerte-impayes";
import { ChoixClientSite } from "@/components/choix-client-site";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowDown, ArrowUp, BookmarkPlus, ListTree, Lock, Plus, Trash2, X } from "lucide-react";
import { BlocDevisFournisseurs, ChoixDevisFournisseurs, envoyerDevisFournisseurs } from "../devis-fournisseurs";
import type { FichierDevisFournisseur } from "@/lib/devis/devis-fournisseurs";
import { apercuDevis, chargerReferentielPU, creerDevis, enregistrerBrouillonDevis, listerEquipementsDuSite, reviserDevis } from "../actions";
import {
  ligneDevisVide,
  ligneSousTraitanceVide,
  estSousTraitance,
  COEF_SOUS_TRAITANCE_DEFAUT,
  coutRevientDefaut,
  calculerPrixRevient,
  calculerPaniers,
  prixUniteLigne,
  montantLigneDevis,
  totalHTLignes,
  montantRemise,
  remiseActive,
  remiseVide,
  libelleRemise,
  type LigneDevis,
  type CoutRevient,
  type RemiseDevis,
  type TypeRemise,
} from "@/lib/devis/pricing";
import type { PaveDevis } from "@/lib/devis/paves";
import { useChampManquant, type CibleChamp } from "@/components/champ-manquant";
import {
  aujourdhuiISO,
  CHAMP_UNITE,
  designationArticlePU,
  estLigneMainOeuvre,
  affichageDonneePU,
  formatNombrePU,
  TITRES_PU,
  uniteArticleDepuisDevis,
  uniteDevisDepuisArticle,
  type ArticlePU,
} from "@/lib/devis/referentiel-pu";
import { FormulaireArticlePU } from "../referentiel-pu/formulaire-article";
import { DELAI_APPRO_DEFAUT, delaiAppro } from "@/lib/devis/constants";

type Option = { valeur: string; label: string };
type SiteOption = { id: string; nom: string; site: string; horsContrat: boolean };
type Equipement = { id: string; libelle: string; localisation: string; groupe: string; fiche?: string };

const CHAMP = "w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-brand-green focus:ring-2 focus:ring-brand-green/20";
const CHAMP_SM = "w-full rounded-lg border border-slate-200 px-2 py-1.5 text-sm outline-none focus:border-brand-green focus:ring-2 focus:ring-brand-green/20";
const ETIQUETTE = "mb-1 block text-xs font-medium text-slate-600";
const MAX_LIGNES = 30;

function eur(v: number): string {
  const [entier, decimales] = Math.abs(v).toFixed(2).split(".");
  const groupes = entier.replace(/\B(?=(\d{3})+(?!\d))/g, " ");
  return `${v < 0 ? "-" : ""}${groupes},${decimales} €`;
}

const UNITES = ["U", "Ens", "Ft", "ml", "kg"];

type Prefill = {
  siteId: string;
  clientNom: string;
  type: "sous" | "hors";
  paves: PaveDevis[];
  signalementBi: string;
  equipementSignale: string;
} | null;

type Brouillon = {
  id: string;
  siteId: string;
  clientNom: string;
  type: "sous" | "hors";
  paves: PaveDevis[];
  coutRevient: CoutRevient;
  remise?: RemiseDevis;
  delaiApprovisionnement?: string;
  note?: string;
  devisFournisseurs?: FichierDevisFournisseur[];
} | null;

type Revision = { indiceSuivant: string; commande: boolean };

/// Pavé en cours de saisie. `cle` et `groupeFiltre` ne sont jamais enregistrés.
type PaveSaisie = Omit<PaveDevis, "equipementId"> & { cle: number; equipementId: string; groupeFiltre: string };

function lignesVides(): LigneDevis[] {
  return [ligneDevisVide(), ligneDevisVide(), ligneDevisVide(), ligneDevisVide(), ligneDevisVide()];
}

function versSaisie(pave: PaveDevis, cle: number): PaveSaisie {
  return {
    ...pave,
    cle,
    equipementId: pave.equipementId ?? "",
    groupeFiltre: "",
    lignes: pave.lignes.length > 0 ? pave.lignes.map((l) => ({ ...l, type: estSousTraitance(l) ? ("sous_traitant" as const) : ("normal" as const) })) : lignesVides(),
  };
}

function paveVide(cle: number): PaveSaisie {
  return versSaisie({ equipementId: null, equipementNom: "", localisation: "", libelle: "", nature: "", lignes: [] }, cle);
}

export function NouveauDevisForm({
  sites,
  natures,
  prefill,
  brouillon,
  revision,
  articles,
  tauxReferentiel,
  panier,
  sousTraitants,
}: {
  sites: SiteOption[];
  natures: Option[];
  prefill: Prefill;
  brouillon?: Brouillon;
  revision?: Revision;
  articles: ArticlePU[];
  tauxReferentiel: { taux: number; trouve: boolean };
  panier: { montant: number; seuilHeures: number };
  sousTraitants: { id: string; nom: string }[];
}) {
  const [articlesConnus, setArticlesConnus] = useState<ArticlePU[]>(articles);
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [enregistrementBrouillon, startEnregistrementBrouillon] = useTransition();
  const [apercuEnCours, startApercu] = useTransition();
  const [erreur, setErreur] = useState<string | null>(null);
  const [brouillonId, setBrouillonId] = useState(brouillon?.id ?? null);
  const [brouillonConfirme, setBrouillonConfirme] = useState(false);
  const [fournisseursChoisis, setFournisseursChoisis] = useState<File[]>([]);
  const [fournisseursEnregistres, setFournisseursEnregistres] = useState<FichierDevisFournisseur[]>(brouillon?.devisFournisseurs ?? []);

  const [type, setType] = useState<"" | "sous" | "hors">(brouillon?.type ?? prefill?.type ?? "");
  const [clientNom, setClientNom] = useState(brouillon?.clientNom ?? prefill?.clientNom ?? "");
  const sitesDuType = type ? sites.filter((s) => s.horsContrat === (type === "hors")) : [];

  const [siteId, setSiteId] = useState(brouillon?.siteId ?? prefill?.siteId ?? "");
  const [equipements, setEquipements] = useState<Equipement[]>([]);

  const pavesInitiaux = brouillon?.paves ?? prefill?.paves ?? [];
  const [paves, setPaves] = useState<PaveSaisie[]>(
    pavesInitiaux.length > 0 ? pavesInitiaux.map(versSaisie) : [paveVide(0)],
  );
  const prochaineCle = useRef(pavesInitiaux.length + 1);

  useEffect(() => {
    const siteADeterminer = brouillon?.siteId ?? prefill?.siteId;
    if (!siteADeterminer) return;
    startTransition(async () => {
      setEquipements(await listerEquipementsDuSite(siteADeterminer));
    });
    // Pré-remplissage ponctuel au chargement (brouillon repris, ou
    // "Devis à établir"), pas une synchro continue — pas de dépendances
    // à surveiller.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const [coutRevient, setCoutRevient] = useState<CoutRevient>(
    brouillon?.coutRevient?.r2TauxHoraire
      ? brouillon.coutRevient
      : { ...coutRevientDefaut(), ...(brouillon?.coutRevient ?? {}), r2TauxHoraire: String(tauxReferentiel.taux) },
  );
  const tauxFige = Boolean(brouillon?.coutRevient?.r2TauxHoraire);
  // Repliée pour laisser la place aux articles ; rouverte si « Calcul » manque.
  const [feuilleDeVenteOuverte, setFeuilleDeVenteOuverte] = useState(false);
  const [remise, setRemise] = useState<RemiseDevis>(brouillon?.remise ?? remiseVide());
  const [delai, setDelai] = useState(delaiAppro(brouillon?.delaiApprovisionnement));
  const [confirmationDelai, setConfirmationDelai] = useState(false);
  const [note, setNote] = useState(brouillon?.note ?? "");

  function changerType(valeur: "" | "sous" | "hors") {
    setType(valeur);
    setClientNom("");
    changerSite("");
  }

  function changerSite(id: string) {
    setSiteId(id);
    setEquipements([]);
    setPaves((prev) => prev.map((p) => ({ ...p, equipementId: "", equipementNom: "", groupeFiltre: "", localisation: "" })));
    if (!id) return;
    startTransition(async () => {
      setEquipements(await listerEquipementsDuSite(id));
    });
  }

  function majPave(i: number, champs: Partial<PaveSaisie>) {
    setPaves((prev) => prev.map((p, idx) => (idx === i ? { ...p, ...champs } : p)));
  }

  function ajouterPave() {
    const cle = prochaineCle.current;
    prochaineCle.current += 1;
    setPaves((prev) => [...prev, { ...paveVide(cle), libelle: prev[0]?.libelle ?? "", nature: prev[0]?.nature ?? "" }]);
  }

  const [majPU, startMajPU] = useTransition();
  const [messageMajPU, setMessageMajPU] = useState<{ titre: string; details: string[] } | null>(null);

  function mettreAJourPU() {
    setErreur(null);
    setMessageMajPU(null);
    startMajPU(async () => {
      const { articles: frais, taux } = await chargerReferentielPU();
      setArticlesConnus(frais);
      const details: string[] = [];
      let modifiees = 0;
      let introuvables = 0;
      const nombre = (v: string) => Number(String(v).replace(",", ".")) || 0;
      const suivants = paves.map((p) => ({
        ...p,
        lignes: p.lignes.map((l) => {
          if (!l.articleId) return l;
          const a = frais.find((x) => x.id === l.articleId);
          if (!a) {
            introuvables += 1;
            details.push(`Article supprimé du Référentiel, ligne inchangée : ${l.designation}`);
            return l;
          }
          const nouvelle = {
            ...l,
            designation: designationArticlePU(a),
            unite: uniteDevisDepuisArticle(a),
            matiere: estLigneMainOeuvre(a) ? "0" : String(a.tarif_net_ht ?? 0),
            moHeures: String(a.mo_heures ?? 0),
          };
          const changements: string[] = [];
          if (nombre(nouvelle.matiere) !== nombre(l.matiere)) changements.push(`fourniture ${eur(nombre(l.matiere))} → ${eur(nombre(nouvelle.matiere))}`);
          if (nombre(nouvelle.moHeures) !== nombre(l.moHeures)) changements.push(`MO ${formatNombrePU(nombre(l.moHeures))} h → ${formatNombrePU(nombre(nouvelle.moHeures))} h`);
          if (nouvelle.unite !== l.unite) changements.push(`unité ${l.unite} → ${nouvelle.unite}`);
          if (nouvelle.designation !== l.designation) changements.push("désignation");
          if (changements.length === 0) return l;
          modifiees += 1;
          details.push(`${nouvelle.designation} : ${changements.join(", ")}`);
          return nouvelle;
        }),
      }));
      setPaves(suivants);
      if (taux.trouve && nombre(coutRevient.r2TauxHoraire) !== taux.taux) {
        details.unshift(`Taux horaire ${formatNombrePU(nombre(coutRevient.r2TauxHoraire))} → ${formatNombrePU(taux.taux)} €/h`);
        setCoutRevient((prev) => ({ ...prev, r2TauxHoraire: String(taux.taux) }));
        modifiees += 1;
      }
      setMessageMajPU({
        titre:
          modifiees === 0 && introuvables === 0
            ? "Les P.U. sont déjà à jour."
            : `${modifiees} mise${modifiees > 1 ? "s" : ""} à jour${introuvables ? `, ${introuvables} article${introuvables > 1 ? "s" : ""} introuvable${introuvables > 1 ? "s" : ""}` : ""} — vérifie puis enregistre.`,
        details,
      });
    });
  }

  function majCout(champ: keyof CoutRevient, valeur: string) {
    setCoutRevient((prev) => ({ ...prev, [champ]: valeur }));
  }

  // Une seule Feuille de vente pour tout le devis : le coefficient se calcule
  // sur les lignes de tous les pavés.
  const lignesValides = useMemo(() => paves.flatMap((p) => p.lignes).filter((l) => l.designation.trim()), [paves]);
  const prixRevient = useMemo(() => calculerPrixRevient(lignesValides, coutRevient), [lignesValides, coutRevient]);
  const totalHT = useMemo(
    () => totalHTLignes(lignesValides, prixRevient.coefficientVente, prixRevient.tauxHoraire),
    [lignesValides, prixRevient],
  );
  const remiseEuros = montantRemise(totalHT, remise);
  const totalNet = totalHT - remiseEuros;
  const tva = Math.round(totalNet * 0.085 * 100) / 100;
  const ttc = totalNet + tva;

  // Déplacement/Encadrement/Garantie S.A.V. (R3) et Encadrement (R4) se
  // calculent tous à partir de la même base (montant des heures +
  // montant fourniture) — un seul bouton les remplit, toujours
  // modifiables ensuite à la main.
  function calculerChampsR3R4() {
    const base = prixRevient.r2Total + prixRevient.materiel;
    const arrondi = (pct: number) => String(Math.round(base * pct * 100) / 100);
    setCoutRevient((prev) => ({
      ...prev,
      r3Deplacement: arrondi(0.018),
      r3Encadrement: arrondi(0.025),
      r3GarantieSav: arrondi(0.025),
      r4Encadrement: arrondi(0.025),
      ...(panier.montant > 0 ? { r3Paniers: String(calculerPaniers(prixRevient.heuresMO, prev.r3NbTechniciens, panier).montant) } : {}),
    }));
  }

  const { signaler, fenetre } = useChampManquant();

  function manqueSite(): [string, CibleChamp] | null {
    if (!type) return ["Choisis le type de client", "devis-type"];
    if (!clientNom) return ["Choisis le client", "devis-client"];
    if (!siteId) return ["Choisis le site", "devis-site"];
    return null;
  }

  function manquePourCreer(): [string, CibleChamp] | null {
    const site = manqueSite();
    if (site) return site;
    for (const [i, p] of paves.entries()) {
      const ou = paves.length > 1 ? ` (équipement ${i + 1})` : "";
      if (!p.libelle.trim()) return [`Renseigne le libellé du devis${ou}`, `pave-${p.cle}-libelle`];
      if (!p.nature) return [`Choisis la nature${ou}`, `pave-${p.cle}-nature`];
      if (!p.lignes.some((l) => l.designation.trim())) return [`Ajoute au moins une ligne d'article${ou}`, `pave-${p.cle}-ligne-0`];
      for (const [li, l] of p.lignes.entries()) {
        if (!estSousTraitance(l) || !l.designation.trim()) continue;
        if (!(Number((l.matiere || "").replace(",", ".")) > 0)) return [`Saisis le prix HT du sous-traitant (« ${l.designation.trim()} »)${ou}`, `pave-${p.cle}-st-prix-${li}`];
        if (!l.sousTraitantId) return [`Choisis le sous-traitant (« ${l.designation.trim()} »)${ou}`, `pave-${p.cle}-st-${li}`];
      }
    }
    if (remise.type && !remiseActive(remise)) return ["Saisis la valeur de la remise, ou décoche la remise", "devis-remise-valeur"];
    if ([coutRevient.r3Deplacement, coutRevient.r3Encadrement, coutRevient.r3GarantieSav, coutRevient.r4Encadrement].every((v) => !String(v ?? "").trim())) {
      setFeuilleDeVenteOuverte(true);
      return ["Clique sur « Calcul » dans la Feuille de vente (R3 — Chantier)", "devis-calcul"];
    }
    return null;
  }

  const lignesNumerotees = paves
    .flatMap((p) => p.lignes.map((l, i) => ({ l, cle: `${p.cle}-${i}` })))
    .filter(({ l }) => l.designation.trim() && l.quantite.trim())
    .map(({ l, cle }, i) => ({ cle, rang: i + 1, designation: l.designation.trim(), noteRef: Boolean(l.noteRef) }));
  const ligneNote = lignesNumerotees.find((l) => l.noteRef)?.cle ?? "";

  function choisirLigneNote(cle: string) {
    setPaves((prev) =>
      prev.map((p) => ({
        ...p,
        lignes: p.lignes.map((l, i) => ({ ...l, noteRef: `${p.cle}-${i}` === cle || undefined })),
      })),
    );
  }

  function pavesAEnregistrer(): PaveDevis[] {
    return paves.map((p) => ({
      equipementId: p.equipementId || null,
      equipementNom: p.equipementNom,
      localisation: p.localisation,
      libelle: p.libelle,
      nature: p.nature,
      chapitre: p.equipementId ? "" : (p.chapitre ?? "").trim(),
      lignes: p.lignes,
    }));
  }

  function finaliser() {
    setErreur(null);
    if (revision?.commande) {
      signaler("Ce devis est commandé ou annulé : il ne peut plus être révisé");
      return;
    }
    const manque = manquePourCreer();
    if (manque) {
      signaler(manque[0], manque[1]);
      return;
    }
    if (!delai.trim()) {
      signaler("Renseigne le délai d'approvisionnement", "devis-delai");
      return;
    }
    setConfirmationDelai(true);
  }

  function refuserDelai() {
    setConfirmationDelai(false);
    const champ = document.getElementById("devis-delai") as HTMLInputElement | null;
    champ?.focus();
    champ?.select();
  }

  function envoyerFinal() {
    setConfirmationDelai(false);
    startTransition(async () => {
      if (revision && brouillonId) {
        const res = await reviserDevis(brouillonId, {
          paves: pavesAEnregistrer(),
          coutRevient,
          remise,
          delaiApprovisionnement: delai,
          note,
        });
        if (!res.ok) {
          setErreur(res.erreur);
          return;
        }
        router.push(`/devis/${brouillonId}/statut`);
        router.refresh();
        return;
      }
      const res = await creerDevis({
        siteId,
        paves: pavesAEnregistrer(),
        coutRevient,
        remise,
        delaiApprovisionnement: delai,
        note,
        brouillonId: brouillonId ?? undefined,
        signalementBi: prefill?.signalementBi,
      });
      if (!res.ok) {
        setErreur(res.erreur);
        return;
      }
      if (fournisseursChoisis.length > 0 && res.id) {
        const envoi = await envoyerDevisFournisseurs(res.id, fournisseursChoisis);
        if (!envoi.ok) {
          window.alert(`Devis ${res.numero} enregistré, mais pas le devis fournisseur : ${envoi.erreur}\nAjoute-le depuis la page du devis.`);
          router.push(`/devis/${res.id}/statut`);
          router.refresh();
          return;
        }
      }
      router.push("/devis");
      router.refresh();
    });
  }

  function enregistrerBrouillon() {
    setErreur(null);
    setBrouillonConfirme(false);
    const manque = manqueSite();
    if (manque) {
      signaler(manque[0], manque[1], { detail: "Le site suffit pour enregistrer un devis en cours." });
      return;
    }
    startEnregistrementBrouillon(async () => {
      const res = await enregistrerBrouillonDevis({
        id: brouillonId ?? undefined,
        siteId,
        paves: pavesAEnregistrer(),
        coutRevient,
        remise,
        delaiApprovisionnement: delai,
        note,
        signalementBi: prefill?.signalementBi,
      });
      if (!res.ok) {
        setErreur(res.erreur);
        return;
      }
      if (fournisseursChoisis.length > 0 && res.id) {
        const envoi = await envoyerDevisFournisseurs(res.id, fournisseursChoisis);
        if (!envoi.ok) setErreur(`Devis fournisseur non enregistré : ${envoi.erreur}`);
        else {
          setFournisseursEnregistres(envoi.fichiers ?? []);
          setFournisseursChoisis([]);
        }
      }
      setBrouillonId(res.id ?? null);
      setBrouillonConfirme(true);
    });
  }

  function ouvrirApercu() {
    setErreur(null);
    const manque = manqueSite();
    if (manque) {
      signaler(manque[0], manque[1], { detail: "Le site suffit pour afficher l'aperçu." });
      return;
    }
    const onglet = window.open("", "_blank");
    startApercu(async () => {
      const res = await apercuDevis({
        siteId,
        paves: pavesAEnregistrer(),
        coutRevient,
        remise,
        delaiApprovisionnement: delai,
        note,
        brouillonId: brouillonId ?? undefined,
        revision: Boolean(revision),
      });
      if (!res.ok || !res.pdf) {
        onglet?.close();
        setErreur(res.ok ? "Aperçu indisponible." : res.erreur);
        return;
      }
      const octets = Uint8Array.from(atob(res.pdf), (c) => c.charCodeAt(0));
      const url = URL.createObjectURL(new Blob([octets], { type: "application/pdf" }));
      if (onglet) onglet.location.href = url;
      else window.open(url, "_blank");
    });
  }

  return (
    <div>
      {prefill?.signalementBi && (
        <p className="mb-4 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-sm text-amber-800">
          Pré-rempli depuis &quot;Devis à établir&quot;
          {prefill.equipementSignale && ` — signalé sur : ${prefill.equipementSignale}`}
        </p>
      )}
      {revision ? (
        <p className="mb-4 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-sm text-amber-800">
          {revision.commande
            ? "Ce devis est commandé ou annulé : il ne peut plus être révisé."
            : `Révision du devis — à l'enregistrement il prend l'indice ${revision.indiceSuivant}, la version actuelle reste consultable sur sa fiche.`}
        </p>
      ) : (
        brouillon && (
          <p className="mb-4 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-sm text-amber-800">
            Devis en cours repris — pas encore de numéro officiel tant qu&apos;il n&apos;est pas finalisé.
          </p>
        )
      )}

      <div className="mb-4 rounded-2xl bg-white p-5 shadow-sm">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div>
            <label className={ETIQUETTE}>Type de client *</label>
            <select id="devis-type" value={type} onChange={(e) => changerType(e.target.value as "" | "sous" | "hors")} className={CHAMP}>
              <option value="">— Choisir —</option>
              <option value="sous">Client sous contrat</option>
              <option value="hors">Client hors contrat</option>
            </select>
          </div>

          <div className="sm:col-span-2">
            <ChoixClientSite
              sites={sitesDuType}
              clientNom={clientNom}
              siteId={siteId}
              idClient="devis-client"
              idSite="devis-site"
              disabled={!type}
              onChange={(choix) => {
                if (choix.clientNom !== clientNom) setClientNom(choix.clientNom);
                if (choix.siteId !== siteId) changerSite(choix.siteId);
              }}
            />
            <AlerteImpayes siteId={siteId} className="mt-2" />
          </div>
        </div>
      </div>

      {paves.map((pave, i) => (
        <BlocPave
          key={pave.cle}
          pave={pave}
          numero={i + 1}
          nombrePaves={paves.length}
          siteId={siteId}
          equipements={equipements}
          equipementsPris={paves.filter((_, idx) => idx !== i).map((p) => p.equipementId)}
          natures={natures}
          coefficient={prixRevient.coefficientVente}
          tauxHoraire={prixRevient.tauxHoraire}
          articles={articlesConnus}
          sousTraitants={sousTraitants}
          onArticleCree={(a) => setArticlesConnus((prev) => [...prev, a])}
          onChange={(champs) => majPave(i, champs)}
          onRetirer={() => setPaves((prev) => prev.filter((_, idx) => idx !== i))}
        />
      ))}

      <BlocRemise remise={remise} montant={remiseEuros} onChange={setRemise} />

      <button
        type="button"
        onClick={ajouterPave}
        className="mb-4 inline-flex items-center gap-1.5 rounded-xl border border-brand-green/40 bg-white px-4 py-2 text-sm font-semibold text-brand-green-dark shadow-sm transition hover:bg-green-50"
      >
        <Plus className="h-4 w-4" strokeWidth={2.5} />
        Ajouter un équipement
      </button>

      <div className="mb-4 rounded-2xl bg-white p-5 shadow-sm">
        <button type="button" onClick={() => setFeuilleDeVenteOuverte((v) => !v)} className="flex w-full items-center justify-between text-left">
          <h2 className="text-lg font-bold text-blue-700">Feuille de vente — coût de revient, marge, prix de vente</h2>
          <span className="text-sm font-bold text-red-600">{feuilleDeVenteOuverte ? "Replier" : "Déplier"}</span>
        </button>

        {feuilleDeVenteOuverte && (
          <div className="mt-4 space-y-5">
            <BlocCout titre="R1 — Fourniture & Sous-traitance">
              <ChampLecture label="Matière (somme des lignes)" valeur={eur(prixRevient.materiel)} />
              {coutRevient.r1SousTraitance.trim() && (
                <ChampCout label="Sous-traitance globale (€, ancien devis)" valeur={coutRevient.r1SousTraitance} onChange={(v) => majCout("r1SousTraitance", v)} />
              )}
              <ChampCout label="Divers (€)" valeur={coutRevient.r1Divers} onChange={(v) => majCout("r1Divers", v)} />
            </BlocCout>

            {!tauxFige && !tauxReferentiel.trouve && (
              <p className="rounded-xl border border-orange-200 bg-orange-50 px-4 py-2.5 text-sm text-orange-800">
                Ligne Main d&apos;œuvre / « Mise en œuvre » absente du Référentiel PU (ou sans tarif) : taux de secours{" "}
                {formatNombrePU(tauxReferentiel.taux)} €/h.
              </p>
            )}
            <BlocCout titre="R2 — Montage">
              <ChampLecture label="Heures (somme des lignes)" valeur={`${formatNombrePU(prixRevient.heuresMO, 1)} h`} />
              <ChampLecture
                label={tauxFige ? "Taux horaire (figé à la création)" : "Taux horaire (Référentiel PU)"}
                valeur={`${formatNombrePU(prixRevient.tauxHoraire)} €/h`}
              />
              <ChampLecture label="Synthèse (taux × heures)" valeur={eur(prixRevient.r2Total)} />
            </BlocCout>

            <BlocCout
              titre="R3 — Chantier"
              action={
                <button
                  id="devis-calcul"
                  type="button"
                  onClick={calculerChampsR3R4}
                  className="rounded-lg bg-red-600 px-2.5 py-1 text-[11px] font-semibold text-white transition hover:bg-red-700"
                >
                  Calcul
                </button>
              }
            >
              <ChampCout label="Nacelle (€)" valeur={coutRevient.r3Nacelle} onChange={(v) => majCout("r3Nacelle", v)} />
              <ChampCout label="Déplacement (€)" valeur={coutRevient.r3Deplacement} onChange={(v) => majCout("r3Deplacement", v)} />
              <ChampCout label="Outillage (€)" valeur={coutRevient.r3Outillage} onChange={(v) => majCout("r3Outillage", v)} />
              <ChampCout label="Manutention / Grutage (€)" valeur={coutRevient.r3Manutention} onChange={(v) => majCout("r3Manutention", v)} />
              <ChampCout label="Encadrement (€)" valeur={coutRevient.r3Encadrement} onChange={(v) => majCout("r3Encadrement", v)} />
              <ChampCout label="Essais (€)" valeur={coutRevient.r3Essais} onChange={(v) => majCout("r3Essais", v)} />
              <ChampCout label="Garantie S.A.V. (€)" valeur={coutRevient.r3GarantieSav} onChange={(v) => majCout("r3GarantieSav", v)} />
              <ChampCout label="Nb de techniciens (paniers)" valeur={coutRevient.r3NbTechniciens ?? "1"} onChange={(v) => majCout("r3NbTechniciens", v)} />
              <div>
                <ChampCout label="Paniers (€)" valeur={coutRevient.r3Paniers} onChange={(v) => majCout("r3Paniers", v)} />
                {panier.montant > 0 && (() => {
                  const c = calculerPaniers(prixRevient.heuresMO, coutRevient.r3NbTechniciens, panier);
                  return (
                    <p className="mt-1 text-[11px] text-slate-500">
                      Calcul : {c.jours} j × {c.techniciens} tech. = {c.paniers} panier{c.paniers > 1 ? "s" : ""} × {eur(panier.montant)} = {eur(c.montant)}
                    </p>
                  );
                })()}
              </div>
            </BlocCout>

            <BlocCout titre="R4 — Études">
              <ChampCout label="Synthèse d'études (€)" valeur={coutRevient.r4SyntheseEtudes} onChange={(v) => majCout("r4SyntheseEtudes", v)} />
              <ChampCout label="Tirage de plans (€)" valeur={coutRevient.r4TirageDePlans} onChange={(v) => majCout("r4TirageDePlans", v)} />
              <ChampCout label="Dessin sous-traité (€)" valeur={coutRevient.r4DessinSousTraite} onChange={(v) => majCout("r4DessinSousTraite", v)} />
              <ChampCout label="Encadrement (€)" valeur={coutRevient.r4Encadrement} onChange={(v) => majCout("r4Encadrement", v)} />
              <ChampCout label="Bilan thermique (€)" valeur={coutRevient.r4BilanThermique} onChange={(v) => majCout("r4BilanThermique", v)} />
            </BlocCout>

            {prixRevient.sousTraitanceAchat > 0 && (
              <BlocCout titre="Sous-traitance (lignes sous-traitance, hors coefficient général)">
                <ChampLecture label="Achat (prix des sous-traitants)" valeur={eur(prixRevient.sousTraitanceAchat)} />
                <ChampLecture label="Vente (avec coefficients des lignes)" valeur={eur(prixRevient.sousTraitanceVente)} />
                <ChampLecture
                  label="Marge sur sous-traitance"
                  valeur={`${eur(prixRevient.sousTraitanceMarge)}${prixRevient.sousTraitanceVente > 0 ? ` (${formatNombrePU((prixRevient.sousTraitanceMarge / prixRevient.sousTraitanceVente) * 100, 1)} %)` : ""}`}
                />
              </BlocCout>
            )}

            <BlocCout titre="R5 — Frais divers (% du prix de vente)">
              <ChampCout label="Cautionnement (%)" valeur={coutRevient.r5CautionnementPct} onChange={(v) => majCout("r5CautionnementPct", v)} />
              <ChampCout label="Contrat entretien (%)" valeur={coutRevient.r5ContratEntretienPct} onChange={(v) => majCout("r5ContratEntretienPct", v)} />
              <ChampCout label="Fournitures administratives (%)" valeur={coutRevient.r5FournituresAdminPct} onChange={(v) => majCout("r5FournituresAdminPct", v)} />
              <ChampCout label="Compte prorata (%)" valeur={coutRevient.r5CompteProrataPct} onChange={(v) => majCout("r5CompteProrataPct", v)} />
              <ChampCout label="EPI (%)" valeur={coutRevient.r5EpiPct} onChange={(v) => majCout("r5EpiPct", v)} />
              <ChampCout label="Essais Coprec (%)" valeur={coutRevient.r5EssaisCoprecPct} onChange={(v) => majCout("r5EssaisCoprecPct", v)} />
              <ChampCout label="Formations salariales (%)" valeur={coutRevient.r5FormationsPct} onChange={(v) => majCout("r5FormationsPct", v)} />
              <ChampCout label="Assurances (%)" valeur={coutRevient.r5AssurancesPct} onChange={(v) => majCout("r5AssurancesPct", v)} />
              <ChampCout label="Frais commerciaux (%)" valeur={coutRevient.r5FraisCommerciauxPct} onChange={(v) => majCout("r5FraisCommerciauxPct", v)} />
              <ChampCout label="Décennale (%)" valeur={coutRevient.r5DecennalePct} onChange={(v) => majCout("r5DecennalePct", v)} />
            </BlocCout>

            <BlocCout titre="Marge">
              <ChampCout label="Marge brute cible (%)" valeur={coutRevient.margeCiblePct} onChange={(v) => majCout("margeCiblePct", v)} />
            </BlocCout>

            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
              <p className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-500">Récapitulation prix de revient</p>
              <div className="grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2">
                <LigneRecap label="R1 Fourniture & S/Trait." valeur={eur(prixRevient.r1Total)} />
                <LigneRecap label="R2 Montage" valeur={eur(prixRevient.r2Total)} />
                <LigneRecap label="R3 Frais de chantier" valeur={eur(prixRevient.r3Total)} />
                <LigneRecap label="R4 Frais d'étude" valeur={eur(prixRevient.r4Total)} />
                <LigneRecap label="Coût avant frais divers" valeur={eur(prixRevient.coutAvantFraisDivers)} fort />
                <LigneRecap label="R5 Frais divers" valeur={eur(prixRevient.r5Total)} />
                <LigneRecap label="Marge brute" valeur={eur(prixRevient.margeBrute)} />
                <LigneRecap label="Coefficient de vente" valeur={prixRevient.coefficientVente.toFixed(5)} />
              </div>
              {prixRevient.sousTraitanceAchat > 0 ? (
                <div className="mt-3 space-y-1 border-t border-slate-200 pt-2">
                  <div className="flex items-baseline justify-between text-sm">
                    <span className="text-slate-600">Prix de vente travaux OGEC (Feuille de vente)</span>
                    <span className="font-semibold text-slate-900">{eur(prixRevient.prixDeVente)}</span>
                  </div>
                  <div className="flex items-baseline justify-between text-sm">
                    <span className="text-slate-600">Vente sous-traitance</span>
                    <span className="font-semibold text-slate-900">{eur(prixRevient.sousTraitanceVente)}</span>
                  </div>
                  <div className="flex items-baseline justify-between">
                    <span className="text-sm font-bold text-slate-900">Prix de vente total</span>
                    <span className="text-lg font-bold text-slate-900">{eur(prixRevient.prixDeVente + prixRevient.sousTraitanceVente)}</span>
                  </div>
                </div>
              ) : (
                <div className="mt-3 flex items-baseline justify-between border-t border-slate-200 pt-2">
                  <span className="text-sm font-bold text-slate-900">Prix de vente (Feuille de vente)</span>
                  <span className="text-lg font-bold text-slate-900">{eur(prixRevient.prixDeVente)}</span>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      <div className="mb-4 rounded-2xl bg-white p-5 shadow-sm">
        <h2 className="mb-3 text-sm font-bold text-slate-900">Totaux</h2>
        <div className="ml-auto w-full max-w-xs space-y-1 text-sm">
          <div className="flex justify-between">
            <span className="text-slate-500">Total HT (lignes)</span>
            <span className="font-medium text-slate-900">{eur(totalHT)}</span>
          </div>
          {remiseActive(remise) && (
            <>
              <div className="flex justify-between">
                <span className="text-slate-500">{libelleRemise(remise)}</span>
                <span className="font-medium text-slate-900">{eur(-remiseEuros)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Total HT net</span>
                <span className="font-medium text-slate-900">{eur(totalNet)}</span>
              </div>
            </>
          )}
          <div className="flex justify-between">
            <span className="text-slate-500">TVA (8,5%)</span>
            <span className="font-medium text-slate-900">{eur(tva)}</span>
          </div>
          <div className="flex justify-between border-t border-slate-100 pt-1">
            <span className="font-bold text-slate-900">Total TTC</span>
            <span className="font-bold text-slate-900">{eur(ttc)}</span>
          </div>
          <div className="mt-2 flex justify-between border-t border-slate-100 pt-2 text-xs text-slate-400">
            <span>Prix de vente calculé (Feuille de vente)</span>
            <span>{eur(prixRevient.prixDeVente)}</span>
          </div>
        </div>
      </div>

      <div className="mb-4 rounded-2xl bg-white p-5 shadow-sm">
        <label htmlFor="devis-note" className={ETIQUETTE}>
          Note (imprimée en bleu sous les lignes du devis)
        </label>
        <textarea
          id="devis-note"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          rows={2}
          placeholder="Ex. : Devis estimatif : sous réserve de démontage (rupture de composant ou autre détérioration importante du circuit frigorifique)"
          className={`${CHAMP} text-blue-700`}
        />
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <label htmlFor="devis-note-ligne" className="text-xs font-medium text-slate-600">
            Ligne concernée (signalée par *)
          </label>
          <select
            id="devis-note-ligne"
            value={ligneNote}
            onChange={(e) => choisirLigneNote(e.target.value)}
            className="min-w-0 max-w-full flex-1 rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-brand-green focus:ring-2 focus:ring-brand-green/20"
          >
            <option value="">Aucune (note pour tout le devis)</option>
            {lignesNumerotees.map((l) => (
              <option key={l.cle} value={l.cle}>
                {l.rang} — {l.designation}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="mb-4 rounded-2xl bg-white p-5 shadow-sm">
        <label htmlFor="devis-delai" className={ETIQUETTE}>
          Délai d&apos;approvisionnement (imprimé sur le devis)
        </label>
        <div className="flex gap-2">
          <input id="devis-delai" value={delai} onChange={(e) => setDelai(e.target.value)} className={CHAMP} />
          {delai !== DELAI_APPRO_DEFAUT && (
            <button
              type="button"
              onClick={() => setDelai(DELAI_APPRO_DEFAUT)}
              className="shrink-0 rounded-lg border border-slate-200 px-3 text-xs font-semibold text-slate-600 hover:bg-slate-50"
            >
              Texte par défaut
            </button>
          )}
        </div>
      </div>

      {brouillonId ? (
        <BlocDevisFournisseurs key={brouillonId} carte={false} devisId={brouillonId} fichiersInitiaux={fournisseursEnregistres} />
      ) : (
        <ChoixDevisFournisseurs choisis={fournisseursChoisis} onChange={setFournisseursChoisis} />
      )}

      {erreur && <p className="mb-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{erreur}</p>}
      {messageMajPU && (
        <div className="mb-4 rounded-lg bg-blue-50 px-3 py-2 text-sm text-blue-900">
          <p className="font-semibold">{messageMajPU.titre}</p>
          {messageMajPU.details.length > 0 && (
            <ul className="mt-1 list-disc space-y-0.5 pl-5 text-xs">
              {messageMajPU.details.map((d, i) => (
                <li key={i}>{d}</li>
              ))}
            </ul>
          )}
        </div>
      )}
      {brouillonConfirme && (
        <p className="mb-4 rounded-lg bg-green-50 px-3 py-2 text-sm text-brand-green-dark">
          Brouillon enregistré — retrouvable dans &quot;Devis en cours&quot;.
        </p>
      )}

      <div className="flex flex-wrap items-center justify-end gap-2 pb-8">
        <div className="mr-auto flex flex-wrap items-center gap-x-8 gap-y-1 rounded-xl bg-white px-5 py-2.5 text-sm shadow-sm">
          <span className="text-slate-500">
            Nombre d&apos;heures : <span className="font-semibold text-slate-900">{formatNombrePU(prixRevient.heuresMO, 1)} h</span>
          </span>
          <span className="text-slate-500">
            Déboursé matériel : <span className="font-semibold text-slate-900">{eur(prixRevient.materiel)}</span>
          </span>
        </div>
        <Link
          href={revision && brouillonId ? `/devis/${brouillonId}/statut` : "/devis"}
          className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-600 transition hover:bg-slate-50"
        >
          Annuler
        </Link>
        {!revision && (
          <button
            type="button"
            onClick={mettreAJourPU}
            disabled={majPU}
            title="Reprend les prix et heures actuels du Référentiel PU sur les lignes issues du Référentiel"
            className="rounded-xl border border-blue-300 bg-white px-5 py-2 text-sm font-semibold text-blue-700 shadow-sm transition hover:bg-blue-50 disabled:opacity-60"
          >
            {majPU ? "Mise à jour..." : "Mise à jour P.U."}
          </button>
        )}
        {!revision && (
          <button
            onClick={enregistrerBrouillon}
            disabled={enregistrementBrouillon}
            title="Enregistre même si des informations manquent, pour reprendre plus tard"
            className="rounded-xl border border-amber-300 bg-white px-5 py-2 text-sm font-semibold text-amber-700 shadow-sm transition hover:bg-amber-50 disabled:opacity-60"
          >
            {enregistrementBrouillon ? "Enregistrement..." : "Enregistrer"}
          </button>
        )}
        <button
          onClick={ouvrirApercu}
          disabled={apercuEnCours}
          title="Affiche le PDF tel que le client le recevra, sans rien enregistrer"
          className="rounded-xl border border-slate-300 bg-white px-5 py-2 text-sm font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50 disabled:opacity-60"
        >
          {apercuEnCours ? "Préparation..." : "Aperçu"}
        </button>
        <button
          onClick={finaliser}
          disabled={pending}
          className="rounded-xl bg-brand-green px-5 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-brand-green-dark disabled:opacity-60"
        >
          {pending ? "Enregistrement..." : revision ? `Enregistrer la révision ${revision.indiceSuivant}` : "Créer le devis"}
        </button>
      </div>
      {fenetre}
      {confirmationDelai && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-5 shadow-xl">
            <h2 className="mb-3 text-lg font-bold text-slate-900">Délai d&apos;approvisionnement</h2>
            <p className="mb-1 text-sm text-slate-500">Le devis portera :</p>
            <p className="mb-4 rounded-lg bg-slate-50 px-3 py-2 text-sm font-semibold text-slate-900">« {delai.trim()} »</p>
            <p className="mb-5 text-sm text-slate-700">Ce délai est-il correct ?</p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={refuserDelai}
                className="rounded-xl border border-slate-200 px-5 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
              >
                Non, je le modifie
              </button>
              <button
                type="button"
                onClick={envoyerFinal}
                autoFocus
                className="rounded-xl bg-brand-green px-5 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-brand-green-dark"
              >
                Oui
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function BlocPave({
  pave,
  numero,
  nombrePaves,
  siteId,
  equipements,
  equipementsPris,
  natures,
  coefficient,
  tauxHoraire,
  articles,
  sousTraitants,
  onArticleCree,
  onChange,
  onRetirer,
}: {
  pave: PaveSaisie;
  numero: number;
  nombrePaves: number;
  siteId: string;
  equipements: Equipement[];
  equipementsPris: string[];
  natures: Option[];
  coefficient: number;
  tauxHoraire: number;
  articles: ArticlePU[];
  sousTraitants: { id: string; nom: string }[];
  onArticleCree: (article: ArticlePU) => void;
  onChange: (champs: Partial<PaveSaisie>) => void;
  onRetirer: () => void;
}) {
  const [ajoutReferentiel, setAjoutReferentiel] = useState<number | null>(null);
  const [cascadeOuverte, setCascadeOuverte] = useState<number | null>(null);
  const [libres, setLibres] = useState<Set<number>>(new Set());
  const { groupeFiltre, localisation, equipementId, lignes } = pave;
  const groupesExistants = [...new Set(equipements.map((e) => e.groupe).filter(Boolean))].sort((a, b) => a.localeCompare(b, "fr"));
  const equipementsDuGroupe = groupeFiltre ? equipements.filter((e) => e.groupe === groupeFiltre) : equipements;
  const localisationsSuggerees = [...new Set(equipementsDuGroupe.map((e) => e.localisation).filter(Boolean))].sort((a, b) =>
    a.localeCompare(b, "fr"),
  );
  // L'équipement choisi reste dans la liste, quels que soient les filtres.
  const equipementsFiltres = equipements.filter(
    (e) =>
      e.id === equipementId ||
      (!equipementsPris.includes(e.id) &&
        equipementsDuGroupe.includes(e) &&
        (!localisation.trim() || e.localisation.toLowerCase().includes(localisation.trim().toLowerCase()))),
  );
  const idListe = `localisations-pave-${pave.cle}`;
  const titreEquipement = equipements.find((e) => e.id === equipementId)?.libelle ?? pave.equipementNom;
  const sousTotal = lignes.reduce((s, l) => (l.designation.trim() ? s + (montantLigneDevis(l, coefficient, tauxHoraire) ?? 0) : s), 0);

  function changerEquipement(id: string) {
    const eq = equipements.find((e) => e.id === id);
    onChange({ equipementId: id, equipementNom: eq?.libelle ?? "", ...(eq ? { localisation: eq.localisation } : {}) });
  }

  function majLigne(i: number, champs: Partial<LigneDevis>) {
    onChange({ lignes: lignes.map((l, idx) => (idx === i ? { ...l, ...champs } : l)) });
  }

  function choisirArticle(i: number, a: ArticlePU) {
    majLigne(i, {
      articleId: a.id,
      designation: designationArticlePU(a),
      unite: uniteDevisDepuisArticle(a),
      matiere: estLigneMainOeuvre(a) ? "0" : String(a.tarif_net_ht ?? 0),
      moHeures: String(a.mo_heures ?? 0),
      type: "normal",
    });
    setCascadeOuverte(null);
  }

  function retirerLigne(i: number) {
    onChange({ lignes: lignes.filter((_, idx) => idx !== i) });
    setCascadeOuverte(null);
    setLibres(new Set());
  }

  function deplacerLigne(i: number, sens: -1 | 1) {
    const j = i + sens;
    if (j < 0 || j >= lignes.length) return;
    const copie = [...lignes];
    [copie[i], copie[j]] = [copie[j], copie[i]];
    onChange({ lignes: copie });
    setCascadeOuverte(null);
    setLibres((prev) => new Set([...prev].map((k) => (k === i ? j : k === j ? i : k))));
  }

  function insererLigneApres(i: number) {
    onChange({ lignes: [...lignes.slice(0, i + 1), ligneDevisVide(), ...lignes.slice(i + 1)] });
    setCascadeOuverte(null);
    setLibres((prev) => new Set([...prev].map((k) => (k > i ? k + 1 : k))));
  }

  const ligneAAjouter = ajoutReferentiel !== null ? lignes[ajoutReferentiel] : null;
  const famillesConnues = [...new Set(articles.map((a) => a.famille).filter(Boolean))];

  return (
    <div className="mb-4 space-y-4 rounded-2xl bg-white p-5 shadow-sm">
      {nombrePaves > 1 && (
        <div className="flex items-center justify-between border-b border-slate-100 pb-2">
          <h2 className="text-sm font-bold text-slate-900">
            {equipementId ? `Équipement ${numero}` : `Chapitre ${numero}${pave.chapitre?.trim() ? ` — ${pave.chapitre.trim()}` : ""}`}
          </h2>
          <button type="button" onClick={onRetirer} className="inline-flex items-center gap-1 text-xs font-semibold text-red-600 hover:text-red-800">
            <Trash2 className="h-3.5 w-3.5" strokeWidth={2} />
            Retirer ce pavé
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div>
          <label className={ETIQUETTE}>Groupe</label>
          <select
            value={groupeFiltre}
            onChange={(e) => onChange({ groupeFiltre: e.target.value })}
            disabled={!siteId || groupesExistants.length === 0}
            className={`${CHAMP} disabled:bg-slate-50`}
          >
            <option value="">— tous —</option>
            {groupesExistants.map((g) => (
              <option key={g} value={g}>
                {g}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className={ETIQUETTE}>Localisation</label>
          <input
            value={localisation}
            onChange={(e) => onChange({ localisation: e.target.value })}
            placeholder="Ex : Bureau 43"
            list={idListe}
            className={CHAMP}
          />
          {localisationsSuggerees.length > 0 && (
            <datalist id={idListe}>
              {localisationsSuggerees.map((l) => (
                <option key={l} value={l} />
              ))}
            </datalist>
          )}
        </div>

        <div>
          <label className={ETIQUETTE}>Équipement concerné (facultatif)</label>
          <ListeRecherche
            valeur={equipementId}
            onChange={changerEquipement}
            disabled={!siteId || equipementsFiltres.length === 0}
            placeholder="Tape pour chercher (facultatif)"
            vide="Aucun équipement trouvé"
            options={equipementsFiltres.map((e) => ({
              valeur: e.id,
              label: e.libelle,
              detail: e.localisation || undefined,
            }))}
          />
        </div>
      </div>

      {(() => {
        const eq = equipements.find((e) => e.id === equipementId);
        if (!eq) return null;
        const texte = eq.fiche || "fiche équipement non renseignée";
        return (
          <p className="truncate whitespace-nowrap rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-700" title={`${eq.libelle} : ${texte}`}>
            <span className="font-semibold text-slate-900">{eq.libelle}</span> : {texte}
          </p>
        );
      })()}

      <div>
        <label className={ETIQUETTE}>Libellé du devis *</label>
        <input id={`pave-${pave.cle}-libelle`} value={pave.libelle} onChange={(e) => onChange({ libelle: e.target.value })} className={CHAMP} />
      </div>

      {!equipementId && (
        <div>
          <label className={ETIQUETTE}>Titre du chapitre (imprimé en gras sur le devis)</label>
          <input
            value={pave.chapitre ?? ""}
            onChange={(e) => onChange({ chapitre: e.target.value })}
            placeholder="Ex : Dépose, Fourniture et pose, Mise en service"
            className={CHAMP}
          />
        </div>
      )}

      <div>
        <label className={ETIQUETTE}>Nature *</label>
        <select id={`pave-${pave.cle}-nature`} value={pave.nature} onChange={(e) => onChange({ nature: e.target.value })} className={CHAMP}>
          <option value="">— Choisir —</option>
          {natures.map((n) => (
            <option key={n.valeur} value={n.valeur}>
              {n.label}
            </option>
          ))}
        </select>
      </div>

      <div>
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-sm font-bold text-slate-900">
            Lignes d&apos;articles{titreEquipement ? ` — ${titreEquipement}` : ""}
          </h3>
          {lignes.length < MAX_LIGNES && (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => onChange({ lignes: [...lignes, ligneDevisVide()] })}
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-100 px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-200"
              >
                <Plus className="h-3.5 w-3.5" strokeWidth={2.5} />
                Ligne
              </button>
              <button
                type="button"
                onClick={() => onChange({ lignes: [...lignes, ligneSousTraitanceVide()] })}
                className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-50 px-2.5 py-1.5 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-100"
              >
                <Plus className="h-3.5 w-3.5" strokeWidth={2.5} />
                Ligne sous-traitance
              </button>
            </div>
          )}
        </div>

        <div className="space-y-2">
          <div className="hidden grid-cols-[3fr_0.7fr_0.6fr_0.8fr_0.7fr_0.9fr_0.9fr_auto] gap-1.5 px-1 text-[11px] font-semibold text-slate-400 sm:grid">
            <span>Désignation</span>
            <span>Unité</span>
            <span>Qté</span>
            <span>Déboursé fourniture €</span>
            <span>MO (h)</span>
            <span className="text-right">PU calculé</span>
            <span className="text-right">Montant</span>
            <span />
          </div>
          {lignes.map((l, i) => {
            const pu = prixUniteLigne(l, coefficient, tauxHoraire);
            const montant = montantLigneDevis(l, coefficient, tauxHoraire);
            return (
              <div key={i}>
              <div className="grid grid-cols-[3fr_0.7fr_0.6fr_0.8fr_0.7fr_0.9fr_0.9fr_auto] items-center gap-1.5">
                {estSousTraitance(l) ? (
                  <input
                    id={`pave-${pave.cle}-ligne-${i}`}
                    value={l.designation}
                    onChange={(e) => majLigne(i, { designation: e.target.value })}
                    placeholder="Désignation des travaux sous-traités"
                    className={`${CHAMP_SM} border-indigo-200 bg-indigo-50/40`}
                  />
                ) : l.articleId ? (
                  <div
                    id={`pave-${pave.cle}-ligne-${i}`}
                    title={`${l.designation} — article du Référentiel PU : unité, déboursé et MO verrouillés`}
                    className="flex min-w-0 items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-2 py-1.5 text-sm text-slate-800"
                  >
                    <Lock className="h-3.5 w-3.5 shrink-0 text-emerald-600" strokeWidth={2} />
                    <span className="truncate">{l.designation}</span>
                  </div>
                ) : !l.designation.trim() && !libres.has(i) ? (
                  <button
                    id={`pave-${pave.cle}-ligne-${i}`}
                    type="button"
                    onClick={() => setCascadeOuverte(cascadeOuverte === i ? null : i)}
                    className={`flex min-w-0 items-center gap-1.5 rounded-lg border px-2 py-1.5 text-left text-sm transition ${
                      cascadeOuverte === i
                        ? "border-brand-green bg-green-50 text-brand-green-dark"
                        : "border-dashed border-slate-300 bg-white text-slate-500 hover:border-brand-green hover:text-brand-green-dark"
                    }`}
                  >
                    <ListTree className="h-3.5 w-3.5 shrink-0" strokeWidth={2} />
                    <span className="truncate">Choisir un article…</span>
                  </button>
                ) : (
                  <div className="flex min-w-0 items-center gap-1">
                    <input
                      id={`pave-${pave.cle}-ligne-${i}`}
                      value={l.designation}
                      onChange={(e) => majLigne(i, { designation: e.target.value })}
                      placeholder="Désignation libre"
                      autoFocus={libres.has(i) && !l.designation}
                      className={CHAMP_SM}
                    />
                    {l.designation.trim() && (
                      <button
                        type="button"
                        onClick={() => setAjoutReferentiel(i)}
                        title="Ajouter cette ligne au Référentiel PU"
                        className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-200 bg-white px-1.5 py-1.5 text-[11px] font-semibold text-slate-600 hover:bg-slate-50"
                      >
                        <BookmarkPlus className="h-3.5 w-3.5" strokeWidth={2} />
                        Réf.
                      </button>
                    )}
                  </div>
                )}
                {l.articleId ? (
                  <p className={VERROU}>{l.unite}</p>
                ) : (
                  <select value={l.unite} onChange={(e) => majLigne(i, { unite: e.target.value })} className={CHAMP_SM}>
                    {(UNITES.includes(l.unite) ? UNITES : [l.unite, ...UNITES]).map((u) => (
                      <option key={u} value={u}>
                        {u}
                      </option>
                    ))}
                  </select>
                )}
                <input value={l.quantite} onChange={(e) => majLigne(i, { quantite: e.target.value })} placeholder="Qté" className={CHAMP_SM} />
                {estSousTraitance(l) ? (
                  <input
                    id={`pave-${pave.cle}-st-prix-${i}`}
                    value={l.matiere}
                    onChange={(e) => majLigne(i, { matiere: e.target.value })}
                    placeholder="Prix ST HT"
                    title="Prix HT du sous-traitant (à l'unité)"
                    className={CHAMP_SM}
                  />
                ) : l.articleId ? (
                  <p className={VERROU}>{l.matiere.replace(".", ",")}</p>
                ) : (
                  <input value={l.matiere} onChange={(e) => majLigne(i, { matiere: e.target.value })} placeholder="0" className={CHAMP_SM} />
                )}
                {estSousTraitance(l) ? (
                  <input
                    value={l.coefSousTraitance ?? ""}
                    onChange={(e) => majLigne(i, { coefSousTraitance: e.target.value })}
                    placeholder={COEF_SOUS_TRAITANCE_DEFAUT.replace(".", ",")}
                    title="Coefficient de vente de cette ligne sous-traitance"
                    className={CHAMP_SM}
                  />
                ) : l.articleId ? (
                  <p className={VERROU}>{l.moHeures.replace(".", ",")}</p>
                ) : (
                  <input value={l.moHeures} onChange={(e) => majLigne(i, { moHeures: e.target.value })} placeholder="0" className={CHAMP_SM} />
                )}
                <p className="truncate text-right text-sm text-slate-600">{pu !== null ? eur(pu) : ""}</p>
                <p className="truncate text-right text-sm font-medium text-slate-900">{montant !== null ? eur(montant) : ""}</p>
                <div className="flex items-center gap-0.5">
                  <button
                    type="button"
                    onClick={() => deplacerLigne(i, -1)}
                    disabled={i === 0}
                    title="Monter la ligne"
                    className="rounded p-0.5 text-slate-500 transition hover:bg-slate-100 hover:text-slate-800 disabled:opacity-25"
                  >
                    <ArrowUp className="h-4 w-4" strokeWidth={2} />
                  </button>
                  <button
                    type="button"
                    onClick={() => deplacerLigne(i, 1)}
                    disabled={i === lignes.length - 1}
                    title="Descendre la ligne"
                    className="rounded p-0.5 text-slate-500 transition hover:bg-slate-100 hover:text-slate-800 disabled:opacity-25"
                  >
                    <ArrowDown className="h-4 w-4" strokeWidth={2} />
                  </button>
                  <button
                    type="button"
                    onClick={() => insererLigneApres(i)}
                    disabled={lignes.length >= MAX_LIGNES}
                    title="Insérer une ligne en dessous"
                    className="rounded p-0.5 text-brand-green transition hover:bg-green-50 hover:text-brand-green-dark disabled:opacity-25"
                  >
                    <Plus className="h-4 w-4" strokeWidth={2.5} />
                  </button>
                  <button
                    type="button"
                    onClick={() => retirerLigne(i)}
                    disabled={lignes.length === 1}
                    title="Supprimer la ligne"
                    className="rounded p-0.5 text-red-500 transition hover:text-red-700 disabled:opacity-30"
                  >
                    <Trash2 className="h-4 w-4" strokeWidth={2} />
                  </button>
                </div>
              </div>
              {estSousTraitance(l) && (
                <div className="mt-1 flex flex-wrap items-center gap-3 rounded-lg bg-indigo-50/60 px-2 py-1.5">
                  <span className="rounded-full bg-indigo-100 px-2 py-0.5 text-[11px] font-bold text-indigo-700">Sous-traitance</span>
                  <span className="text-[11px] text-slate-500">Prix ST × coef. (colonnes « Déboursé » et « MO »), sans heures OGEC</span>
                  <div className="min-w-[220px] flex-1">
                    <ListeRecherche
                      id={`pave-${pave.cle}-st-${i}`}
                      valeur={l.sousTraitantId ?? ""}
                      onChange={(id) => majLigne(i, { sousTraitantId: id, sousTraitantNom: sousTraitants.find((f) => f.id === id)?.nom ?? "" })}
                      placeholder="Sous-traitant (Répertoire fournisseurs)"
                      vide="Aucun fournisseur trouvé"
                      options={sousTraitants.map((f) => ({ valeur: f.id, label: f.nom }))}
                    />
                  </div>
                  <label className="flex items-center gap-1.5 text-xs text-slate-700">
                    <input
                      type="checkbox"
                      checked={Boolean(l.mentionSousTraitance)}
                      onChange={(e) => majLigne(i, { mentionSousTraitance: e.target.checked })}
                      className="h-3.5 w-3.5 accent-indigo-600"
                    />
                    Indiquer « sous-traitance » sur le devis client
                  </label>
                </div>
              )}
              {cascadeOuverte === i && !l.articleId && !estSousTraitance(l) && (
                <ChoixArticleCascade
                  articles={articles}
                  onChoisir={(a) => choisirArticle(i, a)}
                  onLigneLibre={() => {
                    setLibres((prev) => new Set(prev).add(i));
                    setCascadeOuverte(null);
                  }}
                  onFermer={() => setCascadeOuverte(null)}
                />
              )}
              </div>
            );
          })}
        </div>

        {nombrePaves > 1 && (
          <p className="mt-3 text-right text-sm font-semibold text-slate-900">Sous-total HT : {eur(sousTotal)}</p>
        )}
      </div>

      {ajoutReferentiel !== null && ligneAAjouter && (
        <FormulaireArticlePU
          existant={null}
          familles={famillesConnues}
          initial={{
            type: ligneAAjouter.designation.trim(),
            [CHAMP_UNITE]: uniteArticleDepuisDevis(ligneAAjouter.unite),
            tarif_net_ht: ligneAAjouter.matiere.trim() ? Number(ligneAAjouter.matiere.replace(",", ".")) : null,
            mo_heures: ligneAAjouter.moHeures.trim() ? Number(ligneAAjouter.moHeures.replace(",", ".")) : null,
            date_maj_tarif: aujourdhuiISO(),
          }}
          onCree={(article) => {
            onArticleCree(article);
            choisirArticle(ajoutReferentiel, article);
          }}
          onClose={() => setAjoutReferentiel(null)}
        />
      )}
    </div>
  );
}

const VERROU = "truncate rounded-lg border border-slate-100 bg-slate-50 px-2 py-1.5 text-sm text-slate-600";

const LIGNE_LIBRE = "__ligne_libre__";
const VIDE = "__vide__";
const NIVEAUX = TITRES_PU.filter((t) => t.cle !== "tarif_net_ht" && t.cle !== "mo_heures" && t.cle !== "date_maj_tarif").map(
  (t) => ({ cle: t.cle as "famille" | "type" | "donnee1" | "donnee2" | "donnee3" | "donnee4" | "donnee5" | "donnee6", titre: t.titre }),
);

type EtapeCascade = {
  cle: (typeof NIVEAUX)[number]["cle"];
  titre: string;
  valeurs: string[];
  choisie: string | null;
  automatique: boolean;
};

/// Famille → Type → Donnée 1 → … : chaque liste ne propose que les valeurs
/// encore possibles ; un niveau à une seule valeur se remplit tout seul.
function analyserCascade(articles: ArticlePU[], choix: Record<string, string>) {
  let restants = articles;
  const etapes: EtapeCascade[] = [];
  for (const n of NIVEAUX) {
    const valeurs = [...new Set(restants.map((a) => (a[n.cle] ?? "").trim()))];
    const choisie = choix[n.cle] !== undefined && valeurs.includes(choix[n.cle]) ? choix[n.cle] : valeurs.length === 1 ? valeurs[0] : null;
    etapes.push({ cle: n.cle, titre: n.titre, valeurs, choisie, automatique: valeurs.length === 1 });
    if (choisie === null) return { etapes, restants, article: null };
    restants = restants.filter((a) => (a[n.cle] ?? "").trim() === choisie);
  }
  return { etapes, restants, article: restants.length === 1 ? restants[0] : null };
}

function ChoixArticleCascade({
  articles,
  onChoisir,
  onLigneLibre,
  onFermer,
}: {
  articles: ArticlePU[];
  onChoisir: (a: ArticlePU) => void;
  onLigneLibre: () => void;
  onFermer: () => void;
}) {
  const [choix, setChoix] = useState<Record<string, string>>({});
  const { etapes } = analyserCascade(articles, choix);

  function choisir(cle: string, valeur: string) {
    if (valeur === LIGNE_LIBRE) {
      onLigneLibre();
      return;
    }
    const index = NIVEAUX.findIndex((n) => n.cle === cle);
    const suivant: Record<string, string> = {};
    for (const n of NIVEAUX.slice(0, index)) if (choix[n.cle] !== undefined) suivant[n.cle] = choix[n.cle];
    suivant[cle] = valeur === VIDE ? "" : valeur;
    const resultat = analyserCascade(articles, suivant);
    if (resultat.article) onChoisir(resultat.article);
    else setChoix(suivant);
  }

  return (
    <div className="mt-1.5 rounded-xl border border-green-200 bg-green-50/50 p-3">
      <div className="mb-2 flex items-center justify-between">
        <p className="text-xs font-semibold text-slate-600">
          {articles.length === 0
            ? "Le Référentiel PU est vide : importe-le dans Devis > Référentiel PU, ou fais une ligne libre."
            : "Choisis de gauche à droite — les niveaux à un seul choix se remplissent tout seuls."}
        </p>
        <button type="button" onClick={onFermer} className="text-slate-400 hover:text-slate-700" title="Fermer">
          <X className="h-4 w-4" strokeWidth={2} />
        </button>
      </div>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-4 lg:grid-cols-6">
        {etapes.map((e, idx) =>
          e.automatique && idx > 0 ? (
            e.choisie ? (
              <div key={e.cle}>
                <p className="mb-1 text-[11px] font-medium text-slate-500">{e.titre}</p>
                <p className="truncate rounded-lg bg-white/70 px-3 py-2 text-sm text-slate-600">{affichageDonneePU(e.choisie)}</p>
              </div>
            ) : null
          ) : (
            <div key={e.cle}>
              <p className="mb-1 text-[11px] font-medium text-slate-500">{e.titre}</p>
              <ListeRecherche
                valeur={e.choisie === null ? "" : e.choisie === "" ? VIDE : e.choisie}
                onChange={(v) => choisir(e.cle, v)}
                placeholder="— Choisir —"
                options={[
                  ...(idx === 0 ? [{ valeur: LIGNE_LIBRE, label: "— Ligne libre (hors référentiel) —" }] : []),
                  ...e.valeurs.map((v) => ({ valeur: v === "" ? VIDE : v, label: v === "" ? "(vide)" : affichageDonneePU(v) })),
                ]}
              />
            </div>
          ),
        )}
      </div>
    </div>
  );
}

function BlocRemise({
  remise,
  montant,
  onChange,
}: {
  remise: RemiseDevis;
  montant: number;
  onChange: (remise: RemiseDevis) => void;
}) {
  const activee = remise.type !== "";
  return (
    <div className="mb-4 rounded-2xl bg-white p-5 shadow-sm">
      <label className="flex items-center gap-2 text-sm font-semibold text-slate-900">
        <input
          type="checkbox"
          checked={activee}
          onChange={(e) => onChange(e.target.checked ? { type: "pct", valeur: "" } : remiseVide())}
          className="h-4 w-4 accent-brand-green"
        />
        Remise commerciale exceptionnelle
      </label>
      {activee && (
        <div className="mt-3 flex flex-wrap items-end gap-3">
          <div className="flex gap-1 rounded-lg bg-slate-100 p-1">
            {(["pct", "eur"] as TypeRemise[]).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => onChange({ type: t, valeur: "" })}
                className={`rounded-md px-3 py-1 text-sm font-semibold transition ${
                  remise.type === t ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-700"
                }`}
              >
                {t === "pct" ? "En %" : "En €"}
              </button>
            ))}
          </div>
          <div className="w-36">
            <label className={ETIQUETTE}>{remise.type === "pct" ? "Remise (%)" : "Remise (€ HT)"}</label>
            <input
              id="devis-remise-valeur"
              value={remise.valeur}
              onChange={(e) => onChange({ ...remise, valeur: e.target.value })}
              inputMode="decimal"
              placeholder="0"
              className={CHAMP_SM}
            />
          </div>
          <p className="pb-1.5 text-sm text-slate-600">
            Soit <span className="font-semibold text-slate-900">{eur(-montant)}</span> HT
          </p>
        </div>
      )}
    </div>
  );
}

function BlocCout({
  titre,
  action,
  children,
}: {
  titre: string;
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div>
      <div className="mb-2 flex items-center justify-between">
        <p className="text-xs font-bold uppercase tracking-wide text-slate-500">{titre}</p>
        {action}
      </div>
      <div className="grid gap-3 sm:grid-cols-3">{children}</div>
    </div>
  );
}

function ChampCout({ label, valeur, onChange }: { label: string; valeur: string; onChange: (v: string) => void }) {
  return (
    <div>
      <label className="mb-1 block text-xs font-medium text-slate-600">{label}</label>
      <input value={valeur} onChange={(e) => onChange(e.target.value)} inputMode="decimal" className={CHAMP_SM} />
    </div>
  );
}

function ChampLecture({ label, valeur }: { label: string; valeur: string }) {
  return (
    <div>
      <label className="mb-1 block text-xs font-medium text-slate-600">{label}</label>
      <p className="rounded-lg bg-slate-50 px-2 py-1.5 text-sm text-slate-500">{valeur}</p>
    </div>
  );
}

function LigneRecap({ label, valeur, fort }: { label: string; valeur: string; fort?: boolean }) {
  return (
    <div className="flex justify-between">
      <span className={fort ? "font-semibold text-slate-700" : "text-slate-500"}>{label}</span>
      <span className={fort ? "font-semibold text-slate-900" : "text-slate-700"}>{valeur}</span>
    </div>
  );
}
