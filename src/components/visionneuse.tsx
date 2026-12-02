"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Download, Minus, Plus, X } from "lucide-react";
import type { PDFDocumentProxy } from "pdfjs-dist";

type Document = { url: string; type: string };

/// Lien vers un PDF ou une photo. Sur téléphone et tablette (appli installée,
/// sans onglet ni bouton retour), il s'ouvre dans une fenêtre de l'appli ; sur
/// PC, dans un nouvel onglet.
export function LienDocument({ href, titre, className, children }: { href: string | undefined; titre: string; className?: string; children: ReactNode }) {
  const [ouvert, setOuvert] = useState(false);
  return (
    <>
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        title={titre}
        className={className}
        onClick={(e) => {
          if (!href || !window.matchMedia("(pointer: coarse)").matches) return;
          e.preventDefault();
          setOuvert(true);
        }}
      >
        {children}
      </a>
      {ouvert && href && createPortal(<Visionneuse href={href} titre={titre} onFerme={() => setOuvert(false)} />, document.body)}
    </>
  );
}

function Visionneuse({ href, titre, onFerme }: { href: string; titre: string; onFerme: () => void }) {
  const [doc, setDoc] = useState<Document | null>(null);
  const [pdf, setPdf] = useState<PDFDocumentProxy | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [zoom, setZoom] = useState(1);
  const [largeur, setLargeur] = useState(0);
  const zone = useRef<HTMLDivElement>(null);
  const fermer = useRef(onFerme);
  useEffect(() => {
    fermer.current = onFerme;
  }, [onFerme]);

  // La touche retour du téléphone ferme la fenêtre au lieu de quitter l'écran.
  useEffect(() => {
    if (!window.history.state?.visionneuse) window.history.pushState({ ...window.history.state, visionneuse: true }, "");
    const retour = () => fermer.current();
    window.addEventListener("popstate", retour);
    const defilement = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("popstate", retour);
      document.body.style.overflow = defilement;
    };
  }, []);

  useEffect(() => {
    const mesurer = () => setLargeur(zone.current?.clientWidth ?? 0);
    mesurer();
    window.addEventListener("resize", mesurer);
    return () => window.removeEventListener("resize", mesurer);
  }, []);

  useEffect(() => {
    let annule = false;
    let url = "";
    let detruire: (() => void) | null = null;
    (async () => {
      try {
        const reponse = await fetch(href);
        const type = reponse.headers.get("Content-Type") ?? "";
        if (!reponse.ok || !(type.includes("pdf") || type.startsWith("image/"))) throw new Error("document");
        const blob = await reponse.blob();
        if (annule) return;
        url = URL.createObjectURL(blob);
        setDoc({ url, type });
        if (type.startsWith("image/")) return;
        const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
        pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/legacy/build/pdf.worker.min.mjs", import.meta.url).toString();
        const tache = pdfjs.getDocument({ data: await blob.arrayBuffer(), standardFontDataUrl: "/pdfjs/standard_fonts/" });
        detruire = () => void tache.destroy();
        const charge = await tache.promise;
        if (!annule) setPdf(charge as unknown as PDFDocumentProxy);
      } catch {
        if (!annule) setErreur("Document indisponible (connexion ?).");
      }
    })();
    return () => {
      annule = true;
      detruire?.();
      if (url) URL.revokeObjectURL(url);
    };
  }, [href]);

  const largeurPage = Math.max(0, largeur - 16) * zoom;
  const bouton = "flex h-11 w-11 items-center justify-center rounded-xl bg-white/10 text-white disabled:opacity-40";

  return (
    <div role="dialog" aria-modal="true" aria-label={titre} className="fixed inset-0 z-[100] flex flex-col bg-slate-800">
      <div className="flex shrink-0 items-center gap-2 bg-slate-900 px-2 py-2" style={{ paddingTop: "max(0.5rem, env(safe-area-inset-top))" }}>
        <button
          onClick={() => window.history.back()}
          className="flex h-11 items-center gap-1.5 rounded-xl bg-brand-green px-4 text-base font-bold text-white"
        >
          <X className="h-5 w-5" strokeWidth={2.5} />
          Fermer
        </button>
        <p className="min-w-0 flex-1 truncate text-sm font-semibold text-white">{titre}</p>
        <button onClick={() => setZoom((z) => Math.max(1, z - 0.5))} disabled={zoom <= 1} aria-label="Réduire" className={bouton}>
          <Minus className="h-5 w-5" />
        </button>
        <button onClick={() => setZoom((z) => Math.min(3, z + 0.5))} disabled={zoom >= 3} aria-label="Agrandir" className={bouton}>
          <Plus className="h-5 w-5" />
        </button>
        {doc && (
          <a href={doc.url} download={`${titre.replace(/[\/:*?"<>|]/g, "-")}${doc.type.includes("pdf") ? ".pdf" : ".jpg"}`} aria-label="Télécharger" className={bouton}>
            <Download className="h-5 w-5" />
          </a>
        )}
      </div>
      <div ref={zone} className="flex-1 overflow-auto p-2">
        {erreur ? (
          <p className="mt-10 text-center text-base font-semibold text-white">{erreur}</p>
        ) : doc?.type.startsWith("image/") ? (
          // eslint-disable-next-line @next/next/no-img-element -- document en mémoire
          <img src={doc.url} alt={titre} style={{ width: largeurPage, maxWidth: "none" }} />
        ) : pdf ? (
          Array.from({ length: pdf.numPages }, (_, i) => <PagePdf key={i} pdf={pdf} numero={i + 1} largeur={largeurPage} />)
        ) : (
          <p className="mt-10 text-center text-base text-slate-300">Ouverture…</p>
        )}
      </div>
    </div>
  );
}

/// Une page, dessinée seulement quand elle approche de l'écran et libérée
/// ensuite : un rapport de visite peut compter beaucoup de pages.
function PagePdf({ pdf, numero, largeur }: { pdf: PDFDocumentProxy; numero: number; largeur: number }) {
  const cadre = useRef<HTMLDivElement>(null);
  const toile = useRef<HTMLCanvasElement>(null);
  const [visible, setVisible] = useState(false);
  const [rapport, setRapport] = useState(1.414);

  useEffect(() => {
    const obs = new IntersectionObserver(([e]) => setVisible(e.isIntersecting), { rootMargin: "800px" });
    if (cadre.current) obs.observe(cadre.current);
    return () => obs.disconnect();
  }, []);

  useEffect(() => {
    const canvas = toile.current;
    if (!visible || !canvas || largeur <= 0) return;
    let annule = false;
    let rendu: { cancel: () => void } | null = null;
    (async () => {
      try {
        const page = await pdf.getPage(numero);
        if (annule) return;
        const base = page.getViewport({ scale: 1 });
        setRapport(base.height / base.width);
        const densite = Math.min(window.devicePixelRatio || 1, 2);
        const viewport = page.getViewport({ scale: (largeur * densite) / base.width });
        canvas.width = viewport.width;
        canvas.height = viewport.height;
        const tache = page.render({ canvas, viewport });
        rendu = tache;
        await tache.promise;
      } catch (e) {
        // Page retirée de l'écran pendant son dessin : rien à signaler.
        if (!annule) console.error("Page PDF", numero, e);
      }
    })();
    return () => {
      annule = true;
      rendu?.cancel();
      canvas.width = 0;
      canvas.height = 0;
    };
  }, [pdf, numero, largeur, visible]);

  return (
    <div ref={cadre} className="mb-2 bg-white" style={{ width: largeur, height: largeur * rapport }}>
      <canvas ref={toile} style={{ width: "100%", height: "100%" }} />
    </div>
  );
}
