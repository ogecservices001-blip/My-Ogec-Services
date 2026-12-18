import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { ContratLu, type ContratLuResultat } from "./contrat-lu";

const iso = (v: string) => (/^\d{4}-\d{2}-\d{2}$/.test(v.trim()) ? v.trim() : "");

export async function lireContratDepuisFichier(fichier: { bytes: Buffer; mimeType: string }): Promise<ContratLuResultat> {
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
    max_tokens: 8000,
    messages: [
      {
        role: "user",
        content: [
          contenu,
          {
            type: "text",
            text:
              "Voici un contrat de maintenance de génie climatique établi par la société OGEC Services (OMNIUM Génie Climatique Services), le prestataire. " +
              "Le client est l'autre partie, jamais OGEC Services. Extrais les informations demandées, la liste des appareils de l'annexe I et, pour chaque gamme technique de l'annexe II, les colonnes de périodicité (M, T, S, A…) où des opérations sont cochées. " +
              "Laisse vide ce qui est absent ou laissé en blanc — n'invente rien.",
          },
        ],
      },
    ],
    output_config: { format: zodOutputFormat(ContratLu) },
  });
  if (!response.parsed_output) throw new Error("Lecture automatique impossible sur ce fichier.");
  const r = response.parsed_output;
  return {
    ...r,
    date_offre: iso(r.date_offre),
    date_prise_effet: iso(r.date_prise_effet),
    date_fin: iso(r.date_fin),
    date_indice_s: iso(r.date_indice_s),
    date_indice_i: iso(r.date_indice_i),
  };
}
