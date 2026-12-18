"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import type { ActionResult } from "@/lib/action-result";
import { MOTIFS_DENONCIATION, PARTIES_DENONCIATION, type SaisieDenonciation } from "@/lib/repertoire/denonciation";
import { lireDenonciationDepuisFichier, type DenonciationLueResultat } from "@/lib/repertoire/courrier-ocr";

const dateValide = (d: string) => /^\d{4}-\d{2}-\d{2}$/.test(d);

function rafraichir(siteId: string) {
  revalidatePath(`/repertoire/clients/${siteId}`);
  revalidatePath("/repertoire/contrats-denonces");
  revalidatePath("/repertoire/echeances-contrats");
  revalidatePath("/planning/visites-a-planifier");
  revalidatePath("/");
}

export async function lireCourrierDenonciation(
  siteId: string,
  courrierId: string,
): Promise<{ ok: true; lu: DenonciationLueResultat } | { ok: false; erreur: string }> {
  await requireAdmin();
  const supabase = await createClient();
  const { data: c } = await supabase.from("courriers").select("fichier_path").eq("id", courrierId).eq("site_id", siteId).maybeSingle();
  if (!c?.fichier_path) return { ok: false, erreur: "Courrier introuvable pour ce site." };
  const { data, error } = await supabase.storage.from("courriers").download(c.fichier_path);
  if (error || !data) return { ok: false, erreur: "Fichier du courrier introuvable." };
  try {
    const lu = await lireDenonciationDepuisFichier({ bytes: Buffer.from(await data.arrayBuffer()), mimeType: data.type || "application/pdf" });
    return { ok: true, lu };
  } catch (e) {
    return { ok: false, erreur: e instanceof Error ? e.message : "Échec de la lecture automatique." };
  }
}

export async function enregistrerDenonciation(siteId: string, s: SaisieDenonciation): Promise<ActionResult> {
  const profile = await requireAdmin();
  if (!PARTIES_DENONCIATION.some((p) => p.valeur === s.par)) return { ok: false, erreur: "Indique qui a dénoncé le contrat.", champs: { "denon-par": "obligatoire" } };
  if (!dateValide(s.dateCourrier)) return { ok: false, erreur: "Indique la date du courrier.", champs: { "denon-date": "obligatoire" } };
  if (!dateValide(s.fin)) return { ok: false, erreur: "Indique la date de fin effective du contrat.", champs: { "denon-fin": "obligatoire" } };
  if (s.fin < s.dateCourrier) return { ok: false, erreur: "La date de fin est avant la date du courrier.", champs: { "denon-fin": "invalide" } };
  if (!(MOTIFS_DENONCIATION as readonly string[]).includes(s.motif)) return { ok: false, erreur: "Choisis le motif.", champs: { "denon-motif": "obligatoire" } };

  const supabase = await createClient();
  if (s.courrierId) {
    const { data: c } = await supabase.from("courriers").select("id").eq("id", s.courrierId).eq("site_id", siteId).maybeSingle();
    if (!c) return { ok: false, erreur: "Courrier introuvable pour ce site." };
  }
  const { error } = await supabase
    .from("sites")
    .update({
      denonciation_le: s.dateCourrier,
      denonciation_par: s.par,
      denonciation_fin: s.fin,
      denonciation_motif: s.motif,
      denonciation_observation: s.observation.trim(),
      denonciation_courrier_id: s.courrierId || null,
      denonciation_saisie_par: profile.id,
    })
    .eq("id", siteId);
  if (error) return { ok: false, erreur: error.message };

  const { error: e2 } = await supabase.from("acces_clients").update({ revoque_le: new Date().toISOString() }).eq("site_id", siteId).is("revoque_le", null);
  if (e2) return { ok: false, erreur: `Dénonciation enregistrée, mais l'accès Mon contrat n'a pas pu être coupé : ${e2.message}` };
  rafraichir(siteId);
  revalidatePath("/repertoire/acces-clients");
  return { ok: true };
}

export async function annulerDenonciation(siteId: string): Promise<ActionResult> {
  await requireAdmin();
  const supabase = await createClient();
  const { data: site } = await supabase.from("sites").select("denonciation_fin").eq("id", siteId).single();
  const aujourdhui = new Intl.DateTimeFormat("en-CA", { timeZone: "Indian/Reunion" }).format(new Date());
  if (site?.denonciation_fin && site.denonciation_fin < aujourdhui) return { ok: false, erreur: "La date de fin est passée : le contrat est terminé." };
  const { error } = await supabase
    .from("sites")
    .update({
      denonciation_le: null,
      denonciation_par: "",
      denonciation_fin: null,
      denonciation_motif: "",
      denonciation_observation: "",
      denonciation_courrier_id: null,
      denonciation_saisie_par: null,
    })
    .eq("id", siteId);
  if (error) return { ok: false, erreur: error.message };
  rafraichir(siteId);
  return { ok: true };
}
