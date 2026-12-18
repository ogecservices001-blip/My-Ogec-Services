import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";

const CourrierLu = z.object({
  date: z
    .string()
    .default("")
    .describe(
      "Date de rédaction du courrier au format AAAA-MM-JJ, celle écrite par l'expéditeur (ex. « Trois Bassins le 11/12/2026 »). " +
        "Jamais un tampon de réception (« Reçu le … »), ni une date citée dans le texte. Vide si absente.",
    ),
  objet: z.string().default("").describe("Objet du courrier : la ligne « Objet : » si elle existe, sinon un résumé de quelques mots."),
  correspondant: z.string().default("").describe("Nom de la personne et/ou de l'organisme correspondant (voir consigne)."),
});

export type CourrierLuResultat = z.infer<typeof CourrierLu>;

const DenonciationLue = z.object({
  par: z.enum(["client", "ogec", ""]).default("").describe("Qui met fin au contrat : « client » si c'est le client, « ogec » si c'est OGEC Services, vide si on ne sait pas."),
  date_courrier: z
    .string()
    .default("")
    .describe("Date de rédaction de la lettre au format AAAA-MM-JJ, écrite par l'expéditeur — jamais le tampon « Reçu le »."),
  date_reception: z.string().default("").describe("Date du tampon de réception (« Reçu le … ») au format AAAA-MM-JJ, sinon vide."),
  date_effet: z
    .string()
    .default("")
    .describe("Date à laquelle la résiliation prend effet selon le courrier, au format AAAA-MM-JJ (ex. « prenne effet au 1er mars 2027 » → 2027-03-01). Vide si absente."),
  fin_contrat: z
    .string()
    .default("")
    .describe("Dernier jour couvert par le contrat s'il est écrit explicitement (ex. « jusqu'au 28 février 2027 »), au format AAAA-MM-JJ. Vide sinon."),
  motif: z
    .enum(["Prix", "Changement de prestataire", "Vente ou fermeture du site", "Insatisfaction", "Autre", ""])
    .default("")
    .describe("Motif de la résiliation s'il est écrit. « Autre » si un motif est écrit mais n'entre dans aucune catégorie. Vide si aucun motif n'est donné."),
  observation: z
    .string()
    .default("")
    .describe(
      "Résumé factuel en 2 à 4 phrases : n° de contrat, date de début du contrat, n° de recommandé, date de réception, date d'effet, " +
        "préavis invoqué et demandes faites à OGEC Services. Commence par « Motif non précisé dans le courrier. » si aucun motif n'est donné.",
    ),
});

export type DenonciationLueResultat = { par: string; dateCourrier: string; fin: string; motif: string; observation: string };

const iso = (v: string) => (/^\d{4}-\d{2}-\d{2}$/.test(v.trim()) ? v.trim() : "");

function veille(dateIso: string): string {
  const d = new Date(`${dateIso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
}

/// Lit un courrier de résiliation pour pré-remplir la dénonciation —
/// toujours relu par le bureau avant enregistrement.
export async function lireDenonciationDepuisFichier(fichier: { bytes: Buffer; mimeType: string }): Promise<DenonciationLueResultat> {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) throw new Error("Lecture automatique non configurée (ANTHROPIC_API_KEY manquant).");
  const client = new Anthropic({ apiKey });
  const base64 = fichier.bytes.toString("base64");
  const contenu: Anthropic.Messages.ContentBlockParam =
    fichier.mimeType === "application/pdf"
      ? { type: "document", source: { type: "base64", media_type: "application/pdf", data: base64 } }
      : { type: "image", source: { type: "base64", media_type: fichier.mimeType as "image/png" | "image/jpeg" | "image/webp", data: base64 } };
  const response = await client.messages.parse({
    model: "claude-opus-5-5",
    max_tokens: 1500,
    messages: [
      {
        role: "user",
        content: [
          contenu,
          {
            type: "text",
            text:
              "Voici un courrier de résiliation ou de dénonciation d'un contrat de maintenance de la société OGEC Services. " +
              "Extrais les informations demandées. Laisse vide ce qui est absent — n'invente rien.",
          },
        ],
      },
    ],
    output_config: { format: zodOutputFormat(DenonciationLue) },
  });
  if (!response.parsed_output) throw new Error("Lecture automatique impossible sur ce fichier.");
  const r = response.parsed_output;
  const effet = iso(r.date_effet);
  const fin = iso(r.fin_contrat) || (effet ? veille(effet) : "");
  return { par: r.par, dateCourrier: iso(r.date_courrier), fin, motif: r.motif, observation: r.observation.trim() };
}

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
