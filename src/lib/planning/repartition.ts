import type { SupabaseClient } from "@supabase/supabase-js";
import type { ChampsEnTeteEquipement, ReferenceHoraire } from "@/lib/gmao/types";
import { analyserReference } from "@/lib/gmao/suggestion-reference-horaire";
import { calculerHeuresVisite } from "@/lib/gmao/calcul-heures-visite";
import { cleIntervention } from "./intervention";
import { cleSerie, libelleSeries, memesSeries, seriesDe, trierSeries, type Serie } from "./series-visite";
import { groupeEntretien } from "@/lib/bi/constants";
import { messageErreur, signalerIncident } from "@/lib/incidents";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Client = SupabaseClient<any>;

export type GroupePassage = { nom: string; heures: number; equipements: number };

export type PassageVisite = {
  creneauId: string;
  date: string;
  capacite: number;
  fige: boolean;
  groupes: GroupePassage[];
  heures: number;
};

export type RepartitionVisite = {
  siteId: string;
  annee: number;
  /// « 1 de 2 », ou « 1 de 2 + 1 de 12 » quand plusieurs séries tombent ensemble.
  libelle: string;
  passages: PassageVisite[];
  heuresAFaire: number;
  capaciteTotale: number;
  equipementsFaits: number;
  restants: { equipements: number; heures: number };
};

type EquipementVisite = { id: string; groupe: string; heures: number; date: string; numero: number };

const isoVersFr = (iso: string) => iso.slice(0, 10).split("-").reverse().join("/");
const arrondi = (n: number) => Math.round(n * 100) / 100;
const triFr = (a: string, b: string) => a.localeCompare(b, "fr", { numeric: true });

type DonneesSite = {
  equipements: { id: string; groupe: string; champs: ChampsEnTeteEquipement; freq: number; reference: ReferenceHoraire | null }[];
};

async function chargerSite(supabase: Client, siteId: string): Promise<DonneesSite> {
  const [{ data: equipements }, { data: references }] = await Promise.all([
    supabase.from("equipements").select("id, groupe, champs_en_tete").eq("site_id", siteId).eq("hors_contrat", false),
    supabase.from("references_horaires").select("*"),
  ]);
  const parc = (equipements ?? []).map((e) => {
    const champs = (e.champs_en_tete ?? {}) as ChampsEnTeteEquipement;
    const brut = champs.freqEntretienAnnuelle;
    return {
      id: e.id as string,
      groupe: groupeEntretien((e.groupe as string) ?? ""),
      champs,
      freq: typeof brut === "string" ? parseInt(brut, 10) : NaN,
      reference: analyserReference(champs, (references ?? []) as ReferenceHoraire[]).reference,
    };
  });
  return { equipements: parc };
}

/// Répartition d'une visite (site, année, séries) entre ses passages : chaque
/// équipement ne compte que dans la série de sa fréquence. Groupes
/// entiers, dans l'ordre, jusqu'aux heures planifiées de chaque passage.
/// Un passage dont le BI est lancé est figé ; les équipements déjà faits
/// pour cette visite sont retirés.
export async function calculerRepartitionVisite(supabase: Client, siteId: string, annee: number, series: Serie[]): Promise<RepartitionVisite> {
  return (await repartir(supabase, siteId, annee, series)).repartition;
}

/// Date de passage de chaque équipement d'une intervention (id → date iso).
export async function datesPassageVisite(supabase: Client, siteId: string, annee: number, series: Serie[]): Promise<Map<string, string>> {
  const { affectations } = await repartir(supabase, siteId, annee, series);
  return new Map(affectations.flatMap((a) => a.ids.map((id) => [id, a.date] as const)));
}

