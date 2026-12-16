import Link from "next/link";
import { requireAdminOuAccueil } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Tableur } from "@/components/tableur";
import { formaterDate } from "@/lib/format";
import { calculerEcheance, MOIS_PREAVIS, type EcheanceContrat, type SiteContrat } from "@/lib/repertoire/echeances-contrats";

export const dynamic = "force-dynamic";

const LIBELLE_ETAT = { echu: "Échu", a_traiter: `Dans les ${MOIS_PREAVIS} mois`, ok: "À jour", a_completer: "À compléter", denonce: "Dénoncé — fin" } as const;
const STYLE_ETAT = {
  echu: "bg-red-100 text-red-700",
  a_traiter: "bg-amber-100 text-amber-800",
  ok: "bg-emerald-50 text-emerald-700",
  a_completer: "bg-slate-100 text-slate-600",
  denonce: "bg-red-600 text-white",
} as const;

const aujourdhuiReunion = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Indian/Reunion" }).format(new Date());

export default async function EcheancesContratsPage() {
  await requireAdminOuAccueil();
  const supabase = await createClient();
  const { data } = await supabase
    .from("sites_view")
    .select("id, nom, site, n_affaire, date_prise_effet_contrat, date_fin_contrat, duree_contrat, montant_contrat_av, denonciation_fin")
    .eq("hors_contrat", false);
  const jour = aujourdhuiReunion();
  const toutes = ((data ?? []) as SiteContrat[]).map((s) => calculerEcheance(s, jour));
  const datees = toutes.filter((e) => e.echeance).sort((a, b) => (a.echeance ?? "").localeCompare(b.echeance ?? ""));
  const aCompleter = toutes.filter((e) => !e.echeance).sort((a, b) => a.client.localeCompare(b.client));
  const nbATraiter = datees.filter((e) => e.etat !== "ok" && e.etat !== "denonce").length;

  const lienSite = (e: EcheanceContrat, texte: string) => (
    <Link href={`/repertoire/clients/${e.siteId}`} className="font-semibold text-brand-green-dark hover:underline">
      {texte || "—"}
    </Link>
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">Échéances des contrats</h1>
        <p className="text-sm text-slate-500">
          {toutes.length} sites sous contrat · {nbATraiter} échéance{nbATraiter > 1 ? "s" : ""} dans les {MOIS_PREAVIS} mois ·{" "}
          {aCompleter.length} à compléter. Un contrat renouvelable est reporté à sa prochaine échéance.
        </p>
      </div>

      <Tableur
        colonnes={[
          { titre: "Prochaine échéance", largeur: "140px" },
          { titre: "État", largeur: "140px" },
          { titre: "Client" },
          { titre: "Site" },
          { titre: "N° affaire", largeur: "110px" },
          { titre: "Durée", largeur: "170px" },
          { titre: "Montant annuel HT", largeur: "140px", droite: true },
        ]}
        lignes={datees.map((e) => [
          formaterDate(e.echeance ?? ""),
          <span key="etat" className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${STYLE_ETAT[e.etat]}`}>
            {LIBELLE_ETAT[e.etat]}
          </span>,
          e.client,
          lienSite(e, e.site),
          e.nAffaire,
          e.duree,
          e.montant ? `${Number(e.montant.replace(",", ".")).toLocaleString("fr-FR", { minimumFractionDigits: 2 })} €` : "",
        ])}
        valeurs={datees.map((e) => [null, LIBELLE_ETAT[e.etat], null, e.site, null, null, null])}
        vide="Aucun contrat avec une échéance calculable."
      />

      <section>
        <h2 className="mb-1 text-lg font-bold text-slate-900">Dates à compléter ({aCompleter.length})</h2>
        <p className="mb-3 text-sm text-slate-500">
          Échéance impossible à calculer : il faut une date de fin, ou une date de prise d&apos;effet avec une durée. À saisir
          dans la partie Contrat de la fiche site.
        </p>
        <Tableur
          colonnes={[{ titre: "Client" }, { titre: "Site" }, { titre: "N° affaire", largeur: "110px" }, { titre: "Ce qui manque" }]}
          lignes={aCompleter.map((e) => [e.client, lienSite(e, e.site), e.nAffaire, e.manque])}
          valeurs={aCompleter.map((e) => [null, e.site, null, null])}
          vide="Tous les contrats ont leurs dates."
        />
      </section>
    </div>
  );
}
