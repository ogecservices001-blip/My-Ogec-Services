import { NextResponse } from "next/server";
import { requireProfile } from "@/lib/auth";
import { lireTexteImage } from "@/lib/gmao/ocr-vision";

/// Lecture de texte sur une photo (plaque signalétique) via Google
/// Cloud Vision — remplace Tesseract.js (trop lent/imprécis dans le
/// navigateur) par le même type de moteur que Google ML Kit (utilisé
/// nativement par l'ancienne appli Flutter), appelé côté serveur : la
/// clé API n'est jamais exposée au client.
export async function POST(request: Request) {
  await requireProfile();

  const formData = await request.formData();
  const fichier = formData.get("image");
  if (!(fichier instanceof File)) {
    return NextResponse.json({ erreur: "Aucune image reçue." }, { status: 400 });
  }

  const r = await lireTexteImage(Buffer.from(await fichier.arrayBuffer()));
  if (!r.ok) return NextResponse.json({ erreur: r.erreur }, { status: r.erreur.includes("configuré") ? 500 : 502 });
  return NextResponse.json({ lignes: r.lignes });
}