async function repartir(
  supabase: Client,
  siteId: string,
  annee: number,
  series: Serie[],
  site?: DonneesSite,
): Promise<{ repartition: RepartitionVisite; affectations: { date: string; ids: string[] }[] }> {
  const donnees = site ?? (await chargerSite(supabase, siteId));
  const { data: duSite } = await supabase
    .from("creneaux_planning")
    .select("id, date, heure_debut, heures_prevues, visite_numero, visite_total, autres_series, groupes, creneau_techniciens(technicien_id)")
    .eq("site_id", siteId)
    .eq("visite_annee", annee)
    .eq("annule", false)
    .is("devis_id", null)
    .order("date")
    .order("heure_debut");
  const creneaux = (duSite ?? []).filter((c) => memesSeries(seriesDe(c), series));
  const ids = creneaux.map((c) => c.id as string);
  const { data: bons } = ids.length
    ? await supabase.from("bons_intervention").select("creneau_id").in("creneau_id", ids)
    : { data: [] as { creneau_id: string }[] };
  const figes = new Set((bons ?? []).map((b) => b.creneau_id as string));

  const concernes: EquipementVisite[] = [];
  for (const e of donnees.equipements) {
    if (!e.reference || !Number.isFinite(e.freq) || e.freq < 1) continue;
    const serie = series.find((s) => s.total === e.freq);
    if (!serie) continue;
    const h = calculerHeuresVisite(e.freq, serie.numero, e.reference);
    const heures = h ? (Number(h.heuresTech) || 0) + (Number(h.heuresAssistant) || 0) : 0;
    if (heures <= 0) continue;
    const date = typeof e.champs.dateIntervPrevue === "string" ? e.champs.dateIntervPrevue.trim() : "";
    concernes.push({ id: e.id, groupe: e.groupe, heures, date, numero: serie.numero });
  }
  const { data: faites } = concernes.length
    ? await supabase.from("visites_entretien").select("equipement_id, visite_numero").eq("annee", annee).in("equipement_id", concernes.map((e) => e.id))
    : { data: [] as { equipement_id: string; visite_numero: number }[] };
  const numeroParId = new Map(concernes.map((e) => [e.id, e.numero]));
  const faits = new Set((faites ?? []).filter((f) => numeroParId.get(f.equipement_id as string) === f.visite_numero).map((f) => f.equipement_id as string));
  let aFaire = concernes.filter((e) => !faits.has(e.id));

  const passages: (PassageVisite & { equipementIds: string[]; groupesImposes: string[] })[] = creneaux.map((c) => {
    const nb = Math.max(1, ((c.creneau_techniciens as unknown[] | null) ?? []).length);
    return {
      creneauId: c.id as string,
      date: c.date as string,
      capacite: arrondi(Number(c.heures_prevues) * nb),
      fige: figes.has(c.id as string),
      groupes: [],
      heures: 0,
      equipementIds: [],
      groupesImposes: (c.groupes as string[] | null) ?? [],
    };
  });

  const ajouter = (p: (typeof passages)[number], eqs: EquipementVisite[]) => {
    for (const e of eqs) {
      p.equipementIds.push(e.id);
      p.heures += e.heures;
      const g = p.groupes.find((x) => x.nom === e.groupe);
      if (g) {
        g.heures += e.heures;
        g.equipements += 1;
      } else p.groupes.push({ nom: e.groupe, heures: e.heures, equipements: 1 });
    }
  };

  for (const p of passages.filter((x) => x.fige)) {
    const dateFr = isoVersFr(p.date);
    const lies = aFaire.filter((e) => e.date === dateFr);
    ajouter(p, lies);
    aFaire = aFaire.filter((e) => e.date !== dateFr);
  }

  const imposes = passages.filter((x) => !x.fige && x.groupesImposes.length > 0);
  for (const nom of [...new Set(imposes.flatMap((p) => p.groupesImposes))].sort(triFr)) {
    const cibles = imposes.filter((p) => p.groupesImposes.includes(nom));
    const eqs = aFaire.filter((e) => e.groupe === nom).sort((a, b) => triFr(a.id, b.id));
    let i = 0;
    for (const e of eqs) {
      if (i < cibles.length - 1 && cibles[i].heures > 0 && cibles[i].heures + e.heures > cibles[i].capacite + 0.01) i += 1;
      ajouter(cibles[i], [e]);
    }
    aFaire = aFaire.filter((e) => e.groupe !== nom);
  }

  const libres = passages.filter((x) => !x.fige && x.groupesImposes.length === 0);
  const parGroupe = new Map<string, EquipementVisite[]>();
  for (const e of aFaire) parGroupe.set(e.groupe, [...(parGroupe.get(e.groupe) ?? []), e]);
  const groupes = [...parGroupe.entries()].sort((a, b) => triFr(a[0], b[0]));

  let restants: EquipementVisite[] = [];
  if (libres.length === 0) restants = aFaire;
  else {
    let i = 0;
    for (const [, eqs] of groupes) {
      const heuresGroupe = eqs.reduce((t, e) => t + e.heures, 0);
      const p = libres[i];
      const dernier = i === libres.length - 1;
      if (!dernier && p.heures > 0 && p.heures + heuresGroupe > p.capacite + 0.01) i += 1;
      const cible = libres[i];
      if (i < libres.length - 1 && heuresGroupe > cible.capacite + 0.01) {
        for (const e of eqs.sort((a, b) => triFr(a.id, b.id))) {
          if (i < libres.length - 1 && libres[i].heures > 0 && libres[i].heures + e.heures > libres[i].capacite + 0.01) i += 1;
          ajouter(libres[i], [e]);
        }
      } else ajouter(cible, eqs);
    }
  }

  for (const p of passages) {
    p.heures = arrondi(p.heures);
    for (const g of p.groupes) g.heures = arrondi(g.heures);
  }
  const repartition: RepartitionVisite = {
    siteId,
    annee,
    libelle: libelleSeries(series),
    passages: passages.map((p) => ({ creneauId: p.creneauId, date: p.date, capacite: p.capacite, fige: p.fige, groupes: p.groupes, heures: p.heures })),
    heuresAFaire: arrondi(concernes.filter((e) => !faits.has(e.id)).reduce((t, e) => t + e.heures, 0)),
    capaciteTotale: arrondi(passages.reduce((t, p) => t + p.capacite, 0)),
    equipementsFaits: faits.size,
    restants: { equipements: restants.length, heures: arrondi(restants.reduce((t, e) => t + e.heures, 0)) },
  };
  return { repartition, affectations: passages.map((p) => ({ date: p.date, ids: p.equipementIds })) };
}

