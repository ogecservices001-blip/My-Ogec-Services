import { redirect } from "next/navigation";
import { groupesPrevusDuPassage } from "@/lib/planning/repartition";
import { lireAutresSeries, type Serie } from "@/lib/planning/series-visite";
import { requireProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import type { TypeEquipement, ReferenceHoraire } from "@/lib/gmao/types";
import { chargerDepannagesEnCours, chargerDevisARealiser, chargerBrouillonBI } from "./actions";
import { BiWizardHorsLigne } from "./wizard-hors-ligne";
import { biDesInterventions, cleBi, creneauxDesInterventions, periodeIntervention, type HeureJourVisite } from "@/lib/planning/intervention";
import { accesComplet } from "@/lib/gmao/realisation";

/// Le bureau (admin) ne crée jamais de BI lui-même — il ne fait que
/// vérifier/valider ceux créés par les techniciens (page /bi).
export default async function NouveauBiPage({
  searchParams,
}: {
  searchParams: Promise<{
    pole?: string;
    devisId?: string;
    depannageId?: string;
    horsContrat?: string;
    brouillonId?: string;
    siteId?: string;
    creneauId?: string;
  }>;
}) {
  const profile = await requireProfile();
  if (profile.role === "admin") redirect("/");
  const { pole, devisId, depannageId, horsContrat, brouillonId, siteId, creneauId } = await searchParams;
  // Toujours ouvert avec un type, un devis, un dépannage ou un brouillon : seul, l'écran n'a pas d'usage.
  if (!pole && !devisId && !depannageId && !brouillonId) redirect("/");
  const supabase = await createClient();

  // L'entretien sous contrat part toujours d'un créneau du planning (Audit Heures).
  if (pole === "20" && !creneauId && !brouillonId) redirect("/planning/mon-planning");

  // Dépannage depuis le menu : on choisit d'abord le site (écran en pleine largeur).
  if (pole === "60" && !siteId && !depannageId && !brouillonId) {
    redirect(`/bi/depannage?horsContrat=${horsContrat === "1" ? 1 : 0}`);
  }

  const { data: equipeCreneau } = creneauId
    ? await supabase.from("creneau_techniciens").select("profiles(name)").eq("creneau_id", creneauId)
    : { data: [] };
  const techniciensCreneau = (equipeCreneau ?? []).flatMap((l) =>
    ((Array.isArray(l.profiles) ? l.profiles : l.profiles ? [l.profiles] : []) as { name: string }[]).map((p) => p.name),
  );

  let visiteCreneau: { numero: number; total: number; annee: number; autres: Serie[] } | null = null;
  let periodeCreneau: { debut: string; fin: string } | null = null;
  let heuresVisite: HeureJourVisite[] = [];
  let techniciensVisite: string[] = [];
  let creneauxVisite: string[] = [];
  if (creneauId && !brouillonId) {
    const { data: creneau } = await supabase
      .from("creneaux_planning")
      .select("id, site_id, devis_id, visite_numero, visite_total, visite_annee, autres_series, date")
      .eq("id", creneauId)
      .single();
    if (creneau) {
      if (creneau.visite_numero && creneau.visite_total && creneau.visite_annee && !creneau.devis_id) {
        visiteCreneau = {
          numero: creneau.visite_numero,
          total: creneau.visite_total,
          annee: creneau.visite_annee,
          autres: lireAutresSeries(creneau.autres_series),
        };
      }
      const groupe = await creneauxDesInterventions(supabase, [creneau]);
      const existant = (await biDesInterventions(supabase, groupe)).get(cleBi(creneau));
      if (existant) redirect(existant.statut === "brouillon" ? `/bi/nouveau?brouillonId=${existant.id}&creneauId=${creneauId}` : "/planning/mon-planning");
      const p = periodeIntervention(groupe, cleBi(creneau));
      const fr = (d: string) => d.split("-").reverse().join("/");
      if (p) periodeCreneau = { debut: fr(p.debut), fin: fr(p.fin) };
      const duBi = groupe.filter((c) => cleBi(c) === cleBi(creneau));
      if (visiteCreneau && duBi.length > 1) {
        creneauxVisite = duBi.map((c) => c.id);
        const { data: details } = await supabase
          .from("creneaux_planning")
          .select("id, date, heures_prevues, creneau_techniciens(profiles(name))")
          .in("id", creneauxVisite);
        const cumul = new Map<string, HeureJourVisite>();
        for (const d of details ?? []) {
          for (const l of (d.creneau_techniciens ?? []) as { profiles: { name: string } | { name: string }[] | null }[]) {
            for (const prof of Array.isArray(l.profiles) ? l.profiles : l.profiles ? [l.profiles] : []) {
              const k = `${d.date}|${prof.name}`;
              const deja = cumul.get(k);
              cumul.set(k, { date: d.date, technicien: prof.name, heures: (deja?.heures ?? 0) + Number(d.heures_prevues) });
            }
          }
        }
        heuresVisite = [...cumul.values()].sort((a, b) => a.date.localeCompare(b.date) || a.technicien.localeCompare(b.technicien, "fr"));
        techniciensVisite = [...new Set(heuresVisite.map((h) => h.technicien))];
      }
    }
  }

  const { data: groupesCreneaux } = creneauxVisite.length
    ? await supabase.from("creneaux_planning").select("groupes").in("id", creneauxVisite)
    : { data: [] as { groupes: string[] }[] };
  const groupesExplicites = [...new Set((groupesCreneaux ?? []).flatMap((c) => (c.groupes as string[] | null) ?? []))];
  const groupesPassage = creneauxVisite.length
    ? groupesExplicites.length
      ? groupesExplicites.sort((a, b) => a.localeCompare(b, "fr"))
      : [...new Set((await Promise.all(creneauxVisite.map((id) => groupesPrevusDuPassage(supabase, id)))).flat())].sort((a, b) => a.localeCompare(b, "fr"))
    : creneauId
      ? await groupesPrevusDuPassage(supabase, creneauId)
      : [];

  const [{ data: sites }, { data: techniciens }, { data: typesEquipement }, { data: references }, depannagesEnCours, devisARealiser, brouillon] =
    await Promise.all([
      supabase
        .from("sites_view")
        .select(
          "id, nom, site, n_affaire, hors_contrat, adresse, code_postal, commune, interlocuteur_site, tel_fixe_interlocuteur_site, portable_interlocuteur_site, courriel_interlocuteur_site, interlocuteur_site_2, tel_fixe_interlocuteur_site_2, portable_interlocuteur_site_2, courriel_interlocuteur_site_2, interlocuteur_site_3, tel_fixe_interlocuteur_site_3, portable_interlocuteur_site_3, courriel_interlocuteur_site_3, interlocuteur_site_4, tel_fixe_interlocuteur_site_4, portable_interlocuteur_site_4, courriel_interlocuteur_site_4",
        )
        .order("nom"),
      supabase.from("profiles").select("id, name").in("role", ["technicien", "en_attente"]).order("name"),
      supabase.from("types_equipement").select("*").order("nom"),
      supabase.from("references_horaires").select("*"),
      chargerDepannagesEnCours(),
      chargerDevisARealiser(),
      brouillonId ? chargerBrouillonBI(brouillonId) : Promise.resolve(null),
    ]);

  return (
    <BiWizardHorsLigne
      key={`${pole ?? ""}|${devisId ?? ""}|${depannageId ?? ""}|${horsContrat ?? ""}|${brouillonId ?? ""}|${siteId ?? ""}`}
      sites={sites ?? []}
      techniciensDisponibles={(techniciens ?? []).map((t) => t.name)}
      typesEquipement={(typesEquipement ?? []) as TypeEquipement[]}
      references={(references ?? []) as ReferenceHoraire[]}
      nomUtilisateur={profile.name}
      accesComplet={accesComplet(profile) || creneauxVisite.length > 0}
      depannagesEnCours={depannagesEnCours}
      devisARealiser={devisARealiser}
      brouillon={brouillon}
      techniciensCreneau={techniciensVisite.length ? techniciensVisite : techniciensCreneau}
      heuresVisite={heuresVisite}
      periodeCreneau={periodeCreneau}
      groupesPassage={groupesPassage}
      visiteCreneau={visiteCreneau}
    />
  );
}
