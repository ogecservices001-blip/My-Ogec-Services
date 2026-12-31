import { z } from "zod";

/// Validation d'un créneau de planning — soit une intervention client
/// (site obligatoire, devis optionnel = affaire sur devis), soit un
/// poste hors client (formation, bureau, absence... voir migration
/// 0040) — jamais les deux, jamais aucun des deux. Au moins un
/// technicien est obligatoire dans les deux cas.
export const creneauSchema = z
  .object({
    site_id: z.string().uuid().nullable(),
    devis_id: z.string().uuid().nullable(),
    poste_hors_client_id: z.string().uuid().nullable(),
    client_nom: z.string().trim().default(""),
    site: z.string().trim().default(""),
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Date invalide"),
    heure_debut: z
      .string()
      .regex(/^\d{2}:\d{2}$/)
      .nullable(),
    heures_prevues: z.coerce.number().positive("Les heures prévues doivent être supérieures à 0"),
    observations: z.string().trim().default(""),
    technicien_ids: z.array(z.string().uuid()).min(1, "Au moins un technicien est obligatoire"),
    visite_numero: z.number().int().min(1).max(12).nullable().default(null),
    autres_series: z
      .array(z.object({ numero: z.number().int().min(1).max(12), total: z.number().int().min(1).max(12) }))
      .max(6)
      .default([]),
    visite_total: z.number().int().min(1).max(12).nullable().default(null),
    visite_annee: z.number().int().min(2000).max(2100).nullable().default(null),
    demande_nature: z.string().trim().default(""),
    demande_objet: z.string().trim().default(""),
    demande_contact: z.string().trim().default(""),
    groupes: z.array(z.string().trim().min(1)).max(100).default([]),
    tache_type: z.string().trim().default(""),
    tache_description: z.string().trim().default(""),
    tache_site_id: z.string().uuid().nullable().default(null),
    tache_equipement_id: z.string().uuid().nullable().default(null),
    tache_fournisseur_id: z.string().uuid().nullable().default(null),
    tache_commande_id: z.string().uuid().nullable().default(null),
    tache_contact: z.string().trim().default(""),
  })
  .refine((v) => !v.demande_nature || (!!v.site_id && !v.devis_id && !v.poste_hors_client_id && !!v.demande_objet), {
    message: "Une demande client doit avoir un site et un objet",
    path: ["demande_objet"],
  })
  .refine((v) => !v.tache_type || (!v.site_id && !v.devis_id && !v.poste_hors_client_id && !!v.tache_description), {
    message: "Une tâche doit avoir une description",
    path: ["tache_description"],
  })
  .refine((v) => !!v.tache_type || !!v.site_id !== !!v.poste_hors_client_id, {
    message: "Choisis soit un site, soit un poste hors client",
    path: ["site_id"],
  });

export type CreneauInput = z.input<typeof creneauSchema>;
