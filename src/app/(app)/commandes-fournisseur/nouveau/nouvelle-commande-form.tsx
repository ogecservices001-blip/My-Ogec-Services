"use client";

import { ListeRecherche } from "@/components/liste-recherche";
import { useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Plus, Trash2, ScanLine } from "lucide-react";
import type { Fournisseur, Tables } from "@/lib/types";
import { BoutonSupprimer } from "@/components/bouton-supprimer";
import type { Interlocuteur } from "@/lib/validation/fournisseur";
import {
  INCOTERMS,
  ADRESSES_LIVRAISON_PRESETS,
  enStockFournisseur,
  libelleDateLivraison,
  ADRESSE_OGEC,
  DESTINATION_CONSOMMABLES,
  tauxTvaDefaut,
} from "@/lib/commandes-fournisseur/constants";
import { ligneVide, montantLigne, calculerTotaux, totalHT, eur, libelleLigneTva, formaterTaux, TAUX_TVA_LIGNE, type LigneCommande } from "@/lib/commandes-fournisseur/format";
import {
  creerCommandeFournisseur,
  enregistrerBrouillonCommande,
  apercuCommande,
  supprimerCommandeFournisseur,
  analyserDevisFournisseur,
  analyserDevisFournisseurStocke,
  type NouvelleCommandeInput,
} from "../actions";
import { fichiersDevisFournisseurs, type FichierDevisFournisseur } from "@/lib/devis/devis-fournisseurs";
import { formaterDate } from "@/lib/format";
import { ouvrirFichier } from "@/app/(app)/devis/devis-fournisseurs";
import { majSuiviFournitures } from "@/app/(app)/devis/actions";
import { completerFicheFournisseurDepuisDevis } from "@/app/(app)/repertoire/fournisseurs/actions";

const CHAMP = "w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-brand-green focus:ring-2 focus:ring-brand-green/20";
const ETIQUETTE = "mb-1 block text-xs font-medium text-slate-600";
const CHAMP_EN_EVIDENCE = CHAMP.replace("border-slate-200", "border-red-500 ring-2 ring-red-300");

/// Même principe que les alertes du BI : le message, puis au clic sur OK le
/// formulaire va sur le champ manquant et le met en évidence.
function PopupAlerte({ titre, onFermer }: { titre: string; onFermer: () => void }) {
  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-slate-900/40 p-4" onClick={onFermer}>
      <div className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-xl" onClick={(e) => e.stopPropagation()}>
        <h2 className="mb-3 text-base font-bold text-slate-900">{titre}</h2>
        <div className="flex justify-end">
          <button onClick={onFermer} className="rounded-xl bg-brand-green px-5 py-2 text-sm font-semibold text-white shadow-sm hover:bg-brand-green-dark">
            OK
          </button>
        </div>
      </div>
    </div>
  );
}
const MAX_LIGNES = 20;

/// Même personne quel que soit l'ordre nom/prénom, la casse ou les accents
/// ("Christophe BOULESTIN" = "BOULESTIN Christophe").
function memePersonne(a: string, b: string): boolean {
  const mots = (v: string) =>
    v.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
  const ma = mots(a);
  const mb = mots(b);
  if (ma.length === 0 || mb.length === 0) return false;
  const [court, long] = ma.length <= mb.length ? [ma, mb] : [mb, ma];
  return court.every((m) => long.includes(m));
}

function interlocuteursDe(f: Fournisseur | undefined): Interlocuteur[] {
  return (f?.interlocuteurs as unknown as Interlocuteur[] | null) ?? [];
}

/// Le fournisseur connaît déjà ses propres conditions ? Pas la peine de
/// les rechercher sur chaque devis scanné, on les reprend directement.
/// Le mode de règlement a sa propre ligne sur le bon (fiche fournisseur) :
/// les conditions ne reprennent que le délai, sans doublon.
function conditionsConnuesDe(f: Fournisseur | undefined): string {
  return f?.delai_paiement ?? "";
}

const AUTRE_ADRESSE = "__autre__";

