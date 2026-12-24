"use client";

import { useMemo, useState, useTransition, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Download, Plus, Trash2, X } from "lucide-react";
import { Tableur, type ColonneTableur } from "@/components/tableur";
import { useFiltreClientSite } from "@/components/filtre-client-site";
import { useChampManquant } from "@/components/champ-manquant";
import { ListeRecherche } from "@/components/liste-recherche";
import { formaterDate } from "@/lib/format";
import { labelPole, ORDRE_AFFICHAGE_POLES } from "@/lib/bi/constants";
import {
  BANQUES,
  LIBELLES_ANCIENNETE,
  MODES_ENCAISSEMENT,
  TAUX_RETENUE_GARANTIE,
  TAUX_TVA_DEFAUT,
  ancienneteDe,
  arrondi,
  calculerSoldes,
  dansLeRegistre,
  echeanceDe,
  formaterDateRegistre,
  type Anciennete,
  type Encaissement,
  type FactureRegistre,
} from "@/lib/facturation/registre";
import { ajouterEncaissement, creerFactureManuelle, modifierFacture, supprimerEncaissement, supprimerFactureRegistre } from "./actions";

type SiteOption = { id: string; nom: string; site: string; n_affaire: string; conditions_paiement: string };
type Onglet = "a_encaisser" | "soldees" | "clients" | "toutes";

const eur = (v: number) => `${v.toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`;
const CHAMP = "w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-brand-green focus:ring-2 focus:ring-brand-green/20";
const ETIQUETTE = "mb-1 block text-xs font-medium text-slate-600";
const nombre = (v: string) => Number(v.replace(/\s/g, "").replace(",", "."));

const STYLE_TRANCHE: Record<Anciennete, string> = {
  non_echu: "bg-slate-100 text-slate-700",
  r30: "bg-amber-100 text-amber-800",
  r60: "bg-orange-100 text-orange-800",
  r90: "bg-red-100 text-red-700",
  r90plus: "bg-red-600 text-white",
};

type Ligne = FactureRegistre & {
  regle: number;
  avoirs: number;
  reste: number;
  solde: boolean;
  dernierEncaissement: string;
  retard: number;
  tranche: Anciennete;
};

