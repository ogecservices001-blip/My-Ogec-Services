import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { requireAdmin } from "@/lib/auth";
import { genererPdfAvecPhotos } from "@/lib/bi/archive";
import type { Tables } from "@/lib/types";
import type { CorrectionInput } from "../actions";

/// Aperçu bureau avant validation : le BI en base, avec les corrections
/// en cours de l'écran de validation. Rien n'est écrit.
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const { id } = await params;

  let input: CorrectionInput;
  try {
    input = (await request.json()) as CorrectionInput;
  } catch {
    return NextResponse.json({ erreur: "Données invalides." }, { status: 400 });
  }

  const supabase = await createClient();
  const { data: bon, error } = await supabase.from("bons_intervention").select("*").eq("id", id).single();
  if (error || !bon) return NextResponse.json({ erreur: "Bon introuvable." }, { status: 404 });

  const visite = input.visite ?? null;
  const apercu = {
    ...bon,
    pole: input.pole,
    techniciens: input.techniciens,
    date_debut: input.date_debut,
    date_fin: input.date_fin,
    date_intervention: input.date_intervention,
    temps_passe: input.temps_passe,
    nombre_deplacements: input.nombre_deplacements,
    compte_rendu: input.compte_rendu,
    obs_tech: input.obs_tech,
    obs_bureau: input.obs_bureau.trim(),
    note_interne: input.note_interne,
    email: input.email,
    prestas: input.prestas,
    etat_equipement: input.etat_equipement,
    devis_objet: input.devis_objet ?? "",
    interventions_supplementaires: input.interventions_supplementaires,
    equipement_nom: input.equipement_nom,
    equipement_numero: input.equipement_numero,
    mois_facturation: input.mois_facturation,
    visite_numero: visite?.numero ?? null,
    visite_total: visite?.total ?? null,
    visite_annee: visite?.annee ?? null,
    autres_series: visite?.autres ?? [],
  } as unknown as Tables<"bons_intervention">;

  const pdfBytes = await genererPdfAvecPhotos(supabase, apercu);
  return new NextResponse(new Uint8Array(pdfBytes), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="Apercu-${bon.numero || "BI"}.pdf"`,
      "Cache-Control": "no-store",
    },
  });
}
