"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Wrench } from "lucide-react";
import { ListeRecherche } from "@/components/liste-recherche";
import { ChoixRegion, sitesDeRegion, type SiteFiltre } from "../filtres-client";

export function ChoixSitePanne({ sites }: { sites: SiteFiltre[] }) {
  const router = useRouter();
  const [siteId, setSiteId] = useState("");
  const [region, setRegion] = useState("");
  return (
    <section className="min-w-0 rounded-2xl bg-white p-4 shadow-sm sm:p-5">
      <h2 className="mb-3 flex items-center gap-2 text-sm font-bold uppercase tracking-wide text-slate-500">
        <Wrench className="h-4 w-4 text-[#4f9a41]" />
        Déclarer une panne
      </h2>
      <div className="mb-3">
        <ChoixRegion
          sites={sites}
          region={region}
          setRegion={(r) => {
            setRegion(r);
            if (r && siteId && sites.find((s) => s.id === siteId)?.region !== r) setSiteId("");
          }}
        />
      </div>
      <p className="mb-2 text-sm text-slate-600">Sur quel site se trouve l&apos;équipement en panne ?</p>
      <div className="flex flex-wrap gap-2">
        <div className="min-w-0 flex-1 basis-64">
          <ListeRecherche
            options={sitesDeRegion(sites, region).map((s) => ({ valeur: s.id, label: s.nom, detail: s.detail }))}
            valeur={siteId}
            onChange={setSiteId}
            placeholder="Choisir le site…"
          />
        </div>
        <button
          onClick={() => siteId && router.push(`/mon-contrat/sites/${siteId}/depannages`)}
          disabled={!siteId}
          className="rounded-xl bg-[#4f9a41] px-4 py-2 text-sm font-semibold text-white hover:bg-[#3d7a32] disabled:opacity-50"
        >
          Continuer
        </button>
      </div>
    </section>
  );
}
