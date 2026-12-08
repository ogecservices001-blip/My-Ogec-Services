import Link from "next/link";
import { Wrench } from "lucide-react";
import { accesClient } from "@/lib/espace-client/session-site";
import { depannagesClient } from "@/lib/espace-client/donnees-parc";
import { Carte, Vide, jourCourt } from "../sites/[id]/carte";
import { EnteteClient } from "../entete-client";
import { ChoixSitePanne } from "./choix-site-panne";

export const dynamic = "force-dynamic";

const ETATS = {
  recue: { libelle: "Demande reçue", style: "bg-slate-100 text-slate-600" },
  planifiee: { libelle: "Intervention planifiée", style: "bg-blue-100 text-blue-700" },
  realisee: { libelle: "Intervention réalisée", style: "bg-[#eef6ec] text-[#3d7a32]" },
} as const;

export default async function TousDepannagesPage() {
  const { admin, sites } = await accesClient();
  const demandes = (
    await Promise.all(sites.map(async (s) => (await depannagesClient(admin, s.id)).map((d) => ({ ...d, siteId: s.id, siteNom: s.site || s.nom }))))
  )
    .flat()
    .sort((a, b) => Number(a.etat === "realisee") - Number(b.etat === "realisee") || b.dateDemande.localeCompare(a.dateDemande));

  return (
    <div className="space-y-5">
      <EnteteClient titre="Mes dépannages" sousTitre={sites.length > 1 ? "Tous vos sites" : undefined} />
      {sites.length === 1 ? (
        <Link
          href={`/mon-contrat/sites/${sites[0].id}/depannages`}
          className="inline-flex items-center gap-2 rounded-xl bg-[#4f9a41] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#3d7a32]"
        >
          <Wrench className="h-4 w-4" /> Déclarer une panne
        </Link>
      ) : (
        sites.length > 1 && <ChoixSitePanne sites={sites.map((s) => ({ id: s.id, nom: s.site || s.nom, detail: s.commune }))} />
      )}
      <Carte titre="Vos demandes de dépannage" icone={Wrench}>
        {demandes.length === 0 ? (
          <Vide>Aucune demande de dépannage pour le moment.</Vide>
        ) : (
          <ul className="divide-y divide-slate-100">
            {demandes.map((d) => (
              <li key={d.id} className="py-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-semibold text-slate-800">
                    N°{d.numero} · demandé le {jourCourt(d.dateDemande)}
                  </p>
                  <span className={`rounded-full px-2.5 py-1 text-xs font-bold ${ETATS[d.etat].style}`}>
                    {ETATS[d.etat].libelle}
                    {d.etat === "planifiee" && d.datePrevue ? ` le ${jourCourt(d.datePrevue)}` : ""}
                  </span>
                </div>
                <p className="text-sm text-slate-600">
                  <Link href={`/mon-contrat/sites/${d.siteId}/depannages`} className="font-semibold text-[#3d7a32] hover:underline">
                    {d.siteNom}
                  </Link>
                  {d.equipement ? ` · ${d.equipement}` : ""}
                </p>
                {d.message && <p className="mt-0.5 line-clamp-2 text-sm text-slate-500">{d.message}</p>}
                {d.biId && (
                  <a href={`/mon-contrat/pdf/bi/${d.biId}`} target="_blank" rel="noopener noreferrer" className="mt-1.5 inline-block text-sm font-semibold text-[#3d7a32] hover:underline">
                    Bon d&apos;intervention
                  </a>
                )}
              </li>
            ))}
          </ul>
        )}
      </Carte>
    </div>
  );
}