export function NouvelleCommandeForm({
  devis,
  site,
  fournisseurs,
  devisFournisseurs = [],
  brouillon = null,
}: {
  /// null = commande de consommables pour le stock, sans affaire.
  devis: { id: string; numero: string; libelle: string } | null;
  site: { nom: string; site: string } | null;
  fournisseurs: Fournisseur[];
  devisFournisseurs?: FichierDevisFournisseur[];
  brouillon?: Tables<"commandes_fournisseur"> | null;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [erreur, setErreur] = useState<string | null>(null);
  const [commandeCreee, setCommandeCreee] = useState<{ id: string; numero: string } | null>(null);

  const [brouillonId, setBrouillonId] = useState<string | null>(brouillon?.id ?? null);
  const [brouillonConfirme, setBrouillonConfirme] = useState(false);
  const [enregistrement, startEnregistrement] = useTransition();
  const [apercuEnCours, startApercu] = useTransition();

  const [fournisseurId, setFournisseurId] = useState(brouillon?.fournisseur_id ?? "");
  const fournisseur = fournisseurs.find((f) => f.id === fournisseurId);
  const interlocuteurs = interlocuteursDe(fournisseur);
  const [interlocuteurIndex, setInterlocuteurIndex] = useState(() => {
    const it = brouillon?.interlocuteur as unknown as Interlocuteur | null;
    if (!it) return 0;
    const contacts = interlocuteursDe(fournisseurs.find((f) => f.id === brouillon?.fournisseur_id));
    const idx = contacts.findIndex((c) => (it.email && c.email === it.email) || (it.nom && c.nom === it.nom));
    return idx >= 0 ? idx : 0;
  });
  const metropole = fournisseur?.localisation === "Métropole";

  const [tauxTva, setTauxTva] = useState(brouillon ? (brouillon.tva_non_applicable ? 8.5 : brouillon.taux_tva) : 0);
  const [tvaApplicable, setTvaApplicable] = useState(brouillon ? !brouillon.tva_non_applicable : true);
  const tauxEffectif = tvaApplicable ? tauxTva : 0;

  function appliquerTauxPropose(taux: number) {
    if (taux > 0) {
      setTvaApplicable(true);
      setTauxTva(taux);
    } else {
      setTvaApplicable(false);
      setTauxTva(8.5);
    }
  }
  const [devisFournisseurNumero, setDevisFournisseurNumero] = useState(brouillon?.devis_fournisseur_numero ?? "");
  const [devisFournisseurDate, setDevisFournisseurDate] = useState(brouillon?.devis_fournisseur_date ?? "");
  const [validiteOffre, setValiditeOffre] = useState(brouillon?.validite_offre ?? "");
  const [conditionsPaiement, setConditionsPaiement] = useState(brouillon?.conditions_paiement ?? "");
  const adresseBrouillon = brouillon?.adresse_livraison ?? "";
  const [adresseLivraisonChoix, setAdresseLivraisonChoix] = useState(
    adresseBrouillon
      ? ADRESSES_LIVRAISON_PRESETS.includes(adresseBrouillon)
        ? adresseBrouillon
        : AUTRE_ADRESSE
      : devis
        ? ""
        : ADRESSE_OGEC,
  );
  const [adresseLivraisonLibre, setAdresseLivraisonLibre] = useState(
    adresseBrouillon && !ADRESSES_LIVRAISON_PRESETS.includes(adresseBrouillon) ? adresseBrouillon : "",
  );
  const adresseLivraison = adresseLivraisonChoix === AUTRE_ADRESSE ? adresseLivraisonLibre : adresseLivraisonChoix;
  const [dateLivraisonPrevue, setDateLivraisonPrevue] = useState(brouillon?.date_livraison_prevue ?? "");
  const [port, setPort] = useState(brouillon?.port ?? "");
  const [incoterm, setIncoterm] = useState(brouillon?.incoterm ?? "");
  const [annexes, setAnnexes] = useState<string[]>(() =>
    fichiersDevisFournisseurs(brouillon?.annexes).map((f) => f.chemin).filter((c) => devisFournisseurs.some((f) => f.chemin === c)),
  );
  const [lignes, setLignes] = useState<LigneCommande[]>(() => {
    const l = (brouillon?.lignes as unknown as LigneCommande[] | null) ?? [];
    return l.length > 0 ? l : [ligneVide()];
  });

  const [analyse, startAnalyse] = useTransition();
  const [erreurAnalyse, setErreurAnalyse] = useState<string | null>(null);
  const [lignesExtraites, setLignesExtraites] = useState(false);
  const fichierRef = useRef<HTMLInputElement>(null);
  const fournisseurRef = useRef<HTMLDivElement>(null);
  const interlocuteurRef = useRef<HTMLSelectElement>(null);
  const articlesRef = useRef<HTMLDivElement>(null);
  const adresseRef = useRef<HTMLSelectElement>(null);
  const adresseLibreRef = useRef<HTMLInputElement>(null);
  const dateLivraisonRef = useRef<HTMLInputElement>(null);
  const [alerte, setAlerte] = useState<{ titre: string; ref: { current: HTMLElement | null }; cle: string } | null>(null);
  const [champEnEvidence, setChampEnEvidence] = useState<string | null>(null);
  const classeChamp = (cle: string) => (champEnEvidence === cle ? CHAMP_EN_EVIDENCE : CHAMP);

  function pointerVers(ref: { current: HTMLElement | null }, cle: string) {
    ref.current?.scrollIntoView({ behavior: "smooth", block: "center" });
    // Liste avec recherche : le curseur va dans sa zone de saisie.
    const cible = ref.current?.matches("input, select, textarea") ? ref.current : ref.current?.querySelector("input");
    (cible ?? ref.current)?.focus({ preventScroll: true });
    setChampEnEvidence(cle);
    setTimeout(() => setChampEnEvidence((v) => (v === cle ? null : v)), 2500);
  }

  function signaler(titre: string, ref: { current: HTMLElement | null }, cle: string) {
    setErreur(null);
    setAlerte({ titre, ref, cle });
  }

  function trouverFournisseurPar(r: {
    nom_societe: string;
    agence: string;
    code_postal_emetteur: string;
    email_emetteur: string;
    nom_contact: string;
  }): Fournisseur | undefined {
    const normaliser = (v: string) => v.trim().toLowerCase();
    const proche = (a: string, b: string) => {
      const x = normaliser(a);
      const y = normaliser(b);
      return x.length > 0 && y.length > 0 && (x === y || x.includes(y) || y.includes(x));
    };
    const candidats = fournisseurs.filter(
      (f) => proche(f.nom, r.nom_societe) || proche(f.raison_sociale_exacte, r.nom_societe) || proche(f.nom, r.agence),
    );
    if (candidats.length <= 1) return candidats[0];
    const criteres: ((f: Fournisseur) => boolean)[] = [
      (f) => proche(f.nom, r.agence),
      (f) => !!r.code_postal_emetteur.trim() && f.code_postal.trim() === r.code_postal_emetteur.trim(),
      (f) => !!r.email_emetteur.trim() && interlocuteursDe(f).some((c) => normaliser(c.email) === normaliser(r.email_emetteur)),
      (f) => !!r.nom_contact.trim() && interlocuteursDe(f).some((c) => memePersonne(c.nom, r.nom_contact)),
    ];
    for (const critere of criteres) {
      const retenus = candidats.filter(critere);
      if (retenus.length === 1) return retenus[0];
    }
    return undefined;
  }

  const [fichierLu, setFichierLu] = useState<string | null>(null);

  function analyserFichier() {
    const fichier = fichierRef.current?.files?.[0];
    if (!fichier) return;
    const formData = new FormData();
    formData.set("fichier", fichier);
    setFichierLu(null);
    analyser(() => analyserDevisFournisseur(formData));
  }

  function analyserStocke(chemin: string) {
    if (!devis) return;
    setFichierLu(chemin);
    analyser(() => analyserDevisFournisseurStocke(devis.id, chemin));
  }

  function analyser(lire: () => ReturnType<typeof analyserDevisFournisseur>) {
    setErreurAnalyse(null);
    startAnalyse(async () => {
      const res = await lire();
      if (!res.ok) {
        setErreurAnalyse(res.erreur);
        return;
      }
      const r = res.resultat;
      setLignes(r.lignes);
      setDevisFournisseurNumero(r.numero_devis);
      setDevisFournisseurDate(r.date_devis);
      setValiditeOffre(r.validite_offre);
      if (r.incoterm) setIncoterm(r.incoterm.toUpperCase());

      // Taux de TVA : celui du devis prime toujours sur le défaut du
      // fournisseur (c'est une donnée par commande, pas une
      // caractéristique fixe du fournisseur) — soit indiqué en clair,
      // soit déduit du TTC affiché face au HT recalculé des lignes.
      const htLignes = totalHT(r.lignes);
      let tauxDevis: number | null = null;
      const tauxLu = parseFloat(r.taux_tva.trim().replace(",", "."));
      const tauxLignes = r.lignes.map((l) => parseFloat((l.tva ?? "").trim().replace(",", "."))).filter((t) => !Number.isNaN(t));
      if (tauxLignes.length > 0) {
        tauxDevis = Math.max(...tauxLignes);
      } else if (r.taux_tva.trim() && !Number.isNaN(tauxLu)) {
        tauxDevis = tauxLu;
      } else if (r.montant_ttc.trim() && htLignes > 0) {
        // Pas de condition "> htLignes" : un devis où le TTC affiché
        // est égal au HT signifie une TVA à 0%, un cas réel (pas une
        // anomalie à ignorer) — seul un résultat négatif (mauvaise
        // lecture) est écarté, ramené à 0 plutôt que rejeté en bloc.
        const ttcLu = parseFloat(r.montant_ttc.trim().replace(",", "."));
        if (!Number.isNaN(ttcLu)) {
          tauxDevis = Math.max(0, Math.round((ttcLu / htLignes - 1) * 1000) / 10);
        }
      }

      const f = trouverFournisseurPar(r);
      if (tauxDevis !== null) appliquerTauxPropose(tauxDevis);
      else if (f) appliquerTauxPropose(tauxTvaDefaut(f.localisation));
      if (f) {
        setFournisseurId(f.id);
        const contacts = interlocuteursDe(f);
        const idxContact = r.nom_contact.trim() ? contacts.findIndex((c) => memePersonne(c.nom, r.nom_contact)) : -1;
        const idxEmail = r.email_emetteur.trim()
          ? contacts.findIndex((c) => c.email.trim().toLowerCase() === r.email_emetteur.trim().toLowerCase())
          : -1;
        setInterlocuteurIndex(idxEmail >= 0 ? idxEmail : idxContact >= 0 ? idxContact : 0);
      }
      // Conditions déjà connues du fournisseur (fiche répertoire) en
      // priorité — ne lire celles du devis que si rien n'est déjà su.
      const connues = conditionsConnuesDe(f);
      setConditionsPaiement(connues || r.conditions_paiement);
      // Et on complète la fiche fournisseur avec ce qu'on vient
      // d'apprendre (champs encore vides uniquement, voir la fonction).
      if (f) {
        await completerFicheFournisseurDepuisDevis(f.id, {
          delaiPaiement: r.delai_paiement,
          produitsCles: r.produits_cles,
        });
      }

      setLignesExtraites(true);
      if (fichierRef.current) fichierRef.current.value = "";
    });
  }

  function choisirFournisseur(id: string) {
    setFournisseurId(id);
    const f = fournisseurs.find((x) => x.id === id);
    setInterlocuteurIndex(0);
    appliquerTauxPropose(tauxTvaDefaut(f?.localisation ?? ""));
    const connues = conditionsConnuesDe(f);
    if (connues) setConditionsPaiement(connues);
  }

  function majLigne(i: number, champ: keyof LigneCommande, valeur: string) {
    setLignes((prev) => prev.map((l, idx) => (idx === i ? { ...l, [champ]: valeur } : l)));
  }

  const totaux = useMemo(
    () => calculerTotaux(tvaApplicable ? lignes : lignes.map((l) => ({ ...l, tva: "" })), tauxEffectif),
    [lignes, tauxEffectif, tvaApplicable],
  );

  function donnees(): NouvelleCommandeInput {
    return {
      devisId: devis?.id ?? null,
      fournisseurId,
      interlocuteur: interlocuteurs[interlocuteurIndex] ?? { nom: "", tel: "", portable: "", email: "" },
      lignes,
      tauxTva: tauxEffectif,
      tvaNonApplicable: !tvaApplicable,
      devisFournisseurNumero,
      devisFournisseurDate,
      validiteOffre,
      conditionsPaiement,
      adresseLivraison,
      dateLivraisonPrevue,
      port,
      incoterm,
      annexes: devisFournisseurs.filter((f) => annexes.includes(f.chemin)),
      brouillonId: brouillonId ?? undefined,
    };
  }

  function enregistrerBrouillon() {
    setBrouillonConfirme(false);
    if (!fournisseurId) {
      signaler("Choisis un fournisseur — il suffit pour enregistrer une commande en cours", fournisseurRef, "fournisseur");
      return;
    }
    setErreur(null);
    startEnregistrement(async () => {
      const res = await enregistrerBrouillonCommande(donnees());
      if (!res.ok) {
        setErreur(res.erreur);
        return;
      }
      setBrouillonId(res.id ?? null);
      setBrouillonConfirme(true);
    });
  }

  function ouvrirApercu() {
    if (!fournisseurId) {
      signaler("Choisis un fournisseur pour afficher l'aperçu", fournisseurRef, "fournisseur");
      return;
    }
    setErreur(null);
    const onglet = window.open("", "_blank");
    startApercu(async () => {
      const res = await apercuCommande(donnees());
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

  function soumettre() {
    if (!fournisseurId) {
      signaler("Choisis un fournisseur", fournisseurRef, "fournisseur");
      return;
    }
    if (interlocuteurs.length > 0 && !interlocuteurs[interlocuteurIndex]) {
      signaler("Choisis un interlocuteur", interlocuteurRef, "interlocuteur");
      return;
    }
    if (!lignes.some((l) => l.designation.trim())) {
      signaler("Ajoute au moins une ligne d'article", articlesRef, "articles");
      return;
    }
    if (!adresseLivraisonChoix) {
      signaler("Choisis l'adresse de livraison", adresseRef, "adresse");
      return;
    }
    if (adresseLivraisonChoix === AUTRE_ADRESSE && !adresseLivraisonLibre.trim()) {
      signaler("Précise l'adresse de livraison", adresseLibreRef, "adresseLibre");
      return;
    }
    if (!enStockFournisseur(adresseLivraison) && !dateLivraisonPrevue.trim()) {
      signaler(`Renseigne la ${libelleDateLivraison(adresseLivraison).toLowerCase()}`, dateLivraisonRef, "dateLivraison");
      return;
    }
    setErreur(null);

    startTransition(async () => {
      const res = await creerCommandeFournisseur(donnees());
      if (!res.ok) {
        setErreur(res.erreur);
        return;
      }
      if (devis && res.id) {
        setCommandeCreee({ id: res.id, numero: res.numero ?? "" });
        return;
      }
      router.push(`/commandes-fournisseur/${res.id}`);
    });
  }

  function terminerApresCreation(terminee: boolean) {
    if (!commandeCreee || !devis) return;
    const { id } = commandeCreee;
    startTransition(async () => {
      const res = await majSuiviFournitures(devis.id, { commande_fournisseur_terminee: terminee });
      if (!res.ok) {
        setCommandeCreee(null);
        setErreur(res.erreur);
        return;
      }
      router.push(`/commandes-fournisseur/${id}`);
    });
  }

  return (
    <div>
      <div className="mb-4 rounded-2xl bg-white p-4 shadow-sm">
        {devis ? (
          <>
            <p className="font-bold text-slate-900">{devis.numero}</p>
            <p className="text-sm font-semibold text-slate-700">{[site?.nom, site?.site].filter(Boolean).join(" — ")}</p>
            {devis.libelle && <p className="text-sm text-slate-500">{devis.libelle}</p>}
          </>
        ) : (
          <>
            <p className="font-bold text-slate-900">Consommables d&apos;entretien</p>
            <p className="text-sm font-semibold text-slate-700">Destination : {DESTINATION_CONSOMMABLES}</p>
          </>
        )}
      </div>

      {erreur && <p className="mb-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{erreur}</p>}

      <div className="mb-4 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm">
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className={ETIQUETTE}>Fournisseur</label>
            <div
              ref={fournisseurRef}
              className={champEnEvidence === "fournisseur" ? "rounded-lg ring-2 ring-red-300" : ""}
            >
              <ListeRecherche
                id="bcde-fournisseur"
                valeur={fournisseurId}
                placeholder="Tape pour chercher le fournisseur"
                vide="Aucun fournisseur trouvé"
                options={fournisseurs.map((f) => ({ valeur: f.id, label: f.nom }))}
                onChange={choisirFournisseur}
              />
            </div>
          </div>
          {interlocuteurs.length > 1 && (
            <div>
              <label className={ETIQUETTE}>Interlocuteur</label>
              <select
                ref={interlocuteurRef}
                value={interlocuteurIndex}
                onChange={(e) => setInterlocuteurIndex(Number(e.target.value))}
                className={classeChamp("interlocuteur")}
              >
                {interlocuteurs.map((it, i) => (
                  <option key={i} value={i}>
                    {it.nom || `Interlocuteur ${i + 1}`}
                  </option>
                ))}
              </select>
            </div>
          )}
          {fournisseurId && interlocuteurs.length === 0 && (
            <p className="self-end text-xs text-amber-600">Aucun interlocuteur enregistré pour ce fournisseur.</p>
          )}
          <div>
            <label className={ETIQUETTE}>Devis fournisseur n°</label>
            <input value={devisFournisseurNumero} onChange={(e) => setDevisFournisseurNumero(e.target.value)} className={CHAMP} />
          </div>
          <div>
            <label className={ETIQUETTE}>Devis fournisseur en date du</label>
            <input
              value={devisFournisseurDate}
              onChange={(e) => setDevisFournisseurDate(e.target.value)}
              placeholder="jj/mm/aaaa"
              className={CHAMP}
            />
          </div>
          <div>
            <label className={ETIQUETTE}>TVA</label>
            <div className="space-y-1.5 text-sm text-slate-700">
              <label className="flex items-center gap-2">
                <input type="radio" name="tva" checked={tvaApplicable} onChange={() => setTvaApplicable(true)} className="h-4 w-4 accent-brand-green" />
                TVA applicable
                <input
                  type="number"
                  step="0.1"
                  value={tauxTva}
                  onChange={(e) => setTauxTva(parseFloat(e.target.value) || 0)}
                  disabled={!tvaApplicable}
                  className="w-20 rounded-lg border border-slate-200 px-2 py-1 text-sm outline-none focus:border-brand-green disabled:bg-slate-50 disabled:text-slate-400"
                />
                %
              </label>
              <label className="flex items-center gap-2">
                <input type="radio" name="tva" checked={!tvaApplicable} onChange={() => setTvaApplicable(false)} className="h-4 w-4 accent-brand-green" />
                TVA non applicable (commande hors taxes)
              </label>
            </div>
          </div>
          <div>
            <label className={ETIQUETTE}>Validité de l&apos;offre</label>
            <input
              value={validiteOffre}
              onChange={(e) => setValiditeOffre(e.target.value)}
              placeholder="Ex : 30 jours"
              className={CHAMP}
            />
          </div>
          <div>
            <label className={ETIQUETTE}>Conditions de paiement</label>
            <input
              value={conditionsPaiement}
              onChange={(e) => setConditionsPaiement(e.target.value)}
              placeholder="Ex : 30 jours net"
              className={CHAMP}
            />
          </div>
        </div>
      </div>

      <div className="mb-4 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm">
        <h2 className="mb-3 text-sm font-bold text-slate-900">Livraison</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label className={ETIQUETTE}>Adresse de livraison *</label>
            <select
              ref={adresseRef}
              value={adresseLivraisonChoix}
              onChange={(e) => setAdresseLivraisonChoix(e.target.value)}
              className={classeChamp("adresse")}
            >
              <option value="">— choisir —</option>
              {ADRESSES_LIVRAISON_PRESETS.map((a) => (
                <option key={a} value={a}>
                  {a}
                </option>
              ))}
              <option value={AUTRE_ADRESSE}>Autre (préciser)</option>
            </select>
            {adresseLivraisonChoix === AUTRE_ADRESSE && (
              <input
                ref={adresseLibreRef}
                value={adresseLivraisonLibre}
                onChange={(e) => setAdresseLivraisonLibre(e.target.value)}
                placeholder="Adresse de livraison"
                className={`${classeChamp("adresseLibre")} mt-2`}
              />
            )}
          </div>
          <div>
            <label className={ETIQUETTE}>{libelleDateLivraison(adresseLivraison)}{enStockFournisseur(adresseLivraison) ? "" : " *"}</label>
            <input
              ref={dateLivraisonRef}
              type="date"
              value={dateLivraisonPrevue}
              onChange={(e) => setDateLivraisonPrevue(e.target.value)}
              className={classeChamp("dateLivraison")}
            />
            {enStockFournisseur(adresseLivraison) && !dateLivraisonPrevue && (
              <p className="mt-1 text-xs text-sky-700">Sur appel — le bon de commande indiquera « Sur appel ».</p>
            )}
          </div>
          {metropole && (
            <>
              <div>
                <label className={ETIQUETTE}>Port (frais de livraison)</label>
                <input value={port} onChange={(e) => setPort(e.target.value)} placeholder="Ex : Port payé par OGEC" className={CHAMP} />
              </div>
              <div>
                <label className={ETIQUETTE}>Incoterm</label>
                <select value={incoterm} onChange={(e) => setIncoterm(e.target.value)} className={CHAMP}>
                  <option value="">— aucun —</option>
                  {INCOTERMS.map((code) => (
                    <option key={code} value={code}>
                      {code}
                    </option>
                  ))}
                </select>
              </div>
            </>
          )}
        </div>
      </div>

      <div className="mb-4 rounded-2xl border border-dashed border-slate-300 bg-white p-4">
        <h2 className="mb-1 text-sm font-bold text-slate-900">Lecture automatique</h2>
        <p className="mb-3 text-xs text-slate-500">
          Devis du fournisseur en PDF ou en photo — les articles détectés remplissent le tableau ci-dessous, à
          vérifier avant d&apos;enregistrer.
        </p>
        {devisFournisseurs.length > 0 && (
          <div className="mb-3 rounded-xl border border-green-200 bg-green-50 p-3">
            <p className="mb-1.5 text-xs font-semibold text-brand-green-dark">Devis fournisseurs gardés sur le devis {devis?.numero}</p>
            <ul className="space-y-1">
              {devisFournisseurs.map((f) => (
                <li key={f.chemin} className="flex flex-wrap items-center gap-2 text-sm">
                  <button
                    type="button"
                    onClick={() => ouvrirFichier(f.chemin, setErreurAnalyse)}
                    className="min-w-0 flex-1 truncate text-left font-medium text-blue-700 hover:underline"
                  >
                    {f.nom}
                  </button>
                  <span className="text-xs text-slate-500">Enregistré le {formaterDate(f.ajoute_le)}</span>
                  {["application/pdf", "image/jpeg", "image/png"].includes(f.type) && (
                  <label className="inline-flex items-center gap-1.5 rounded-lg bg-white px-2 py-1 text-xs font-semibold text-slate-700 ring-1 ring-green-200">
                    <input
                      type="checkbox"
                      checked={annexes.includes(f.chemin)}
                      onChange={(e) => setAnnexes((a) => (e.target.checked ? [...a, f.chemin] : a.filter((c) => c !== f.chemin)))}
                      className="h-3.5 w-3.5 accent-brand-green"
                    />
                    Joindre au bon de commande
                  </label>
                  )}
                  <button
                    type="button"
                    onClick={() => analyserStocke(f.chemin)}
                    disabled={analyse}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-slate-800 px-3 py-1.5 text-xs font-semibold text-white shadow-sm transition hover:bg-slate-900 disabled:opacity-60"
                  >
                    <ScanLine className="h-3.5 w-3.5" strokeWidth={2} />
                    {analyse && fichierLu === f.chemin ? "Lecture..." : "Lire ce devis"}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
        <div className="flex flex-wrap items-center gap-2">
          <input ref={fichierRef} type="file" accept=".pdf,.png,.jpg,.jpeg,.webp" className="text-sm text-slate-600" />
          <button
            type="button"
            onClick={analyserFichier}
            disabled={analyse}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-800 px-3 py-1.5 text-xs font-semibold text-white shadow-sm transition hover:bg-slate-900 disabled:opacity-60"
          >
            <ScanLine className="h-3.5 w-3.5" strokeWidth={2} />
            {analyse && !fichierLu ? "Lecture..." : "Analyser"}
          </button>
        </div>
        {erreurAnalyse && <p className="mt-2 text-xs text-red-600">{erreurAnalyse}</p>}
        {lignesExtraites && !erreurAnalyse && (
          <p className="mt-2 text-xs font-semibold text-amber-600">
            Informations extraites automatiquement (fournisseur, devis, articles...) — vérifie tout avant
            d&apos;enregistrer.
          </p>
        )}
      </div>

      <div className="mb-4 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-sm font-bold text-slate-900">Articles</h2>
          {lignes.length < MAX_LIGNES && (
            <button
              type="button"
              onClick={() => setLignes((prev) => [...prev, ligneVide()])}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-100 px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-200"
            >
              <Plus className="h-3.5 w-3.5" strokeWidth={2.5} />
              Ligne
            </button>
          )}
        </div>

        <div
          ref={articlesRef}
          tabIndex={-1}
          className={`space-y-2 rounded-lg outline-none ${champEnEvidence === "articles" ? "ring-2 ring-red-300" : ""}`}
        >
          {lignes.map((l, i) => (
            <div key={i} className="grid grid-cols-[1fr_2fr_0.6fr_0.8fr_0.6fr_0.7fr_0.8fr_auto] items-center gap-1.5">
              <input value={l.code} onChange={(e) => majLigne(i, "code", e.target.value)} placeholder="Code" className={CHAMP} />
              <input
                value={l.designation}
                onChange={(e) => majLigne(i, "designation", e.target.value)}
                placeholder="Désignation"
                className={CHAMP}
              />
              <input value={l.quantite} onChange={(e) => majLigne(i, "quantite", e.target.value)} placeholder="Qté" className={CHAMP} />
              <input
                value={l.prix_unitaire}
                onChange={(e) => majLigne(i, "prix_unitaire", e.target.value)}
                placeholder="PU HT"
                className={CHAMP}
              />
              <input
                value={l.remise}
                onChange={(e) => majLigne(i, "remise", e.target.value)}
                placeholder="Remise %"
                className={CHAMP}
              />
              <select
                value={tvaApplicable ? (l.tva ?? "") : ""}
                onChange={(e) => majLigne(i, "tva", e.target.value)}
                disabled={!tvaApplicable}
                title="TVA de la ligne"
                className={CHAMP}
              >
                <option value="">TVA {formaterTaux(tauxTva)} %</option>
                {TAUX_TVA_LIGNE.map((t) => (
                  <option key={t} value={t}>
                    TVA {formaterTaux(Number(t))} %
                  </option>
                ))}
              </select>
              <p className="truncate text-right text-sm text-slate-600">
                {montantLigne(l) !== null ? eur(montantLigne(l)!) : ""}
              </p>
              <button
                type="button"
                onClick={() => setLignes((prev) => prev.filter((_, idx) => idx !== i))}
                disabled={lignes.length === 1}
                className="text-red-500 transition hover:text-red-700 disabled:opacity-30"
              >
                <Trash2 className="h-4 w-4" strokeWidth={2} />
              </button>
            </div>
          ))}
        </div>

        <div className="mt-4 ml-auto w-full max-w-[320px] space-y-1 text-sm">
          <div className="flex justify-between">
            <span className="text-slate-500">Total HT</span>
            <span className="font-medium text-slate-900">{eur(totaux.ht)}</span>
          </div>
          {tvaApplicable ? (
            totaux.ventilation.map((v) => (
              <div key={v.taux} className="flex justify-between">
                <span className="text-slate-500">{libelleLigneTva(v, totaux.ventilation.length > 1)}</span>
                <span className="font-medium text-slate-900">{eur(v.tva)}</span>
              </div>
            ))
          ) : (
            <div className="flex justify-between">
              <span className="text-slate-500">TVA non applicable</span>
              <span className="font-medium text-slate-900">—</span>
            </div>
          )}
          <div className="flex justify-between border-t border-slate-100 pt-1">
            <span className="font-bold text-slate-900">{tvaApplicable ? "Total TTC" : "Total net HT"}</span>
            <span className="font-bold text-slate-900">{eur(totaux.ttc)}</span>
          </div>
        </div>
      </div>

      {erreur && <p className="mb-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{erreur}</p>}
      {brouillonConfirme && (
        <p className="mb-3 rounded-lg bg-green-50 px-3 py-2 text-sm text-brand-green-dark">
          Commande enregistrée — retrouvable dans la liste des commandes fournisseur (« Commande en cours »).
        </p>
      )}

      <div className="flex flex-wrap items-start justify-end gap-2 pb-6">
        {brouillonId && (
          <div className="mr-auto">
            <BoutonSupprimer
              action={supprimerCommandeFournisseur.bind(null, brouillonId)}
              confirmation="Supprimer cette commande en cours ? Elle n'a pas encore été validée ni envoyée."
              redirectTo={devis ? `/devis/${devis.id}/statut` : "/commandes-fournisseur"}
            />
          </div>
        )}
        <button
          type="button"
          onClick={enregistrerBrouillon}
          disabled={enregistrement || pending}
          className="rounded-xl px-5 py-2.5 text-sm font-semibold transition disabled:opacity-60 text-white shadow-sm bg-sky-600 hover:bg-sky-700"
        >
          {enregistrement ? "Enregistrement..." : "Enregistrer"}
        </button>
        <button
          type="button"
          onClick={ouvrirApercu}
          disabled={apercuEnCours}
          className="rounded-xl bg-violet-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-violet-700 disabled:opacity-60"
        >
          {apercuEnCours ? "Préparation..." : "Aperçu"}
        </button>
        <button
          type="button"
          onClick={soumettre}
          disabled={pending || enregistrement}
          className="rounded-xl bg-brand-green px-6 py-2.5 text-sm font-semibold text-white shadow-md transition hover:bg-brand-green-dark disabled:opacity-60"
        >
          {pending ? "Validation..." : "Valider la commande"}
        </button>
      </div>

      {alerte && (
        <PopupAlerte
          titre={alerte.titre}
          onFermer={() => {
            const { ref, cle } = alerte;
            setAlerte(null);
            pointerVers(ref, cle);
          }}
        />
      )}

      {commandeCreee && devis && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-xl">
            <h2 className="mb-1 text-base font-bold text-slate-900">Commande {commandeCreee.numero} créée</h2>
            <p className="mb-4 text-sm text-slate-700">Autre fourniture à commander pour cette affaire ?</p>
            <div className="flex justify-end gap-2">
              <button
                disabled={pending}
                onClick={() => terminerApresCreation(false)}
                className="rounded-xl border border-orange-300 bg-orange-50 px-5 py-2 text-sm font-semibold text-orange-700 hover:bg-orange-100 disabled:opacity-50"
              >
                Oui
              </button>
              <button
                disabled={pending}
                onClick={() => terminerApresCreation(true)}
                className="rounded-xl bg-brand-green px-5 py-2 text-sm font-semibold text-white shadow-sm hover:bg-brand-green-dark disabled:opacity-50"
              >
                Non
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
