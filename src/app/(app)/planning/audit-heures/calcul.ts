import type { SupabaseClient } from "@supabase/supabase-js";
import type { Site } from "@/lib/types";
import { extraireNumero } from "@/lib/gmao/equipement-import";
import { dureeEnHeures } from "@/lib/bi/format";
import { Statuts, Poles } from "@/lib/bi/constants";
import { analyserReference } from "@/lib/gmao/suggestion-reference-horaire";
import { heuresCumulAnnee } from "@/lib/gmao/calcul-heures-visite";
import type { Equipement, ReferenceHoraire } from "@/lib/gmao/types";
import { recupererToutesLesLignes } from "@/lib/supabase/pagination";

type CreneauAudit = {
  id: string;
  site_id: string;
  date: string;
  heures_prevues: number;
  visite_numero: number | null;
  visite_annee: number | null;
  creneau_techniciens: { technicien_id: string }[] | null;
};
type BonAudit = {
  site_id: string | null;
  temps_passe: string;
  statut: string;
  pole: string;
  creneau_id: string | null;
  visite_annee: number | null;
  date_intervention: string;
};

export const aujourdhuiReunion = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Indian/Reunion" }).format(new Date());
export const anneeEnCours = () => Number(aujourdhuiReunion().slice(0, 4));

const anneeCreneau = (c: { visite_annee: number | null; date: string }) => c.visite_annee ?? Number(c.date.slice(0, 4));
function anneeBon(b: BonAudit): number | null {
  if (b.visite_annee) return b.visite_annee;
  const fr = /(\d{2})\/(\d{2})\/(\d{4})/.exec(b.date_intervention ?? "");
  if (fr) return Number(fr[3]);
  const iso = /^(\d{4})-/.exec(b.date_intervention ?? "");
  return iso ? Number(iso[1]) : null;
}

export type LigneAuditHeures = {
  id: string;
  numero: string;
  clientNom: string;
  clientSite: string;
  progTech: number;
  progAssistant: number;
  realTech: number;
  realAssistant: number;
  programmeesTech: number;
  contratTech: number;
  contratAssistant: number;
  executionTech: number;
  executionAssistant: number;
  numClient: number;
  numSite: number;
};

const STATUTS_VALIDES = new Set<string>([Statuts.valide, Statuts.pdfGenere, Statuts.pretEnvoi, Statuts.envoye]);

function parseHeures(v: string): number {
  const n = parseFloat(v.trim().replace(",", "."));
  return Number.isFinite(n) ? n : 0;
}

