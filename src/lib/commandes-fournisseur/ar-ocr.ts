import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";

const AccuseReceptionExtrait = z.object({
  numero_ar: z
    .string()
    .default("")
    .describe(
      "Numéro de l'accusé de réception, imprimé en gros à côté du titre du document (\"ACCUSE RECEPTION DE COMMANDE CLIENT N° CBOR001458\", \"CONFIRMATION DE COMMANDE N° ...\", \"AR N° ...\"). Recopie-le tel quel sans le préfixe \"N°\" (ex : CBOR001458). Ce n'est jamais le code client, la référence client ni le numéro de TVA.",
    ),
  date_ar: z.string().default("").describe("Date de l'accusé de réception au format JJ/MM/AAAA."),
  reference_commande: z.string().default("").describe("Référence de la commande d'OGEC Services rappelée sur l'AR (ex : C-BG-26-385-01-30-FRA-013)."),
  date_livraison: z
    .string()
    .default("")
    .describe("Date de livraison ou de mise à disposition confirmée par le fournisseur, au format JJ/MM/AAAA. Vide si absente."),
  montant_ht: z.number().nullable().default(null).describe("Montant total HORS TAXES de l'accusé de réception, en euros. null si absent."),
  lignes: z
    .array(
      z.object({
        code: z.string().default("").describe("Référence ou code article du fournisseur."),
        designation: z.string().default(""),
        quantite: z.number().nullable().default(null),
        prix_unitaire: z.number().nullable().default(null).describe("Prix unitaire HT net, remise déduite."),
      }),
    )
    .default([])
    .describe("Lignes d'articles confirmées, sans les lignes de total."),
});

export type AccuseReceptionResultat = z.infer<typeof AccuseReceptionExtrait>;

const PROMPT =
  "Voici l'accusé de réception (ou confirmation de commande) envoyé par un fournisseur à OGEC Services, entreprise de " +
  "climatisation, en réponse à son bon de commande. Le numéro de l'AR est presque toujours écrit en gros à côté du titre " +
  "du document (ex : « ACCUSE RECEPTION DE COMMANDE CLIENT N° CBOR001458 ») ou en tête du tableau des articles : ne le " +
  "laisse jamais vide s'il apparaît. Extrais le numéro et la date de l'accusé de réception, la référence " +
  "de commande OGEC rappelée, la date de livraison ou de mise à disposition confirmée, le montant total hors taxes et " +
  "les lignes d'articles avec leur prix unitaire HT net. Laisse vide tout champ absent ou illisible, n'invente rien.";

export async function extraireAccuseReception(fichier: { bytes: Buffer; mimeType: string }): Promise<AccuseReceptionResultat> {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) throw new Error("Lecture automatique non configurée (ANTHROPIC_API_KEY manquant).");

  const client = new Anthropic({ apiKey });
  const base64 = fichier.bytes.toString("base64");
  const contenuFichier: Anthropic.Messages.ContentBlockParam =
    fichier.mimeType === "application/pdf"
      ? { type: "document", source: { type: "base64", media_type: "application/pdf", data: base64 } }
      : { type: "image", source: { type: "base64", media_type: fichier.mimeType as "image/png" | "image/jpeg", data: base64 } };

  const response = await client.messages.parse({
    model: "claude-opus-5-5",
    max_tokens: 4096,
    messages: [{ role: "user", content: [contenuFichier, { type: "text", text: PROMPT }] }],
    output_config: { format: zodOutputFormat(AccuseReceptionExtrait) },
  });

  if (!response.parsed_output) throw new Error("Lecture automatique impossible sur ce fichier.");
  return response.parsed_output;
}
