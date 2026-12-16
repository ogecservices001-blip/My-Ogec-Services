import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { joursOuvrablesDecomptes, regrouperPeriodes, type JourAbsence } from "@/lib/rh/absences-techniciens";
import { DeclarationForm } from "./declaration-form";
import { ListePeriodes } from "./liste-periodes";

export default async function AbsencesTechniciensPage({ searchParams }: { searchParams: Promise<{ annee?: string; tech?: string }> }) {
  await requireAdmin();
  const sp = await searchParams;
  const anneeCourante = new Date().getFullYear();
  const annee = sp.annee && /^\d{4}$/.test(sp.annee) ? Number(sp.annee) : anneeCourante;
  const tech = sp.tech ?? "";
  const supabase = await createClient();

  const [{ data: techniciens }, { data: motifs }, { data: feries }] = await Promise.all([
    supabase.from("profiles").select("id, name, qualite").in("role", ["technicien", "en_attente"]).order("name"),
    supabase.from("rh_motifs_absence").select("id, motif, ordre, poste_hors_client_id").order("ordre"),
    supabase.from("jours_feries").select("date").gte("date", `${annee - 1}-12-01`).lte("date", `${annee + 1}-01-31`),
  ]);
  const motifsAvecPoste = (motifs ?? []).filter((m) => m.poste_hors_client_id);
  const postes = motifsAvecPoste.map((m) => m.poste_hors_client_id as string);
  const libelleMotif = new Map(motifsAvecPoste.map((m) => [m.poste_hors_client_id as string, m.motif]));
  const nomTech = new Map((techniciens ?? []).map((t) => [t.id, t.name]));

  type CreneauAbsence = { id: string; date: string; poste_hors_client_id: string | null; heures_prevues: number; observations: string; creneau_techniciens: { technicien_id: string }[] | null };
  const creneaux: CreneauAbsence[] =
    postes.length > 0
      ? (((await supabase
          .from("creneaux_planning")
          .select("id, date, poste_hors_client_id, heures_prevues, observations, creneau_techniciens(technicien_id)")
          .in("poste_hors_client_id", postes)
          .eq("annule", false)
          .gte("date", `${annee}-01-01`)
          .lte("date", `${annee}-12-31`)
          .order("date")
          .limit(5000)).data ?? []) as CreneauAbsence[])
      : [];

  const parTechnicien = new Map<string, { nom: string; jours: JourAbsence[] }>();
  for (const c of creneaux) {
    for (const t of c.creneau_techniciens ?? []) {
      const nom = nomTech.get(t.technicien_id);
      if (!nom) continue;
      if (tech && t.technicien_id !== tech) continue;
      const entree = parTechnicien.get(t.technicien_id) ?? { nom, jours: [] as JourAbsence[] };
      entree.jours.push({
        creneauId: c.id,
        date: c.date,
        posteId: c.poste_hors_client_id as string,
        heures: Number(c.heures_prevues) || 0,
        observations: c.observations ?? "",
      });
      parTechnicien.set(t.technicien_id, entree);
    }
  }
  const setFeries = new Set((feries ?? []).map((f) => f.date));
  const periodes = regrouperPeriodes(parTechnicien, setFeries).map((p) => {
    const motif = libelleMotif.get(p.posteId) ?? "Absence";
    return { ...p, motif, decompte: motif === "Congés payés" ? joursOuvrablesDecomptes(p.debut, p.fin, setFeries) : null };
  });
  const totalCp = new Map<string, number>();
  for (const p of periodes) if (p.decompte !== null) totalCp.set(p.technicien, (totalCp.get(p.technicien) ?? 0) + p.decompte);
  const totaux = [...totalCp.entries()].sort((a, b) => a[0].localeCompare(b[0]));

  const annees = [anneeCourante - 1, anneeCourante, anneeCourante + 1];
  const lien = (a: number, t: string) => `/rh/absences?annee=${a}${t ? `&tech=${t}` : ""}`;
  const puce = (actif: boolean) =>
    `rounded-full px-3 py-1 text-xs font-semibold transition ${actif ? "bg-rose-600 text-white" : "bg-white text-slate-600 shadow-sm hover:bg-rose-50"}`;

  return (
    <div>
      <h1 className="mb-1 text-2xl font-bold tracking-tight text-slate-900">Déclaration des absences</h1>
      <p className="mb-4 text-sm text-slate-500">
        Techniciens et assistants. Chaque jour ouvré est posé dans le planning (week-ends et jours fériés sautés) et repris tel quel par le pointage.
      </p>

      <DeclarationForm
        techniciens={(techniciens ?? []).map((t) => ({ id: t.id, nom: t.name, qualite: t.qualite ?? "" }))}
        motifs={motifsAvecPoste.filter((m) => m.motif !== "Jour férié").map((m) => ({ id: m.id, motif: m.motif }))}
      />

      <div className="mt-6 mb-3 flex flex-wrap items-center gap-2">
        <h2 className="mr-2 text-lg font-bold text-slate-900">Absences déclarées</h2>
        {annees.map((a) => (
          <Link key={a} href={lien(a, tech)} className={puce(a === annee)}>
            {a}
          </Link>
        ))}
        <span className="mx-1 text-slate-300">|</span>
        <Link href={lien(annee, "")} className={puce(!tech)}>
          Tous
        </Link>
        {(techniciens ?? []).map((t) => (
          <Link key={t.id} href={lien(annee, t.id)} className={puce(tech === t.id)}>
            {t.name}
          </Link>
        ))}
      </div>

      {totaux.length > 0 && (
        <div className="mb-3 rounded-2xl bg-white p-4 shadow-sm">
          <p className="mb-2 text-sm font-bold text-slate-800">Congés payés décomptés en {annee} (jours ouvrables)</p>
          <div className="flex flex-wrap gap-2">
            {totaux.map(([nom, n]) => (
              <span key={nom} className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-1 text-sm text-rose-900">
                {nom} : <strong>{n.toLocaleString("fr-FR")} j</strong>
              </span>
            ))}
          </div>
        </div>
      )}

      <ListePeriodes periodes={periodes} />
    </div>
  );
}
