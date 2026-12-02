import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { cache } from "react";
import { createAdminClient } from "./admin";

/// Tables avec des prix ou des données de contrat : leur lecture directe est
/// réservée au bureau (RLS, migration 0097). Un technicien les lit seulement
/// à travers les écrans, qui ne lui renvoient que ce qu'il doit voir : tout
/// écran qui lui est ouvert doit retirer les prix côté serveur.
const TABLES_RESERVEES = new Set([
  "sites",
  "sites_view",
  "devis",
  "devis_revisions",
  "commandes_fournisseur",
  "fournisseurs",
  "bons_intervention",
]);

const estTechnicien = cache(async (jeton: string): Promise<boolean> => {
  let id: string | undefined;
  try {
    id = JSON.parse(Buffer.from(jeton.split(".")[1], "base64url").toString()).sub;
  } catch {
    return false;
  }
  if (!id) return false;
  // Le jeton est vérifié par la base : falsifié ou expiré, la lecture est refusée.
  const reponse = await fetch(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/rest/v1/profiles?select=role&id=eq.${encodeURIComponent(id)}`, {
    headers: { apikey: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, Authorization: `Bearer ${jeton}` },
    cache: "no-store",
  });
  if (!reponse.ok) return false;
  const lignes = (await reponse.json()) as { role: string }[];
  return lignes[0]?.role === "technicien";
});

/// Même client, dont les lectures (`select` direct) des tables réservées
/// passent par la clé serveur ; les écritures restent soumises aux règles du
/// technicien.
function avecLectureServeur<T extends { from: (table: string) => unknown }>(client: T): T {
  const lecture = createAdminClient() as unknown as T;
  return new Proxy(client, {
    get(cible, cle) {
      const valeur = Reflect.get(cible, cle, cible);
      if (cle !== "from") return typeof valeur === "function" ? valeur.bind(cible) : valeur;
      return (table: string) => {
        const requete = cible.from(table) as Record<PropertyKey, unknown>;
        const reservee = TABLES_RESERVEES.has(table);
        if (!reservee && table !== "equipements") return requete;
        return new Proxy(requete, {
          get(r, methode) {
            const v = Reflect.get(r, methode, r);
            if (typeof v !== "function") return v;
            if (methode !== "select") return v.bind(r);
            return (colonnes?: string, ...reste: unknown[]) => {
              // Équipements : seulement quand la requête joint le site.
              const serveur = reservee || (colonnes ?? "").includes("sites(");
              const source = (serveur ? lecture.from(table) : r) as { select: (...a: unknown[]) => unknown };
              return source.select(colonnes, ...reste);
            };
          },
        });
      };
    },
  });
}

export async function createClient() {
  const cookieStore = await cookies();

  const client = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options),
            );
          } catch {
            // Appelé depuis un Server Component (pas une Server
            // Action/Route Handler) : le middleware rafraîchit déjà la
            // session, cette écriture peut être ignorée sans risque.
          }
        },
      },
    },
  );

  const {
    data: { session },
  } = await client.auth.getSession();
  return session && (await estTechnicien(session.access_token)) ? avecLectureServeur(client) : client;
}