/// Calcule l'audit heures pour tous les sites sous contrat — partagé
/// par la page et l'export, pour ne jamais faire diverger les deux.
///
/// "À programmer" = Total dû au contrat − Déjà réalisées − Programmées.
/// Les heures de contrat ne couvrent QUE l'entretien sous contrat — un
/// dépannage ou une prestation sur devis se facturent à part, même
/// réalisés sur ce site, et ne doivent jamais grignoter ce quota :
/// créneaux avec devis_id (prestation ponctuelle) exclus, BI filtrés
/// au seul pôle Entretien sous contrat.
/// "Déjà réalisées" cumule : les créneaux de planning dont la date est
/// passée (réputés faits), + les heures des BI déjà validés — ces deux
/// sources peuvent en théorie se recouper (un créneau passé ET son BI
/// validé compteraient deux fois) tant qu'aucun lien direct créneau↔BI
/// n'existe ; acceptable tant que l'écart observé reste marginal.
/// "Programmées" = créneaux de planning à venir (pas encore réalisés).
/// Les créneaux ne distinguent pas Tech/Assistant : tout compte en
/// Tech, "Assistant" reste donc uniquement alimenté par le contrat.
///
/// "Heure exécution" = heures Tech/Assistant par an que le parc
/// d'équipements du site exige réellement, recalculées équipement par
/// équipement depuis le catalogue Référentiel Heures + leur Fréquence
/// entretien annuelle (même calcul que le rapport d'import GMAO) — à
/// comparer au "Total dû au contrat" pour repérer un écart entre ce
/// qui est vendu et ce que le parc demande techniquement. Fiable
/// seulement pour les sites dont le parc GMAO est à jour.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function calculerLignesAuditHeures(supabase: SupabaseClient<any>, annee: number = anneeEnCours()): Promise<LigneAuditHeures[]> {
  const { data: sitesData } = await supabase.from("sites_view").select("*").eq("hors_contrat", false);
  const sites = (sitesData ?? []) as Site[];
  const siteIds = sites.map((s) => s.id);

  const aujourdhui = aujourdhuiReunion();

  const [creneaux, bons, equipements, { data: references }] = await Promise.all([
    recupererToutesLesLignes<CreneauAudit>((debut, fin) =>
      supabase
        .from("creneaux_planning")
        .select("id, site_id, date, heures_prevues, visite_numero, visite_annee, creneau_techniciens(technicien_id)")
        .in("site_id", siteIds)
        .eq("annule", false)
        .not("site_id", "is", null)
        .is("devis_id", null)
        .order("id")
        .range(debut, fin),
    ),
    recupererToutesLesLignes<BonAudit>((debut, fin) =>
      supabase
        .from("bons_intervention")
        .select("site_id, temps_passe, statut, pole, creneau_id, visite_annee, date_intervention")
        .in("site_id", siteIds)
        .order("id")
        .range(debut, fin),
    ),
    recupererToutesLesLignes<Pick<Equipement, "site_id" | "champs_en_tete">>((debut, fin) =>
      supabase
        .from("equipements")
        .select("site_id, champs_en_tete")
        .in("site_id", siteIds)
        .eq("hors_contrat", false)
        .order("id")
        .range(debut, fin),
    ),
    supabase.from("references_horaires").select("*"),
  ]);

  // Un créneau dont le BI (lancé depuis le planning) est validé n'est plus
  // compté : ses heures réelles sont déjà dans le BI. La même visite posée
  // sur plusieurs jours est couverte en entier.
  const creneauParId = new Map(creneaux.map((c) => [c.id, c]));
  const cleVisite = (c: { id: string; site_id: string | null; visite_numero: number | null; visite_annee: number | null }) =>
    c.visite_numero && c.visite_annee ? `${c.site_id}|${c.visite_annee}|${c.visite_numero}` : `creneau|${c.id}`;
  const couverts = new Set<string>();
  for (const b of bons) {
    if (!b.creneau_id || !STATUTS_VALIDES.has(b.statut) || b.pole !== Poles.entretienSousContrat) continue;
    const c = creneauParId.get(b.creneau_id);
    if (c) couverts.add(cleVisite(c));
  }

  const programmeesParSite = new Map<string, number>();
  const realiseesParSite = new Map<string, number>();
  for (const c of creneaux) {
    if (anneeCreneau(c) !== annee) continue;
    if (couverts.has(cleVisite(c))) continue;
    // heures_prevues est la durée du créneau PAR technicien (sert au
    // quota journalier 7.5h/5h côté Planning) — un créneau à 2
    // techniciens livre deux fois ces heures au client, pas une seule.
    const nbTechniciens = Math.max(1, (c.creneau_techniciens as unknown[] | null)?.length ?? 1);
    const heures = Number(c.heures_prevues) * nbTechniciens;
    const cible = c.date < aujourdhui ? realiseesParSite : programmeesParSite;
    cible.set(c.site_id, (cible.get(c.site_id) ?? 0) + heures);
  }
  for (const b of bons) {
    if (!b.site_id || !STATUTS_VALIDES.has(b.statut) || b.pole !== Poles.entretienSousContrat) continue;
    if (anneeBon(b) !== annee) continue;
    const heures = dureeEnHeures(b.temps_passe) ?? 0;
    realiseesParSite.set(b.site_id, (realiseesParSite.get(b.site_id) ?? 0) + heures);
  }

  const executionTechParSite = new Map<string, number>();
  const executionAssistantParSite = new Map<string, number>();
  for (const e of equipements) {
    const champs = e.champs_en_tete;
    const resultat = analyserReference(champs, (references ?? []) as ReferenceHoraire[]);
    if (!resultat.reference) continue;
    const freqBrut = champs.freqEntretienAnnuelle;
    const freq = typeof freqBrut === "string" ? parseInt(freqBrut, 10) : NaN;
    if (!Number.isFinite(freq) || freq <= 0) continue;
    const cumul = heuresCumulAnnee(freq, resultat.reference);
    if (!cumul) continue;
    executionTechParSite.set(e.site_id, (executionTechParSite.get(e.site_id) ?? 0) + cumul.heuresTech);
    executionAssistantParSite.set(e.site_id, (executionAssistantParSite.get(e.site_id) ?? 0) + cumul.heuresAssistant);
  }

  return sites
    .map((s) => {
      const parts = s.n_affaire.split("-");
      const numClient = extraireNumero(parts[0] ?? "") ?? Number.MAX_SAFE_INTEGER;
      const numSite = extraireNumero(parts.slice(1).join("-") ?? "") ?? Number.MAX_SAFE_INTEGER;

      const contratTech = parseHeures(s.nb_heures_vendues);
      const contratAssistant = parseHeures(s.nb_heures_vendues_assistant);
      const programmeesTech = programmeesParSite.get(s.id) ?? 0;
      const realTech = realiseesParSite.get(s.id) ?? 0;

      return {
        id: s.id,
        numero: s.n_affaire,
        clientNom: s.nom,
        clientSite: s.site,
        progTech: Math.max(0, contratTech - realTech - programmeesTech),
        progAssistant: contratAssistant,
        realTech,
        realAssistant: 0,
        programmeesTech,
        contratTech,
        contratAssistant,
        executionTech: executionTechParSite.get(s.id) ?? 0,
        executionAssistant: executionAssistantParSite.get(s.id) ?? 0,
        numClient,
        numSite,
      };
    })
    .sort((a, b) => a.numClient - b.numClient || a.numSite - b.numSite);
}
