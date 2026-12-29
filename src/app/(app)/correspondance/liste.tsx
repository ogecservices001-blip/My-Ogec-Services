"use client";

import { useState } from "react";
import Link from "next/link";
import { Download, FileText, FolderOpen } from "lucide-react";
import { Tableur, type ColonneTableur } from "@/components/tableur";
import { useFiltreClientSite } from "@/components/filtre-client-site";
import { LienDocument } from "@/components/visionneuse";
import type { LigneCorrespondance, SensCorrespondance } from "./charger";

const fr = (iso: string) => (iso ? iso.slice(0, 10).split("-").reverse().join("/") : "");

export function ListeCorrespondance({ sens, courriers }: { sens: SensCorrespondance; courriers: LigneCorrespondance[] }) {
  const envoi = sens === "envoi";
  const { filtrees, bloc } = useFiltreClientSite(courriers, (c) => ({ client: c.client, site: c.site }), `correspondance-${sens}`);
  const [exportEnCours, setExportEnCours] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);

  async function exporter() {
    setErreur(null);
    setExportEnCours(true);
    try {
      const reponse = await fetch("/correspondance/export", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sens, ids: filtrees.map((c) => c.id) }),
      });
      if (!reponse.ok) return setErreur((await reponse.text()) || "L'export n'a pas pu être produit.");
      const nom = decodeURIComponent((reponse.headers.get("Content-Disposition") ?? "").split("''")[1] ?? "Correspondance.xlsx");
      const url = URL.createObjectURL(await reponse.blob());
      const lien = document.createElement("a");
      lien.href = url;
      lien.download = nom;
      lien.click();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
    } catch (e) {
      setErreur(`L'export n'a pas pu être produit : ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setExportEnCours(false);
    }
  }

  const colonnes: ColonneTableur[] = [
    { titre: "N°", largeur: "95px" },
    { titre: "Date du courrier", largeur: "120px" },
    { titre: "Client" },
    { titre: "Site" },
    { titre: "Objet", retourLigne: true },
    { titre: envoi ? "Destinataire" : "Expéditeur", retourLigne: true },
    { titre: "Archivé le", largeur: "105px" },
    { titre: "", largeur: "90px" },
  ];

  return (
    <div>
      <div className="mb-4 flex items-center justify-between gap-2">
        <div>
          <h1 className="mb-1 text-2xl font-bold tracking-tight text-slate-900">Correspondance — {envoi ? "Envoyés" : "Reçus"}</h1>
          <p className="text-sm text-slate-500">
            {filtrees.length} courrier{filtrees.length > 1 ? "s" : ""} {envoi ? "envoyé" : "reçu"}
            {filtrees.length > 1 ? "s" : ""} · l&apos;import et la modification se font dans Courrier / Échanges du site
          </p>
        </div>
        <button
          type="button"
          onClick={exporter}
          disabled={exportEnCours || filtrees.length === 0}
          title="Exporter la liste en Excel"
          className="inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3 py-2.5 text-sm font-semibold transition disabled:opacity-60 text-white shadow-sm bg-emerald-600 hover:bg-emerald-700"
        >
          <Download className="h-4 w-4" strokeWidth={2.25} />
          {exportEnCours ? "Export..." : "Excel"}
        </button>
      </div>
      {erreur && <p className="mb-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{erreur}</p>}
      {bloc}
      <Tableur
        colonnes={colonnes}
        lignes={filtrees.map((c) => [
          <span key="n" className="font-semibold text-slate-900">{c.numero || "—"}</span>,
          fr(c.dateCourrier) || "—",
          c.client,
          c.site,
          c.objet,
          c.correspondant,
          fr(c.archiveLe),
          <span key="a" className="inline-flex items-center gap-1">
            <LienDocument href={`/repertoire/courriers/${c.id}/pdf`} titre={c.objet || c.numero} className="rounded-lg p-1.5 text-violet-700 hover:bg-violet-50">
              <FileText className="h-4 w-4" />
            </LienDocument>
            <Link
              href={`/repertoire/clients/${c.siteId}/courriers`}
              title="Ouvrir Courrier / Échanges du site"
              className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
            >
              <FolderOpen className="h-4 w-4" />
            </Link>
          </span>,
        ])}
        valeurs={filtrees.map((c) => [c.numero, fr(c.dateCourrier), c.client, c.site, c.objet, c.correspondant, fr(c.archiveLe), null])}
        vide={`Aucun courrier ${envoi ? "envoyé" : "reçu"}.`}
      />
    </div>
  );
}
