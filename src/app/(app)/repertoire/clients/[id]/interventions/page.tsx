import { notFound } from "next/navigation";
import Link from "next/link";
import type { ReactNode } from "react";
import { createClient } from "@/lib/supabase/server";
import { requireAdmin } from "@/lib/auth";
import { Tableur, type ColonneTableur } from "@/components/tableur";
import { FilAjouter } from "@/components/fil-extra-context";
import { formaterDate, isoDepuisDateSaisie } from "@/lib/format";
import { labelPole } from "@/lib/bi/constants";
import { aujourdhuiReunion } from "@/lib/devis/suivi-commercial";

const COLONNES: ColonneTableur[] = [
  { titre: "Date", largeur: "110px" },
  { titre: "Heure", largeur: "70px" },
  { titre: "Type" },
  { titre: "Techniciens" },
  { titre: "Heures prévues", droite: true, largeur: "110px" },
  { titre: "Accord client" },
  { titre: "BI" },
];

const LIBELLE_ACCORD: Record<string, string> = {
  attente: "En attente client",
  valide: "Validé client",
  autre_date: "Autre date proposée",
  a_traiter: "Autre date proposée",
  a_reproposer: "À reproposer",
};

const COULEUR_ACCORD: Record<string, string> = {
  attente: "bg-orange-100 text-orange-700",
  valide: "bg-green-100 text-green-700",
  autre_date: "bg-blue-100 text-blue-700",
  a_traiter: "bg-blue-100 text-blue-700",
  a_reproposer: "bg-red-100 text-red-700",
};

type Ligne = {
  cle: string;
  date: string;
  heure: string;
  type: string;
  techniciens: string;
  heures: number | null;
  accord: string;
  bis: { id: string; numero: string; brouillon: boolean }[];
};

function isoDepuisFr(valeur: string | null | undefined): string {
  const v = (valeur ?? "").trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(v)) return v.slice(0, 10);
  return isoDepuisDateSaisie(v);
}

function nombreFr(n: number): string {
  return n.toLocaleString("fr-FR", { maximumFractionDigits: 2 });
}

