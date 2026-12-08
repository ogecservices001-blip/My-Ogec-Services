"use client";

import { useRouter } from "next/navigation";
import { ListeRecherche } from "@/components/liste-recherche";

export function AllerAuSite({ sites }: { sites: { id: string; nom: string; detail: string }[] }) {
  const router = useRouter();
  return (
    <ListeRecherche
      options={sites.map((s) => ({ valeur: s.id, label: s.nom, detail: s.detail }))}
      valeur=""
      onChange={(id) => id && router.push(`/mon-contrat/sites/${id}`)}
      placeholder="Rechercher un site…"
    />
  );
}
