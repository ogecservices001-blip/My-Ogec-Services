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
  { titre: "Site" },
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

export default async function BonInterventionGroupeClientPage({
  params,
  searchParams,
}: {
  params: Promise<{ nom: string }>;
  searchParams: Promise<{ horsContrat?: string }>;
}) {
  const { nom } = await params;
  const nomDecode = decodeURIComponent(nom);
  const { horsContrat: horsContratParam } = await searchParams;
  const horsContrat = horsContratParam === "1";

  const supabase = await createClient();
  const isAdmin = (await getCurrentProfile())?.role === "admin";
  const { data: sitesData } = await supabase
    .from("sites_view")
    .select("id, site, n_affaire, taux_horaire_regie, forfait_deplacement")
    .eq("nom", nomDecode)
    .eq("hors_contrat", horsContrat);
  const sites = (sitesData ?? []) as (Pick<Site, "id" | "site"> & { n_affaire: string; taux_horaire_regie: string; forfait_deplacement: string })[];
  const siteIds = sites.map((s) => s.id);
  const siteParId = new Map(sites.map((s) => [s.id, s]));

  const { data: bonsData } =
    siteIds.length > 0
      ? await supabase
          .from("bons_intervention")
          .select(
            "id, numero, pole, classement, equipement_nom, techniciens, temps_passe, date_intervention, devis_id, nombre_deplacements, prestas, interventions_supplementaires, site_id, taux_horaire_facture, forfait_deplacement_facture, facture_numero, facture_le",
          )
          .in("site_id", siteIds)
          .in("statut", STATUTS_VALIDES_BI)
          .order("date_intervention", { ascending: false })
      : { data: [] };
  const lignes = bonsData ?? [];
  const defaut = await chargerTarifRegieDefaut(supabase);


  function montant(b: (typeof lignes)[number]): number | null {
    const taux: TauxSite = tauxDuBi(b, b.site_id ? siteParId.get(b.site_id) : null, defaut);
    if (sansMontant(b.pole, b.devis_id)) return null;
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
      <FilAjouter maillons={[{ nom: nomDecode, href: `/repertoire/clients/groupe/${nom}?horsContrat=${horsContrat ? 1 : 0}` }, { nom: "Bon d'intervention" }]} />
      <div className="mb-5">
        <h1 className="mb-1 text-2xl font-bold tracking-tight text-slate-900">Bon d&apos;intervention</h1>
        <p className="text-sm text-slate-500">{nomDecode} — {lignes.length} bon(s)</p>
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
          b.site_id ? (siteParId.get(b.site_id)?.site ?? "") : "",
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
          b.site_id ? (siteParId.get(b.site_id)?.site ?? "") : "",
          formaterDate(b.date_intervention),
          labelPole(b.pole),
          b.equipement_nom,
          (b.techniciens as string[] | null)?.join(", ") ?? "",
          b.numero,
        ])}
        vide="Aucun bon d'intervention pour ce client"
      />
    </div>
  );
}