export default async function InterventionsSitePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ annee?: string }>;
}) {
  await requireAdmin();
  const { id } = await params;
  const { annee } = await searchParams;
  const supabase = await createClient();

  const [{ data: site }, { data: creneaux }, { data: bons }, { data: demandesDep }, { data: validations }, { data: profils }] = await Promise.all([
    supabase.from("sites_view").select("id, nom, site, hors_contrat").eq("id", id).single(),
    supabase
      .from("creneaux_planning")
      .select("id, date, heure_debut, heures_prevues, devis_id, visite_numero, visite_total, observations, creneau_techniciens(technicien_id)")
      .eq("site_id", id)
      .eq("annule", false),
    supabase
      .from("bons_intervention")
      .select("id, numero, statut, pole, creneau_id, depannage_id, date_intervention, date_debut, techniciens, equipement_nom")
      .eq("site_id", id),
    supabase
      .from("demandes_depannage")
      .select("id, numero, date_intervention_prevue, intervenant_id, bon_intervention_id, equipement_nom, statut")
      .eq("site_id", id)
      .not("date_intervention_prevue", "is", null),
    supabase.from("demandes_validation_client").select("creneau_ids, statut, envoye_le").eq("site_id", id).neq("statut", "remplacee"),
    supabase.from("profiles").select("id, name"),
  ]);
  if (!site) notFound();

  const nomProfil = new Map((profils ?? []).map((p) => [p.id, p.name]));
  const devisIds = [...new Set((creneaux ?? []).map((c) => c.devis_id).filter((x): x is string => Boolean(x)))];
  const { data: devis } = devisIds.length > 0 ? await supabase.from("devis").select("id, numero").in("id", devisIds) : { data: [] };
  const numeroDevis = new Map((devis ?? []).map((d) => [d.id, d.numero]));

  const accordParCreneau = new Map<string, { statut: string; envoye: string }>();
  for (const v of validations ?? []) {
    for (const cid of v.creneau_ids ?? []) {
      const actuel = accordParCreneau.get(cid);
      if (!actuel || (v.envoye_le ?? "") > actuel.envoye) accordParCreneau.set(cid, { statut: v.statut, envoye: v.envoye_le ?? "" });
    }
  }

  const tousBons = bons ?? [];
  const biDe = (b: (typeof tousBons)[number]) => ({ id: b.id, numero: b.numero || "BI en cours", brouillon: b.statut === "brouillon" });
  const lignes: Ligne[] = [];
  const bonsRattaches = new Set<string>();

  for (const c of creneaux ?? []) {
    const lies = tousBons.filter((b) => b.creneau_id === c.id);
    lies.forEach((b) => bonsRattaches.add(b.id));
    const type = c.devis_id
      ? `Devis ${numeroDevis.get(c.devis_id) ?? ""}`.trim()
      : c.visite_numero
        ? `Entretien – visite ${c.visite_numero}${c.visite_total ? `/${c.visite_total}` : ""}`
        : c.observations?.trim() || "Intervention planifiée";
    const accord = accordParCreneau.get(c.id)?.statut ?? "";
    lignes.push({
      cle: `c-${c.id}`,
      date: c.date,
      heure: c.heure_debut ? c.heure_debut.slice(0, 5) : "",
      type,
      techniciens: ((c.creneau_techniciens as { technicien_id: string }[] | null) ?? [])
        .map((t) => nomProfil.get(t.technicien_id) ?? "")
        .filter(Boolean)
        .join(", "),
      heures: Number(c.heures_prevues) || null,
      accord,
      bis: lies.map(biDe),
    });
  }

  for (const d of demandesDep ?? []) {
    const lies = tousBons.filter((b) => b.id === d.bon_intervention_id || b.depannage_id === d.id);
    lies.forEach((b) => bonsRattaches.add(b.id));
    lignes.push({
      cle: `d-${d.id}`,
      date: isoDepuisFr(d.date_intervention_prevue),
      heure: "",
      type: `Dépannage ${d.numero}${d.equipement_nom ? ` — ${d.equipement_nom}` : ""}`,
      techniciens: d.intervenant_id ? (nomProfil.get(d.intervenant_id) ?? "") : "",
      heures: null,
      accord: "",
      bis: lies.map(biDe),
    });
  }

  for (const b of tousBons) {
    if (bonsRattaches.has(b.id) || b.statut === "brouillon") continue;
    lignes.push({
      cle: `b-${b.id}`,
      date: isoDepuisFr(b.date_intervention || b.date_debut),
      heure: "",
      type: `${labelPole(b.pole)}${b.equipement_nom ? ` — ${b.equipement_nom}` : ""}`,
      techniciens: ((b.techniciens as string[] | null) ?? []).join(", "),
      heures: null,
      accord: "",
      bis: [biDe(b)],
    });
  }

  const aujourdhui = aujourdhuiReunion();
  const annees = [...new Set(lignes.map((l) => l.date.slice(0, 4)).filter(Boolean))].sort().reverse();
  const anneeChoisie = annee && annees.includes(annee) ? annee : "";
  const dansAnnee = (l: Ligne) => !anneeChoisie || l.date.startsWith(anneeChoisie);
  const aVenir = lignes.filter((l) => l.date >= aujourdhui && dansAnnee(l)).sort((a, b) => (a.date + a.heure).localeCompare(b.date + b.heure));
  const passees = lignes.filter((l) => (!l.date || l.date < aujourdhui) && dansAnnee(l)).sort((a, b) => (b.date + b.heure).localeCompare(a.date + a.heure));

  function celluleBi(l: Ligne, passe: boolean): ReactNode {
    if (l.bis.length === 0) {
      return passe ? <span className="rounded-full bg-orange-100 px-2 py-0.5 text-xs font-semibold text-orange-700">BI non fait</span> : "—";
    }
    return (
      <span className="flex flex-wrap gap-x-2">
        {l.bis.map((b) => (
          <Link key={b.id} href={`/bi/${b.id}`} className={`font-semibold hover:underline ${b.brouillon ? "text-amber-700" : "text-blue-700"}`}>
            {b.numero}
            {b.brouillon ? " (en cours)" : ""}
          </Link>
        ))}
      </span>
    );
  }

  function tableau(liste: Ligne[], passe: boolean, vide: string) {
    return (
      <Tableur
        colonnes={COLONNES}
        lignes={liste.map((l) => [
          formaterDate(l.date),
          l.heure,
          l.type,
          l.techniciens,
          l.heures !== null ? `${nombreFr(l.heures)} h` : "",
          l.accord ? (
            <span key="accord" className={`rounded-full px-2 py-0.5 text-xs font-semibold ${COULEUR_ACCORD[l.accord] ?? "bg-slate-100 text-slate-600"}`}>
              {LIBELLE_ACCORD[l.accord] ?? l.accord}
            </span>
          ) : (
            ""
          ),
          celluleBi(l, passe),
        ])}
        valeurs={liste.map((l) => [
          formaterDate(l.date),
          l.heure,
          l.type,
          l.techniciens,
          l.heures,
          LIBELLE_ACCORD[l.accord] ?? "",
          l.bis.length > 0 ? l.bis.map((b) => b.numero).join(", ") : passe ? "BI non fait" : "",
        ])}
        vide={vide}
      />
    );
  }

  const base = `/repertoire/clients/${id}/interventions`;

  return (
    <div>
      <FilAjouter
        maillons={[
          { nom: site.nom, href: `/repertoire/clients/groupe/${encodeURIComponent(site.nom)}?horsContrat=${site.hors_contrat ? 1 : 0}` },
          { nom: site.site || "Site sans nom", href: `/repertoire/clients/${id}` },
          { nom: "Interventions" },
        ]}
      />
      <div className="mb-5">
        <h1 className="mb-1 text-2xl font-bold tracking-tight text-slate-900">Interventions</h1>
        <p className="text-sm text-slate-500">{[site.nom, site.site].filter(Boolean).join(" — ")}</p>
      </div>

      {annees.length > 0 && (
        <div className="mb-5 flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold text-slate-500">Année :</span>
          {[{ cle: "", libelle: "Toutes" }, ...annees.map((a) => ({ cle: a, libelle: a }))].map((a) => (
            <Link
              key={a.cle || "toutes"}
              href={a.cle ? `${base}?annee=${a.cle}` : base}
              className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                anneeChoisie === a.cle ? "bg-brand-green text-white" : "bg-white text-slate-600 shadow-sm hover:bg-slate-50"
              }`}
            >
              {a.libelle}
            </Link>
          ))}
        </div>
      )}

      <h2 className="mb-2 text-lg font-bold text-blue-700">À venir ({aVenir.length})</h2>
      <div className="mb-8">{tableau(aVenir, false, "Aucune intervention prévue pour ce site")}</div>

      <h2 className="mb-2 text-lg font-bold text-slate-800">Passées ({passees.length})</h2>
      {tableau(passees, true, "Aucune intervention passée pour ce site")}
    </div>
  );
}