/// Recalcule la « Date interv. prévue » de tous les équipements d'un site :
/// la plus proche date de passage où chacun est prévu, sur les visites
/// planifiées à partir de l'année en cours. Ne bloque jamais l'appelant.
export async function majDatesInterventionSite(supabase: Client, siteId: string | null | undefined): Promise<void> {
  if (!siteId) return;
  try {
    const anneeCourante = Number(new Intl.DateTimeFormat("en-CA", { timeZone: "Indian/Reunion" }).format(new Date()).slice(0, 4));
    const { data: creneaux } = await supabase
      .from("creneaux_planning")
      .select("visite_annee, visite_numero, visite_total, autres_series")
      .eq("site_id", siteId)
      .eq("annule", false)
      .is("devis_id", null)
      .gte("visite_annee", anneeCourante)
      .not("visite_numero", "is", null);
    const visites = new Map<string, { annee: number; series: Serie[] }>();
    for (const c of creneaux ?? []) {
      const series = seriesDe(c);
      visites.set(`${c.visite_annee}#${trierSeries(series).map(cleSerie).join()}`, { annee: c.visite_annee as number, series });
    }
    const donnees = await chargerSite(supabase, siteId);
    const prevue = new Map<string, string>();
    for (const { annee, series } of visites.values()) {
      const { affectations } = await repartir(supabase, siteId, annee, series, donnees);
      for (const a of affectations) for (const id of a.ids) if (!prevue.has(id) || a.date < prevue.get(id)!) prevue.set(id, a.date);
    }
    const aMettreAJour = donnees.equipements.flatMap((e) => {
      const actuelle = typeof e.champs.dateIntervPrevue === "string" ? e.champs.dateIntervPrevue : "";
      const nouvelle = prevue.has(e.id) ? isoVersFr(prevue.get(e.id)!) : "";
      return actuelle === nouvelle ? [] : [{ id: e.id, champs: { ...e.champs, dateIntervPrevue: nouvelle } }];
    });
    for (let i = 0; i < aMettreAJour.length; i += 10) {
      const resultats = await Promise.all(
        aMettreAJour.slice(i, i + 10).map((e) => supabase.from("equipements").update({ champs_en_tete: e.champs }).eq("id", e.id)),
      );
      const echec = resultats.find((r) => r.error);
      if (echec?.error) throw new Error(echec.error.message);
    }
  } catch (e) {
    await signalerIncident({
      source: "repartition",
      titre: "Répartition des équipements par passage non mise à jour",
      detail: messageErreur(e),
      lien: "/planning",
    });
  }
}

