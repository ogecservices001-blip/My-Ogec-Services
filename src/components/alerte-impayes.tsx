"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { AlertTriangle } from "lucide-react";
import { impayesDuClient, type ImpayesClient } from "@/lib/facturation/impayes-actions";

const eur = (v: number) => `${v.toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`;

export function AlerteImpayes({ siteId, className = "" }: { siteId: string | null | undefined; className?: string }) {
  const [etat, setEtat] = useState<{ siteId: string; impayes: ImpayesClient | null } | null>(null);

  useEffect(() => {
    if (!siteId) return;
    let annule = false;
    impayesDuClient(siteId).then((impayes) => {
      if (!annule) setEtat({ siteId, impayes });
    });
    return () => {
      annule = true;
    };
  }, [siteId]);

  const impayes = siteId && etat?.siteId === siteId ? etat.impayes : null;
  if (!impayes) return null;
  return (
    <div className={`flex items-start gap-2 rounded-xl border border-red-300 bg-red-50 px-3 py-2.5 text-sm text-red-800 ${className}`}>
      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
      <p>
        <span className="font-bold">Client avec impayés{impayes.client ? ` (${impayes.client})` : ""} :</span> {impayes.nb} facture{impayes.nb > 1 ? "s" : ""} en
        retard – {eur(impayes.total)} dus – plus vieux retard {impayes.retardMax} j – {impayes.relance}.{" "}
        <Link
          href={impayes.client ? `/repertoire/clients/groupe/${encodeURIComponent(impayes.client)}/factures` : `/repertoire/clients/${siteId}/factures`}
          target="_blank"
          className="font-semibold underline"
        >
          Voir les factures
        </Link>
      </p>
    </div>
  );
}
