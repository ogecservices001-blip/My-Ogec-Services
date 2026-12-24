import { notFound } from "next/navigation";
import Link from "next/link";
import { LienDocument } from "@/components/visionneuse";
import { FileText } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { getCurrentProfile } from "@/lib/profile";
import { Tableur, type ColonneTableur } from "@/components/tableur";
import { PastilleFacture } from "@/components/pastille-facture";
import { FilAjouter } from "@/components/fil-extra-context";
import { Statuts, labelPole, sansMontant } from "@/lib/bi/constants";
import { montantMainDoeuvre, montantDeplacements, totalHT, eur, type Presta, type TauxSite } from "@/lib/bi/format";
import { chargerTarifRegieDefaut, tauxDuBi } from "@/lib/facturation/tarif-regie";
import { formaterDate } from "@/lib/format";
import type { Site } from "@/lib/types";

const COLONNES: ColonneTableur[] = [
  { titre: "Classement" },
  { titre: "Date intervention" },
  { titre: "Pôle" },
  { titre: "Équipement" },
  { titre: "Techniciens" },
  { titre: "Temps passé" },
  { titre: "Numéro" },
  { titre: "Montant", droite: true, largeur: "110px" },
];

/// Vue technicien : ni classement ni montant, le PDF (sans prix) à la place.
const COLONNES_TECHNICIEN: ColonneTableur[] = [...COLONNES.slice(1, -1), { titre: "", largeur: "90px" }];

const LABEL_CLASSEMENT: Record<string, string> = {
  facturer: "À facturer",
  reception_travaux: "Réception travaux",
  maintenance: "Maintenance",
};

const STATUTS_VALIDES_BI = [Statuts.valide, Statuts.pdfGenere, Statuts.pretEnvoi, Statuts.envoye];

export default async function BonInterventionClientPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const isAdmin = (await getCurrentProfile())?.role === "admin";
  const [{ data: site }, { data: bons }] = await Promise.all([
    supabase.from("sites_view").select("id, nom, site, hors_contrat, n_affaire, taux_horaire_regie, forfait_deplacement").eq("id", id).single(),
    supabase
      .from("bons_intervention")
      .select(
        "id, numero, pole, classement, equipement_nom, techniciens, temps_passe, date_intervention, devis_id, nombre_deplacements, prestas, interventions_supplementaires, taux_horaire_facture, forfait_deplacement_facture, facture_numero, facture_le",
      )
      .eq("site_id", id)
      .in("statut", STATUTS_VALIDES_BI)
      .order("date_intervention", { ascending: false }),
  ]);
  if (!site) notFound();
  const s = site as Site;
  const defaut = await chargerTarifRegieDefaut(supabase);

  const lignes = bons ?? [];

  function montant(b: (typeof lignes)[number]): number | null {
    if (sansMontant(b.pole, b.devis_id)) return null;
    const taux: TauxSite = tauxDuBi(b, s, defaut);
    const montantHeures = montantMainDoeuvre(b.temps_passe, taux) ?? 0;
    const montantDepl = montantDeplacements(b.nombre_deplacements, taux) ?? 0;
    const prestas = [
      ...(b.prestas as unknown as Presta[]),
      ...(b.interventions_supplementaires as unknown as { prestas: Presta[] }[]).flatMap((i) => i.prestas ?? []),
    ];
    return montantHeures + montantDepl + totalHT(prestas);
  }

  return (
    <div>
      <FilAjouter
        maillons={[
          { nom: s.nom, href: `/repertoire/clients/groupe/${encodeURIComponent(s.nom)}?horsContrat=${s.hors_contrat ? 1 : 0}` },
          { nom: s.site || "Site sans nom", href: `/repertoire/clients/${id}` },
          { nom: "Bon d'intervention" },
        ]}
      />
      <div className="mb-5">
        <h1 className="mb-1 text-2xl font-bold tracking-tight text-slate-900">Bon d&apos;intervention</h1>
        <p className="text-sm text-slate-500">{[s.nom, s.site].filter(Boolean).join(" — ")} — {lignes.length} bon(s)</p>
      </div>
      <Tableur
        colonnes={isAdmin ? COLONNES : COLONNES_TECHNICIEN}
        lignes={lignes.map((b) => [
          ...(isAdmin
            ? [
                <span key="classement" className="inline-flex flex-wrap items-center gap-1.5">
                  {LABEL_CLASSEMENT[b.classement ?? ""] ?? "À classer"}
                  <PastilleFacture numero={b.facture_numero} le={b.facture_le} />
                </span>,
              ]
            : []),
          formaterDate(b.date_intervention),
          labelPole(b.pole),
          b.equipement_nom,
          (b.techniciens as string[] | null)?.join(", ") ?? "",
          b.temps_passe,
          <Link key="numero" href={`/bi/${b.id}`} className="font-bold text-slate-900 hover:underline">
            {b.numero || "BI (brouillon)"}
          </Link>,
          isAdmin ? (
            montant(b) === null ? "—" : eur(montant(b) ?? 0)
          ) : (
            <LienDocument
              key="pdf"
              href={`/bi/${b.id}/pdf`} titre={b.numero || "Bon d'intervention"}
              className="inline-flex items-center gap-1.5 rounded-lg border border-violet-200 px-2.5 py-1 text-xs font-semibold text-violet-700 hover:bg-violet-50"
            >
              <FileText className="h-3.5 w-3.5" strokeWidth={2} />
              PDF
            </LienDocument>
          ),
        ])}
        valeurs={lignes.map((b) => [
          ...(isAdmin ? [LABEL_CLASSEMENT[b.classement ?? ""] ?? "À classer"] : []),
          formaterDate(b.date_intervention),
          labelPole(b.pole),
          b.equipement_nom,
          (b.techniciens as string[] | null)?.join(", ") ?? "",
          b.numero,
        ])}
        vide="Aucun bon d'intervention pour ce site"
      />
    </div>
  );
}