/// Équipements prévus pour le passage d'un créneau : ceux dont la Date
/// interv. prévue tombe sur un jour du passage (créneaux de la même visite
/// à 7 jours d'écart au plus les uns des autres).
export async function equipementsPrevusDuPassage(
  supabase: Client,
  creneauId: string,
): Promise<{ siteId: string; date: string; equipements: { id: string; groupe: string; ceJour: boolean }[] } | null> {
  const { data: c } = await supabase
    .from("creneaux_planning")
    .select("id, site_id, visite_annee, visite_numero, visite_total, devis_id, date, groupes")
    .eq("id", creneauId)
    .single();
  if (!c?.site_id || c.devis_id || !c.visite_annee || !c.visite_numero) return null;
  const { data: visite } = await supabase
    .from("creneaux_planning")
    .select("id, date, site_id, devis_id, visite_annee, visite_numero, visite_total")
    .eq("site_id", c.site_id)
    .eq("visite_annee", c.visite_annee)
    .eq("annule", false)
    .is("devis_id", null)
    .order("date");
  const dates = [...new Set((visite ?? []).filter((v) => cleIntervention(v) === cleIntervention(c)).map((v) => v.date as string))].sort();
  const jour = (iso: string) => Date.parse(`${iso}T00:00:00Z`) / 86_400_000;
  const passages: string[][] = [];
  for (const d of dates) {
    const dernier = passages[passages.length - 1];
    if (dernier && jour(d) - jour(dernier[dernier.length - 1]) <= 7) dernier.push(d);
    else passages.push([d]);
  }
  const duPassage = new Set((passages.find((p) => p.includes(c.date as string)) ?? [c.date as string]).map(isoVersFr));
  const { data: equipements } = await supabase.from("equipements").select("id, groupe, champs_en_tete").eq("site_id", c.site_id).eq("hors_contrat", false);
  const prevus = (equipements ?? []).filter((e) => {
    const imposes = (c.groupes as string[] | null) ?? [];
    if (imposes.length > 0 && !imposes.includes(groupeEntretien((e.groupe as string) ?? ""))) return false;
    const d = (e.champs_en_tete as ChampsEnTeteEquipement | null)?.dateIntervPrevue;
    return typeof d === "string" && duPassage.has(d.trim());
  });
  return {
    siteId: c.site_id as string,
    date: c.date as string,
    equipements: prevus.map((e) => ({
      id: e.id as string,
      groupe: groupeEntretien((e.groupe as string) ?? ""),
      ceJour: String((e.champs_en_tete as ChampsEnTeteEquipement).dateIntervPrevue).trim() === isoVersFr(c.date as string),
    })),
  };
}

export async function groupesPrevusDuPassage(supabase: Client, creneauId: string): Promise<string[]> {
  const { data: c } = await supabase.from("creneaux_planning").select("groupes, devis_id").eq("id", creneauId).single();
  if (c?.groupes?.length && !c.devis_id) return [...(c.groupes as string[])].sort(triFr);
  const passage = await equipementsPrevusDuPassage(supabase, creneauId);
  return [...new Set((passage?.equipements ?? []).map((e) => e.groupe))].sort(triFr);
}
