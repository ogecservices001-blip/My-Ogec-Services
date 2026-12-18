import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import type { z } from "zod";
import { AnnexesLues, ContratInfosLues, type ContratLuResultat } from "./contrat-lu";

const iso = (v: string) => (/^\d{4}-\d{2}-\d{2}$/.test(v.trim()) ? v.trim() : "");

const CONTEXTE =
  "Voici un contrat de maintenance de génie climatique établi par la société OGEC Services (OMNIUM Génie Climatique Services), le prestataire. " +
  "Le client est l'autre partie, jamais OGEC Services. Laisse vide ce qui est absent ou laissé en blanc — n'invente rien. ";

async function lire<T extends z.ZodType>(client: Anthropic, contenu: Anthropic.Messages.ContentBlockParam, consigne: string, schema: T, maxTokens: number): Promise<z.infer<T>> {
  const response = await client.messages.parse({
    model: "claude-opus-5-5",
    max_tokens: maxTokens,
    messages: [{ role: "user", content: [contenu, { type: "text", text: CONTEXTE + consigne }] }],
    output_config: { format: zodOutputFormat(schema) },
  });
  if (!response.parsed_output) throw new Error("Lecture automatique impossible sur ce fichier.");
  return response.parsed_output as z.infer<T>;
}

export async function lireContratDepuisFichier(fichier: { bytes: Buffer; mimeType: string }): Promise<ContratLuResultat> {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) throw new Error("Lecture automatique non configurée (ANTHROPIC_API_KEY manquant).");
  const client = new Anthropic({ apiKey });
  const base64 = fichier.bytes.toString("base64");
  const contenu: Anthropic.Messages.ContentBlockParam =
    fichier.mimeType === "application/pdf"
      ? { type: "document", source: { type: "base64", media_type: "application/pdf", data: base64 } }
      : { type: "image", source: { type: "base64", media_type: fichier.mimeType as "image/png" | "image/jpeg" | "image/webp", data: base64 } };
  const [infos, annexes] = await Promise.all([
    lire(client, contenu, "Extrais les informations générales du contrat demandées.", ContratInfosLues, 4000),
    lire(
      client,
      contenu,
      "Extrais la liste des appareils de l'annexe I (installations) et, pour chaque gamme technique de l'annexe II, les colonnes de périodicité (M, T, S, A…) où des opérations sont cochées.",
      AnnexesLues,
      8000,
    ),
  ]);
  return {
    ...infos,
    ...annexes,
    date_offre: iso(infos.date_offre),
    date_prise_effet: iso(infos.date_prise_effet),
    date_fin: iso(infos.date_fin),
    date_indice_s: iso(infos.date_indice_s),
    date_indice_i: iso(infos.date_indice_i),
  };
}
