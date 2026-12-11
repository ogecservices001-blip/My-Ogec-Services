/// Lecture de texte sur une photo (plaque signalétique) via Google Cloud
/// Vision, côté serveur : la clé API n'est jamais exposée au client.
export async function lireTexteImage(image: Buffer): Promise<{ ok: true; lignes: string[] } | { ok: false; erreur: string }> {
  const apiKey = process.env.GOOGLE_CLOUD_VISION_API_KEY;
  if (!apiKey) return { ok: false, erreur: "OCR non configuré côté serveur." };

  const reponse = await fetch(`https://vision.googleapis.com/v1/images:annotate?key=${apiKey}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      requests: [
        {
          image: { content: image.toString("base64") },
          features: [{ type: "TEXT_DETECTION" }],
          imageContext: { languageHints: ["fr"] },
        },
      ],
    }),
  });
  if (!reponse.ok) return { ok: false, erreur: "Échec de l'appel OCR." };

  const data = await reponse.json();
  const texteComplet: string = data.responses?.[0]?.fullTextAnnotation?.text ?? "";
  return {
    ok: true,
    lignes: texteComplet
      .split("\n")
      .map((l: string) => l.trim())
      .filter(Boolean),
  };
}
