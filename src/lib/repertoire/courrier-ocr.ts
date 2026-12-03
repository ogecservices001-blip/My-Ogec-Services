import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";

const CourrierLu = z.object({
  date: z.string().default("").describe("Date du courrier au format AAAA-MM-JJ (celle écrite sur le courrier, pas une date citée dans le texte). Vide si absente."),
  objet: z.string().default("").describe("Objet du courrier : la ligne « Objet : » si elle existe, sinon un résumé de quelques mots."),
  correspondant: z.string().default("").describe("Nom de la personne et/ou de l'organisme correspondant (voir consigne)."),
});

export type CourrierLuResultat = z.infer<typeof CourrierLu>;

/// Lit un courrier (PDF ou image) pour pré-remplir sa fiche d'archive —
/// toujours relu par le bureau avant enregistrement.
export async function lireCourrierDepuisFichier(fichier: { bytes: Buffer; mimeType: string }, sens: "envoi" | "reception"): Promise<CourrierLuResultat> {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) throw new Error("Lecture automatique non configurée (ANTHROPIC_API_KEY manquant).");
  const client = new Anthropic({ apiKey });
  const base64 = fichier.bytes.toString("base64");
  const contenu: Anthropic.Messages.ContentBlockParam =
    fichier.mimeType === "application/pdf"
      ? { type: "document", source: { type: "base64", media_type: "application/pdf", data: base64 } }
      : { type: "image", source: { type: "base64", media_type: fichier.mimeType as "image/png" | "image/jpeg" | "image/webp", data: base64 } };
  const consigne =
    sens === "envoi"
      ? "Ce courrier a été ENVOYÉ par la société OGEC Services : le correspondant est le DESTINATAIRE (personne et organisme)."
      : "Ce courrier a été REÇU par la société OGEC Services : le correspondant est l'EXPÉDITEUR (personne et organisme), jamais OGEC Services.";
  const response = await client.messages.parse({
    model: "claude-opus-5-5",
    max_tokens: 1024,
    messages: [
      {
        role: "user",
        content: [
          contenu,
          { type: "text", text: `Voici un courrier. Donne sa date, son objet et son correspondant. ${consigne} Laisse vide ce qui est absent — n'invente rien.` },
        ],
      },
    ],
    output_config: { format: zodOutputFormat(CourrierLu) },
  });
  if (!response.parsed_output) throw new Error("Lecture automatique impossible sur ce fichier.");
  const r = response.parsed_output;
  return { ...r, date: /^\d{4}-\d{2}-\d{2}$/.test(r.date.trim()) ? r.date.trim() : "" };
}
