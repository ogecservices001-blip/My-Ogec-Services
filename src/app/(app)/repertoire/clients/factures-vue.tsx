import Link from "next/link";
import { FileText } from "lucide-react";
import { Tableur, type ColonneTableur } from "@/components/tableur";
import { formaterDate } from "@/lib/format";
import { formaterDateRegistre, joursEntre } from "@/lib/facturation/registre";
import { LIBELLES_NIVEAU } from "@/lib/facturation/relances";
import { resumeFactures, type FactureSite } from "@/lib/facturation/factures-sites";

const eur = (v: number) => `${v.toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`;

export function delaiMoyenPaiement(lignes: FactureSite[]): number | null {
  const payees = lignes.filter((l) => l.type === "facture" && l.solde && l.dernierEncaissement);
  if (payees.length === 0) return null;
  return Math.round(payees.reduce((t, l) => t + joursEntre(l.date_facture, l.dernierEncaissement), 0) / payees.length);
}

export function FacturesVue({ lignes, plusieursSites }: { lignes: FactureSite[]; plusieursSites: boolean }) {
  const r = resumeFactures(lignes);
  const delai = delaiMoyenPaiement(lignes);
  const colonnes: ColonneTableur[] = [
    { titre: "N° facture", largeur: "16%" },
    { titre: "Date", largeur: "8%" },
    ...(plusieursSites ? [{ titre: "Site", largeur: "12%" }] : []),
    { titre: "Libellé", largeur: plusieursSites ? "18%" : "26%", retourLigne: true },
    { titre: "Net à payer", largeur: "9%", droite: true },
    { titre: "Reste dû", largeur: "9%", droite: true },
    { titre: "Échéance", largeur: "8%" },
    { titre: "Retard", largeur: "7%", centre: true },
    { titre: "Relance", largeur: "13%" },
  ];
  const carte = (titre: string, valeur: string, style: string) => (
    <div className={`rounded-xl px-4 py-3 shadow-sm ${style}`}>
      <p className="text-xs font-semibold uppercase tracking-wide opacity-80">{titre}</p>
      <p className="text-lg font-bold">{valeur}</p>
    </div>
  );
  return (
    <div>
      <div className="mb-4 grid grid-cols-2 gap-2 md:grid-cols-4">
        {carte("Reste dû", eur(r.reste), "bg-slate-900 text-white")}
        {carte("Dont en retard", eur(r.enRetard), r.enRetard > 0 ? "bg-red-100 text-red-800" : "bg-white text-slate-700")}
        {carte("Factures ouvertes", String(r.nbOuvertes), "bg-white text-slate-700")}
        {carte("Délai moyen de paiement", delai === null ? "—" : `${delai} j`, "bg-white text-slate-700")}
      </div>
      <Tableur
        colonnes={colonnes}
        lignes={lignes.map((l) => [
          <span key="n" className="inline-flex items-center gap-1.5">
            <Link href={`/facturation/encaissements?facture=${l.id}`} className="font-bold text-slate-900 hover:underline">
              {l.numero}
              {l.type === "avoir" ? " (avoir)" : ""}
            </Link>
            {l.pdf_path && (
              <a href={`/facturation/encaissements/pdf?id=${l.id}`} target="_blank" rel="noopener noreferrer" title="Facture PDF" className="text-red-600 hover:text-red-800">
                <FileText className="h-4 w-4" />
              </a>
            )}
          </span>,
          formaterDate(l.date_facture),
          ...(plusieursSites ? [l.site_nom] : []),
          l.libelle,
          eur(Number(l.net_a_payer)),
          <span key="r" className={`font-bold ${l.solde ? "text-green-700" : "text-slate-900"}`}>{l.solde ? "Soldée" : eur(l.reste)}</span>,
          formaterDate(l.echeance),
          l.solde ? "—" : l.retard > 0 ? <span key="t" className="font-bold text-red-700">{l.retard} j</span> : "À échoir",
          l.relance.aRelancer ? (
            <span key="rel" className="rounded-full bg-orange-500 px-2 py-0.5 text-[11px] font-bold text-white">À relancer</span>
          ) : l.relance.niveau ? (
            `${LIBELLES_NIVEAU[l.relance.niveau]} · ${formaterDate(l.relance.derniere)}`
          ) : (
            "—"
          ),
        ])}
        valeurs={lignes.map((l) => [
          l.numero,
          formaterDate(l.date_facture),
          ...(plusieursSites ? [l.site_nom] : []),
          l.libelle,
          eur(Number(l.net_a_payer)),
          l.solde ? "Soldée" : eur(l.reste),
          formaterDate(l.echeance),
          l.solde ? "Soldée" : l.retard > 0 ? "En retard" : "À échoir",
          l.relance.aRelancer ? "À relancer" : l.relance.niveau ? LIBELLES_NIVEAU[l.relance.niveau] : "Aucune",
        ])}
        vide={`Aucune facture dans le registre (il démarre le ${formaterDateRegistre()}).`}
      />
      <Link href="/facturation/encaissements" className="mt-3 inline-block text-sm font-semibold text-brand-green-dark hover:underline">
        Ouvrir le Suivi Encaissement
      </Link>
    </div>
  );
}