export function VueEncaissements({
  factures,
  encaissements,
  sites,
  aujourdhui,
}: {
  factures: FactureRegistre[];
  encaissements: Encaissement[];
  sites: SiteOption[];
  aujourdhui: string;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const { signaler, fenetre } = useChampManquant();
  const [onglet, setOnglet] = useState<Onglet>("a_encaisser");
  const [pole, setPole] = useState("");
  const [tranche, setTranche] = useState<Anciennete | "">("");
  const [erreur, setErreur] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [aEncaisser, setAEncaisser] = useState<Ligne | null>(null);
  const [detailId, setDetailId] = useState<string | null>(null);
  const [ajout, setAjout] = useState(false);

  const lignesToutes = useMemo<Ligne[]>(() => {
    const soldes = calculerSoldes(factures, encaissements);
    return factures.map((f) => {
      const s = soldes.get(f.id)!;
      const a = ancienneteDe(f.echeance, aujourdhui);
      return { ...f, ...s, retard: s.solde ? 0 : a.retard, tranche: s.solde ? "non_echu" : a.tranche };
    });
  }, [factures, encaissements, aujourdhui]);

  const ouvertes = lignesToutes.filter((l) => !l.solde);
  const resteTotal = arrondi(ouvertes.reduce((t, l) => t + l.reste, 0));
  const parTranche = (t: Anciennete) => ouvertes.filter((l) => l.tranche === t && l.reste > 0).reduce((s, l) => s + l.reste, 0);
  const moisCourant = aujourdhui.slice(0, 7);
  const encaisseMois = encaissements.filter((e) => e.date_encaissement.startsWith(moisCourant)).reduce((t, e) => t + Number(e.montant), 0);

  const parOnglet = lignesToutes.filter((l) =>
    onglet === "a_encaisser" || onglet === "clients" ? !l.solde : onglet === "soldees" ? l.solde : true,
  );
  const triees = parOnglet
    .filter((l) => !pole || l.pole === pole)
    .filter((l) => !tranche || l.tranche === tranche)
    .slice()
    .sort((a, b) => (onglet === "a_encaisser" ? b.retard - a.retard || a.echeance.localeCompare(b.echeance) : b.numero.localeCompare(a.numero)));
  const { filtrees: lignes, bloc } = useFiltreClientSite(triees, (l) => ({ client: l.client_nom, site: l.site_nom }), "suivi-encaissement");

  const detail = detailId ? lignesToutes.find((l) => l.id === detailId) ?? null : null;

  function executer(action: () => Promise<{ ok: boolean; erreur?: string }>, apres?: () => void) {
    setErreur(null);
    startTransition(async () => {
      const r = await action();
      if (!r.ok) return setErreur(r.erreur ?? "Erreur.");
      apres?.();
      router.refresh();
    });
  }

  const polesPresents = [...new Set(lignesToutes.map((l) => l.pole).filter(Boolean))].sort();

  const colonnes: ColonneTableur[] = [
    { titre: "N° facture", largeur: "15%" },
    { titre: "Date", largeur: "7%" },
    { titre: "Client", largeur: "13%" },
    { titre: "Site", largeur: "12%" },
    { titre: "Pôle", largeur: "9%" },
    { titre: "Net à payer", largeur: "9%", droite: true },
    { titre: "Réglé", largeur: "8%", droite: true },
    { titre: "Reste dû", largeur: "9%", droite: true },
    { titre: "Échéance", largeur: "7%" },
    { titre: "Retard", largeur: "7%", centre: true },
    { titre: "", largeur: "11%" },
  ];

  function pied(affichees: number[]): ReactNode[] {
    const p: ReactNode[] = Array(colonnes.length).fill("");
    const somme = (f: (l: Ligne) => number) => eur(affichees.reduce((t, i) => t + f(lignes[i]), 0));
    p[0] = `Total (${affichees.length})`;
    p[5] = somme((l) => Number(l.net_a_payer));
    p[6] = somme((l) => l.regle + l.avoirs);
    p[7] = somme((l) => l.reste);
    return p;
  }

  const contenuTableau = (
    <Tableur
      colonnes={colonnes}
      lignes={lignes.map((l) => [
        <button key="n" onClick={() => setDetailId(l.id)} className="text-left font-bold text-slate-900 hover:underline">
          {l.numero}
          {l.type === "avoir" && <span className="ml-1.5 rounded-full bg-violet-100 px-1.5 py-0.5 text-[10px] font-bold text-violet-700">Avoir</span>}
          {Number(l.retenue_garantie) !== 0 && <span className="ml-1.5 rounded-full bg-sky-100 px-1.5 py-0.5 text-[10px] font-bold text-sky-700">RG</span>}
        </button>,
        formaterDate(l.date_facture),
        l.client_nom,
        l.site_nom,
        labelPole(l.pole),
        eur(Number(l.net_a_payer)),
        eur(l.regle + l.avoirs),
        <span key="r" className={`font-bold ${l.solde ? "text-green-700" : l.reste < 0 ? "text-violet-700" : "text-slate-900"}`}>
          {l.solde ? "Soldée" : eur(l.reste)}
        </span>,
        formaterDate(l.echeance),
        l.solde ? (
          <span key="t" className="text-xs text-slate-400">{l.dernierEncaissement ? formaterDate(l.dernierEncaissement) : "—"}</span>
        ) : (
          <span key="t" className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${STYLE_TRANCHE[l.tranche]}`}>
            {l.retard > 0 ? `${l.retard} j` : "À échoir"}
          </span>
        ),
        <div key="a" className="flex flex-nowrap items-center justify-end gap-1.5">
          {!l.solde && !(l.type === "avoir" && l.facture_origine_id) && (
            <button
              onClick={() => setAEncaisser(l)}
              className="whitespace-nowrap rounded-lg bg-brand-green px-3 py-1.5 text-xs font-semibold text-white hover:bg-brand-green-dark"
            >
              {l.type === "avoir" ? "Remboursement" : "Encaissement"}
            </button>
          )}
          <button
            onClick={() => setDetailId(l.id)}
            className="whitespace-nowrap rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50"
          >
            Détail
          </button>
        </div>,
      ])}
      valeurs={lignes.map((l) => [
        l.numero,
        formaterDate(l.date_facture),
        l.client_nom,
        l.site_nom,
        labelPole(l.pole),
        eur(Number(l.net_a_payer)),
        eur(l.regle + l.avoirs),
        l.solde ? "Soldée" : eur(l.reste),
        formaterDate(l.echeance),
        l.solde ? "Soldée" : LIBELLES_ANCIENNETE[l.tranche],
        undefined,
      ])}
      piedSelon={pied}
      vide={onglet === "soldees" ? "Aucune facture soldée" : factures.length === 0 ? `Aucune facture dans le registre : il démarre le ${formaterDateRegistre()}.` : "Aucune facture"}
    />
  );

  const parClient = useMemo(() => {
    const m = new Map<string, { client: string; nb: number; reste: number; retardMax: number; enRetard: number }>();
    for (const l of lignes) {
      const c = m.get(l.client_nom) ?? { client: l.client_nom, nb: 0, reste: 0, retardMax: 0, enRetard: 0 };
      c.nb += 1;
      c.reste += l.reste;
      c.retardMax = Math.max(c.retardMax, l.retard);
      if (l.retard > 0) c.enRetard += l.reste;
      m.set(l.client_nom, c);
    }
    return [...m.values()].sort((a, b) => b.reste - a.reste);
  }, [lignes]);

  const ongletClasse = (actif: boolean) =>
    `rounded-lg px-4 py-2 text-sm font-semibold ${actif ? "bg-brand-green text-white shadow-sm" : "text-slate-600 hover:text-slate-900"}`;

  return (
    <div>
      {fenetre}
      <Link
        href="/facturation"
        className="mb-4 inline-flex items-center gap-1.5 rounded-lg bg-white px-3 py-1.5 text-sm font-semibold text-slate-600 shadow-sm hover:bg-slate-50"
      >
        <ArrowLeft className="h-4 w-4" strokeWidth={2.5} />
        À facturer
      </Link>
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="mb-1 text-2xl font-bold tracking-tight text-slate-900">Suivi Encaissement</h1>
          <p className="text-sm text-slate-500">
            Registre des factures depuis le {formaterDateRegistre()} : encaissements, reste dû et retards (échéance = date de facture + 30 jours, sauf conditions de la fiche site).
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <a
            href="/facturation/encaissements/export"
            className="inline-flex items-center gap-1.5 rounded-lg bg-white px-3 py-2 text-sm font-semibold text-slate-600 shadow-sm hover:bg-slate-50"
          >
            <Download className="h-4 w-4" /> Exporter
          </a>
          <button
            onClick={() => setAjout(true)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-brand-green px-4 py-2 text-sm font-semibold text-white hover:bg-brand-green-dark"
          >
            <Plus className="h-4 w-4" /> Ajouter une facture
          </button>
        </div>
      </div>

      <div className="mb-4 grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7">
        <Tuile titre="Reste à encaisser" valeur={eur(resteTotal)} style="bg-slate-900 text-white" />
        {(Object.keys(LIBELLES_ANCIENNETE) as Anciennete[]).map((t) => (
          <button key={t} onClick={() => { setOnglet("a_encaisser"); setTranche(tranche === t ? "" : t); }} className="text-left">
            <Tuile titre={LIBELLES_ANCIENNETE[t]} valeur={eur(parTranche(t))} style={`${STYLE_TRANCHE[t]} ${tranche === t ? "ring-2 ring-brand-green" : ""}`} />
          </button>
        ))}
        <Tuile titre="Encaissé ce mois" valeur={eur(encaisseMois)} style="bg-green-100 text-green-800" />
      </div>

      {message && (
        <div className="mb-3 flex items-center justify-between rounded-xl border border-green-200 bg-green-50 px-4 py-2.5 text-sm text-green-800">
          <span>{message}</span>
          <button onClick={() => setMessage(null)}>
            <X className="h-4 w-4" />
          </button>
        </div>
      )}
      {erreur && !aEncaisser && !detail && !ajout && <p className="mb-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{erreur}</p>}

      <div className="mb-3 flex flex-wrap items-center gap-2">
        <div className="inline-flex gap-1 rounded-xl bg-slate-100 p-1">
          {(
            [
              ["a_encaisser", `À encaisser (${ouvertes.length})`],
              ["soldees", "Soldées"],
              ["clients", "Par client"],
              ["toutes", "Toutes"],
            ] as [Onglet, string][]
          ).map(([o, l]) => (
            <button key={o} onClick={() => setOnglet(o)} className={ongletClasse(onglet === o)}>
              {l}
            </button>
          ))}
        </div>
        <select value={pole} onChange={(e) => setPole(e.target.value)} className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm">
          <option value="">Tous les pôles</option>
          {polesPresents.map((p) => (
            <option key={p} value={p}>
              {p} — {labelPole(p)}
            </option>
          ))}
        </select>
        <select value={tranche} onChange={(e) => setTranche(e.target.value as Anciennete | "")} className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm">
          <option value="">Toutes anciennetés</option>
          {(Object.keys(LIBELLES_ANCIENNETE) as Anciennete[]).map((t) => (
            <option key={t} value={t}>
              {LIBELLES_ANCIENNETE[t]}
            </option>
          ))}
        </select>
      </div>
      {bloc}

      {onglet === "clients" ? (
        <Tableur
          colonnes={[
            { titre: "Client", largeur: "40%" },
            { titre: "Factures ouvertes", largeur: "15%", centre: true },
            { titre: "Reste dû", largeur: "15%", droite: true },
            { titre: "Dont en retard", largeur: "15%", droite: true },
            { titre: "Plus vieux retard", largeur: "15%", centre: true },
          ]}
          lignes={parClient.map((c) => [c.client, c.nb, eur(c.reste), eur(c.enRetard), c.retardMax > 0 ? `${c.retardMax} j` : "—"])}
          vide="Aucun client avec un reste dû"
        />
      ) : (
        contenuTableau
      )}

      {aEncaisser && (
        <FenetreEncaissement
          ligne={aEncaisser}
          aujourdhui={aujourdhui}
          pending={pending}
          erreur={erreur}
          onFermer={() => { setAEncaisser(null); setErreur(null); }}
          onValider={(s) =>
            executer(() => ajouterEncaissement({ facture_id: aEncaisser.id, ...s }), () => {
              setMessage(`${aEncaisser.type === "avoir" ? "Remboursement" : "Encaissement"} enregistré sur ${aEncaisser.numero}.`);
              setAEncaisser(null);
            })
          }
          signaler={signaler}
        />
      )}

      {detail && (
        <FenetreDetail
          ligne={detail}
          encaissements={encaissements.filter((e) => e.facture_id === detail.id)}
          avoirs={lignesToutes.filter((l) => l.facture_origine_id === detail.id)}
          pending={pending}
          erreur={erreur}
          onFermer={() => { setDetailId(null); setErreur(null); }}
          onEnregistrer={(echeance, observations) => executer(() => modifierFacture(detail.id, echeance, observations), () => setMessage(`${detail.numero} modifiée.`))}
          onSupprimerEncaissement={(id) => {
            if (!window.confirm("Supprimer cet encaissement ?")) return;
            executer(() => supprimerEncaissement(id));
          }}
          onSupprimerFacture={() => {
            if (!window.confirm(`Supprimer ${detail.numero} ? Possible seulement si c'est la dernière facture de l'année, sans encaissement.`)) return;
            executer(() => supprimerFactureRegistre(detail.id), () => {
              setMessage(`${detail.numero} supprimée, le numéro est rendu.`);
              setDetailId(null);
            });
          }}
        />
      )}

      {ajout && (
        <FenetreAjout
          sites={sites}
          factures={factures.filter((f) => f.type === "facture")}
          aujourdhui={aujourdhui}
          pending={pending}
          erreur={erreur}
          signaler={signaler}
          onFermer={() => { setAjout(false); setErreur(null); }}
          onValider={(s) => {
            setErreur(null);
            startTransition(async () => {
              const r = await creerFactureManuelle(s);
              if (!r.ok) return setErreur(r.erreur);
              setMessage(`${s.type === "avoir" ? "Avoir" : "Facture"} enregistré sous le n° ${r.numero}.`);
              setAjout(false);
              router.refresh();
            });
          }}
        />
      )}
    </div>
  );
}

function Tuile({ titre, valeur, style }: { titre: string; valeur: string; style: string }) {
  return (
    <div className={`h-full rounded-xl px-3 py-2 shadow-sm ${style}`}>
      <p className="text-[11px] font-semibold uppercase tracking-wide opacity-80">{titre}</p>
      <p className="text-base font-bold">{valeur}</p>
    </div>
  );
}

function Fenetre({ titre, sousTitre, onFermer, children, large }: { titre: string; sousTitre?: string; onFermer: () => void; children: ReactNode; large?: boolean }) {
  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-slate-900/40 sm:items-center" onClick={onFermer}>
      <div
        className={`max-h-[92vh] w-full overflow-y-auto rounded-t-2xl bg-white p-5 shadow-xl sm:rounded-2xl ${large ? "max-w-2xl" : "max-w-md"}`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-3 flex items-start justify-between gap-3">
          <div>
            <p className="text-lg font-bold text-slate-900">{titre}</p>
            {sousTitre && <p className="text-sm text-slate-500">{sousTitre}</p>}
          </div>
          <button onClick={onFermer} className="rounded-lg p-1 text-slate-400 hover:bg-slate-100">
            <X className="h-5 w-5" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

type Signaler = ReturnType<typeof useChampManquant>["signaler"];

function FenetreEncaissement({
  ligne,
  aujourdhui,
  pending,
  erreur,
  onFermer,
  onValider,
  signaler,
}: {
  ligne: Ligne;
  aujourdhui: string;
  pending: boolean;
  erreur: string | null;
  onFermer: () => void;
  onValider: (s: { date_encaissement: string; montant: number; mode: string; banque: string; reference: string }) => void;
  signaler: Signaler;
}) {
  const [date, setDate] = useState(aujourdhui);
  const [montant, setMontant] = useState(String(Math.abs(ligne.reste)).replace(".", ","));
  const [mode, setMode] = useState("virement");
  const [banque, setBanque] = useState("");
  const [reference, setReference] = useState("");
  const avoir = ligne.type === "avoir";

  function valider() {
    if (!date) return signaler("Saisis la date", "enc-date");
    const m = nombre(montant);
    if (!(m > 0)) return signaler("Saisis le montant reçu", "enc-montant");
    onValider({ date_encaissement: date, montant: m, mode, banque, reference });
  }

  return (
    <Fenetre titre={avoir ? "Remboursement de l'avoir" : "Encaissement"} sousTitre={`${ligne.numero} · ${ligne.client_nom} · reste ${eur(ligne.reste)}`} onFermer={onFermer}>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className={ETIQUETTE}>Date</label>
          <input id="enc-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} className={CHAMP} />
        </div>
        <div>
          <label className={ETIQUETTE}>Montant {avoir ? "remboursé" : "reçu"} (€)</label>
          <input id="enc-montant" inputMode="decimal" value={montant} onChange={(e) => setMontant(e.target.value)} className={CHAMP} />
        </div>
        <div>
          <label className={ETIQUETTE}>Mode</label>
          <select value={mode} onChange={(e) => setMode(e.target.value)} className={CHAMP}>
            {Object.entries(MODES_ENCAISSEMENT).map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className={ETIQUETTE}>Banque</label>
          <select value={banque} onChange={(e) => setBanque(e.target.value)} className={CHAMP}>
            <option value="">—</option>
            {BANQUES.map((b) => (
              <option key={b} value={b}>
                {b}
              </option>
            ))}
          </select>
        </div>
        <div className="col-span-2">
          <label className={ETIQUETTE}>Référence (n° de virement, de chèque ou de remise)</label>
          <input value={reference} onChange={(e) => setReference(e.target.value)} className={CHAMP} />
        </div>
      </div>
      {nombre(montant) > 0 && nombre(montant) < Math.abs(ligne.reste) - 0.005 && (
        <p className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">
          Paiement partiel : il restera {eur(Math.abs(ligne.reste) - nombre(montant))} à {avoir ? "rembourser" : "encaisser"}.
        </p>
      )}
      {erreur && <p className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{erreur}</p>}
      <div className="mt-4 flex justify-end gap-2">
        <button onClick={onFermer} disabled={pending} className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50">
          Annuler
        </button>
        <button onClick={valider} disabled={pending} className="rounded-lg bg-brand-green px-4 py-2 text-sm font-semibold text-white hover:bg-brand-green-dark disabled:opacity-60">
          {pending ? "Enregistrement..." : "Enregistrer"}
        </button>
      </div>
    </Fenetre>
  );
}

function FenetreDetail({
  ligne,
  encaissements,
  avoirs,
  pending,
  erreur,
  onFermer,
  onEnregistrer,
  onSupprimerEncaissement,
  onSupprimerFacture,
}: {
  ligne: Ligne;
  encaissements: Encaissement[];
  avoirs: Ligne[];
  pending: boolean;
  erreur: string | null;
  onFermer: () => void;
  onEnregistrer: (echeance: string, observations: string) => void;
  onSupprimerEncaissement: (id: string) => void;
  onSupprimerFacture: () => void;
}) {
  const [echeance, setEcheance] = useState(ligne.echeance);
  const [observations, setObservations] = useState(ligne.observations);
  const modifie = echeance !== ligne.echeance || observations !== ligne.observations;
  const info = (titre: string, valeur: ReactNode) => (
    <div>
      <p className="text-xs text-slate-500">{titre}</p>
      <p className="text-sm font-semibold text-slate-900">{valeur || "—"}</p>
    </div>
  );
  const lienObjet = (o: { type: string; id: string }) => (o.type === "devis" ? `/devis/${o.id}/statut` : `/bi/${o.id}`);

  return (
    <Fenetre titre={`${ligne.type === "avoir" ? "Avoir" : "Facture"} ${ligne.numero}`} sousTitre={`${ligne.client_nom} — ${ligne.site_nom}`} onFermer={onFermer} large>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {info("Date", formaterDate(ligne.date_facture))}
        {info("Pôle", `${ligne.pole} — ${labelPole(ligne.pole)}`)}
        {info("N° affaire", ligne.n_affaire)}
        {info("Saisie par", ligne.cree_par)}
        {info("Montant HT", eur(Number(ligne.montant_ht)))}
        {info(`TTC (TVA ${Number(ligne.taux_tva).toLocaleString("fr-FR")} %)`, eur(Number(ligne.montant_ttc)))}
        {info(`Retenue garantie ${TAUX_RETENUE_GARANTIE * 100} %`, Number(ligne.retenue_garantie) ? eur(Number(ligne.retenue_garantie)) : "")}
        {info("Net à payer", eur(Number(ligne.net_a_payer)))}
      </div>
      {ligne.libelle && <p className="mt-3 rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-700">{ligne.libelle}</p>}
      {ligne.objets.length > 0 && (
        <p className="mt-2 text-sm text-slate-600">
          Facturé depuis :{" "}
          {ligne.objets.map((o, i) => (
            <span key={o.id}>
              {i > 0 ? ", " : ""}
              <Link href={lienObjet(o)} className="font-semibold text-blue-800 hover:underline">
                {o.type === "devis" ? "le devis" : "le BI"}
              </Link>
            </span>
          ))}
        </p>
      )}
      {ligne.type === "avoir" && (
        <p className="mt-2 text-sm text-violet-800">
          {ligne.facture_origine_numero ? `Avoir sur la facture ${ligne.facture_origine_numero}` : "Avoir non rattaché à une facture"}
          {ligne.facture_origine_id ? " : déduit de son reste dû." : " : à rembourser ou à déduire."}
        </p>
      )}

      <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div>
          <label className={ETIQUETTE}>Échéance</label>
          <input type="date" value={echeance} onChange={(e) => setEcheance(e.target.value)} className={CHAMP} />
        </div>
        <div>
          <label className={ETIQUETTE}>Observations</label>
          <input value={observations} onChange={(e) => setObservations(e.target.value)} className={CHAMP} />
        </div>
      </div>
      {modifie && (
        <div className="mt-2 flex justify-end">
          <button onClick={() => onEnregistrer(echeance, observations)} disabled={pending} className="rounded-lg bg-brand-green px-4 py-2 text-sm font-semibold text-white hover:bg-brand-green-dark disabled:opacity-60">
            Enregistrer
          </button>
        </div>
      )}

      <p className="mb-1 mt-4 text-xs font-bold uppercase tracking-wide text-slate-500">Encaissements</p>
      {encaissements.length === 0 && avoirs.length === 0 ? (
        <p className="text-sm text-slate-400">Aucun encaissement.</p>
      ) : (
        <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200">
          {encaissements.map((e) => (
            <li key={e.id} className="flex items-center justify-between gap-2 px-3 py-2 text-sm">
              <span>
                <span className="font-semibold">{formaterDate(e.date_encaissement)}</span> · {eur(Math.abs(Number(e.montant)))} · {MODES_ENCAISSEMENT[e.mode] ?? e.mode}
                {e.banque ? ` · ${e.banque}` : ""}
                {e.reference ? ` · réf. ${e.reference}` : ""}
                <span className="text-slate-400"> · {e.saisi_par}</span>
              </span>
              <button onClick={() => onSupprimerEncaissement(e.id)} disabled={pending} title="Supprimer" className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600">
                <Trash2 className="h-4 w-4" />
              </button>
            </li>
          ))}
          {avoirs.map((a) => (
            <li key={a.id} className="px-3 py-2 text-sm text-violet-800">
              <span className="font-semibold">{formaterDate(a.date_facture)}</span> · Avoir {a.numero} · {eur(Math.abs(Number(a.net_a_payer)))}
            </li>
          ))}
        </ul>
      )}
      <p className="mt-2 text-right text-sm font-bold text-slate-900">{ligne.solde ? "Soldée" : `Reste dû : ${eur(ligne.reste)}`}</p>

      {erreur && <p className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{erreur}</p>}
      <div className="mt-4 flex justify-between gap-2">
        <button onClick={onSupprimerFacture} disabled={pending} className="rounded-lg border border-red-200 bg-white px-3 py-2 text-sm font-semibold text-red-600 hover:bg-red-50">
          Supprimer la facture
        </button>
        <button onClick={onFermer} className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50">
          Fermer
        </button>
      </div>
    </Fenetre>
  );
}

function FenetreAjout({
  sites,
  factures,
  aujourdhui,
  pending,
  erreur,
  signaler,
  onFermer,
  onValider,
}: {
  sites: SiteOption[];
  factures: FactureRegistre[];
  aujourdhui: string;
  pending: boolean;
  erreur: string | null;
  signaler: Signaler;
  onFermer: () => void;
  onValider: (s: Parameters<typeof creerFactureManuelle>[0]) => void;
}) {
  const [type, setType] = useState<"facture" | "avoir">("facture");
  const [date, setDate] = useState(dansLeRegistre(aujourdhui) ? aujourdhui : "");
  const [siteId, setSiteId] = useState("");
  const [pole, setPole] = useState("");
  const [libelle, setLibelle] = useState("");
  const [ht, setHt] = useState("");
  const [tva, setTva] = useState(String(TAUX_TVA_DEFAUT).replace(".", ","));
  const [rg, setRg] = useState(false);
  const [echeanceSaisie, setEcheanceSaisie] = useState<string | null>(null);
  const [origineId, setOrigineId] = useState("");
  const [origineNumero, setOrigineNumero] = useState("");
  const [observations, setObservations] = useState("");

  const site = sites.find((s) => s.id === siteId);
  const echeanceAuto = date ? echeanceDe(date, site?.conditions_paiement) : "";
  const echeance = echeanceSaisie ?? echeanceAuto;
  const montantHt = nombre(ht);
  const taux = nombre(tva);
  const ttc = montantHt > 0 && taux >= 0 ? arrondi(montantHt * (1 + taux / 100)) : 0;
  const retenue = rg ? arrondi(ttc * TAUX_RETENUE_GARANTIE) : 0;
  const facturesDuSite = factures.filter((f) => !siteId || f.site_id === siteId);

  function valider() {
    if (!date) return signaler("Saisis la date de la facture", "aj-date");
    if (!dansLeRegistre(date)) return signaler(`Le registre commence le ${formaterDateRegistre()}`, "aj-date", { detail: "La date de la facture doit être en 2027 ou après." });
    if (!siteId) return signaler("Choisis le site", "aj-site");
    if (!pole) return signaler("Choisis le pôle", "aj-pole");
    if (!libelle.trim()) return signaler("Écris le libellé", "aj-libelle");
    if (!(montantHt > 0)) return signaler("Saisis le montant HT", "aj-ht", { detail: "Toujours positif, même pour un avoir." });
    if (!(taux >= 0)) return signaler("Saisis le taux de TVA", "aj-tva");
    if (!echeance) return signaler("Saisis l'échéance", "aj-echeance");
    onValider({
      type,
      date_facture: date,
      echeance,
      site_id: siteId,
      pole,
      libelle,
      montant_ht: montantHt,
      taux_tva: taux,
      avec_retenue: rg,
      facture_origine_id: type === "avoir" ? origineId : "",
      facture_origine_numero: type === "avoir" ? origineNumero : "",
      observations,
    });
  }

  return (
    <Fenetre titre="Ajouter une facture" sousTitre="Pour ce qui est facturé hors appli. Le n° est donné à l'enregistrement." onFermer={onFermer} large>
      <div className="mb-3 inline-flex gap-1 rounded-xl bg-slate-100 p-1">
        {(["facture", "avoir"] as const).map((t) => (
          <button
            key={t}
            onClick={() => setType(t)}
            className={`rounded-lg px-4 py-1.5 text-sm font-semibold ${type === t ? "bg-brand-green text-white shadow-sm" : "text-slate-600"}`}
          >
            {t === "facture" ? "Facture" : "Avoir"}
          </button>
        ))}
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div>
          <label className={ETIQUETTE}>Date de la facture</label>
          <input id="aj-date" type="date" min="2027-01-01" value={date} onChange={(e) => setDate(e.target.value)} className={CHAMP} />
        </div>
        <div>
          <label className={ETIQUETTE}>Échéance {echeanceSaisie === null && site?.conditions_paiement ? `(« ${site.conditions_paiement} »)` : ""}</label>
          <input id="aj-echeance" type="date" value={echeance} onChange={(e) => setEcheanceSaisie(e.target.value)} className={CHAMP} />
        </div>
        <div className="sm:col-span-2">
          <label className={ETIQUETTE}>Site</label>
          <ListeRecherche
            id="aj-site"
            valeur={siteId}
            onChange={(v) => { setSiteId(v); setOrigineId(""); }}
            placeholder="Tape pour chercher un client ou un site"
            options={sites.map((s) => ({ valeur: s.id, label: `${s.nom} — ${s.site}`, detail: s.n_affaire }))}
          />
        </div>
        <div>
          <label className={ETIQUETTE}>Pôle</label>
          <select id="aj-pole" value={pole} onChange={(e) => setPole(e.target.value)} className={CHAMP}>
            <option value="">— Choisir —</option>
            {[...ORDRE_AFFICHAGE_POLES].sort().map((p) => (
              <option key={p} value={p}>
                {p} — {labelPole(p)}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className={ETIQUETTE}>Montant HT (€)</label>
          <input id="aj-ht" inputMode="decimal" value={ht} onChange={(e) => setHt(e.target.value)} className={CHAMP} />
        </div>
        <div className="sm:col-span-2">
          <label className={ETIQUETTE}>Libellé</label>
          <input id="aj-libelle" value={libelle} onChange={(e) => setLibelle(e.target.value)} className={CHAMP} />
        </div>
        <div>
          <label className={ETIQUETTE}>TVA (%)</label>
          <input id="aj-tva" inputMode="decimal" value={tva} onChange={(e) => setTva(e.target.value)} className={CHAMP} />
        </div>
        <label className="flex items-end gap-2 pb-2 text-sm text-slate-700">
          <input type="checkbox" checked={rg} onChange={(e) => setRg(e.target.checked)} className="h-4 w-4 accent-brand-green" />
          Retenue de garantie 5 %
        </label>
        {type === "avoir" && (
          <>
            <div>
              <label className={ETIQUETTE}>Facture d&apos;origine (registre)</label>
              <select value={origineId} onChange={(e) => setOrigineId(e.target.value)} className={CHAMP}>
                <option value="">— Aucune / hors registre —</option>
                {facturesDuSite.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.numero} · {eur(Number(f.net_a_payer))}
                  </option>
                ))}
              </select>
            </div>
            {!origineId && (
              <div>
                <label className={ETIQUETTE}>N° de la facture d&apos;origine (hors registre)</label>
                <input value={origineNumero} onChange={(e) => setOrigineNumero(e.target.value)} placeholder="ex. F-26-123-401-06-30" className={CHAMP} />
              </div>
            )}
          </>
        )}
        <div className="sm:col-span-2">
          <label className={ETIQUETTE}>Observations</label>
          <input value={observations} onChange={(e) => setObservations(e.target.value)} className={CHAMP} />
        </div>
      </div>
      {ttc > 0 && (
        <p className="mt-3 rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-700">
          TTC {eur(ttc)}
          {retenue ? ` · retenue ${eur(retenue)}` : ""} · <span className="font-bold">net à payer {type === "avoir" ? "−" : ""}{eur(ttc - retenue)}</span>
        </p>
      )}
      {erreur && <p className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{erreur}</p>}
      <div className="mt-4 flex justify-end gap-2">
        <button onClick={onFermer} disabled={pending} className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50">
          Annuler
        </button>
        <button onClick={valider} disabled={pending} className="rounded-lg bg-brand-green px-4 py-2 text-sm font-semibold text-white hover:bg-brand-green-dark disabled:opacity-60">
          {pending ? "Enregistrement..." : type === "avoir" ? "Enregistrer l'avoir" : "Enregistrer la facture"}
        </button>
      </div>
    </Fenetre>
  );
}
