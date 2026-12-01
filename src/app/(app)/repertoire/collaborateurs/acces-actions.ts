"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { URL_APPLI } from "@/lib/planning/validation";
import { envoyerLienAcces } from "@/lib/email-mot-de-passe";
import { messageErreur } from "@/lib/incidents";
import { QUALITE_VERS_ROLE } from "@/lib/repertoire/qualites";

export type EtatAcces =
  | { compte: false; emailPropose: string }
  | { compte: true; email: string; coupe: boolean; derniereConnexion: string | null };

type Resultat = { ok: true; message: string } | { ok: false; erreur: string; champ?: string };

const COUPE_DUREE = "876000h";

export async function etatAcces(profilId: string): Promise<EtatAcces> {
  await requireAdmin();
  const admin = createAdminClient();
  const { data } = await admin.auth.admin.getUserById(profilId);
  if (data?.user) {
    const coupe = Boolean(data.user.banned_until && new Date(data.user.banned_until) > new Date());
    return { compte: true, email: data.user.email ?? "", coupe, derniereConnexion: data.user.last_sign_in_at ?? null };
  }
  const { data: profil } = await admin.from("profiles").select("email_pro, email_perso").eq("id", profilId).maybeSingle();
  return { compte: false, emailPropose: (profil?.email_pro || profil?.email_perso || "").trim().toLowerCase() };
}

async function envoyerLien(email: string, nom: string, premierAcces: boolean) {
  const admin = createAdminClient();
  const { data, error } = await admin.auth.admin.generateLink({ type: "recovery", email });
  const jeton = data?.properties?.hashed_token;
  if (error || !jeton) throw new Error(error?.message ?? "Lien non généré.");
  const lien = `${URL_APPLI}/login/nouveau-mot-de-passe?token_hash=${encodeURIComponent(jeton)}&type=recovery`;
  await envoyerLienAcces({ destinataire: email, nom, lien, premierAcces });
}

export async function creerAcces(profilId: string): Promise<Resultat> {
  await requireAdmin();
  const admin = createAdminClient();
  const { data: profil } = await admin.from("profiles").select("name, qualite, email_pro, email_perso").eq("id", profilId).maybeSingle();
  if (!profil) return { ok: false, erreur: "Collaborateur introuvable." };
  const email = (profil.email_pro || profil.email_perso || "").trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { ok: false, erreur: "Renseigne d'abord son email pro (ou personnel) dans la fiche, puis enregistre.", champ: "email_pro" };
  }
  const role = QUALITE_VERS_ROLE[profil.qualite ?? ""];
  if (!role || role === "en_attente") {
    return { ok: false, erreur: "Sa qualité ne donne pas accès à l'appli : choisis Technicien, Monteur ou une qualité bureau, puis enregistre.", champ: "qualite" };
  }
  const { error } = await admin.auth.admin.createUser({ id: profilId, email, email_confirm: true });
  if (error) {
    return {
      ok: false,
      erreur: /already|registered|exists/i.test(error.message) ? `L'adresse ${email} sert déjà à un autre compte.` : error.message,
    };
  }
  await admin.from("profiles").update({ role }).eq("id", profilId);
  revalidatePath("/repertoire/collaborateurs");
  try {
    await envoyerLien(email, profil.name, true);
  } catch (e) {
    return { ok: false, erreur: `Compte créé, mais le mail n'est pas parti (${messageErreur(e)}). Utilise « Renvoyer le lien ».` };
  }
  return { ok: true, message: `Accès créé. ${profil.name} a reçu un mail à ${email} pour choisir son mot de passe (lien valable une heure).` };
}

export async function renvoyerLien(profilId: string): Promise<Resultat> {
  await requireAdmin();
  const admin = createAdminClient();
  const { data } = await admin.auth.admin.getUserById(profilId);
  if (!data?.user?.email) return { ok: false, erreur: "Ce collaborateur n'a pas encore d'accès." };
  const { data: profil } = await admin.from("profiles").select("name").eq("id", profilId).maybeSingle();
  try {
    await envoyerLien(data.user.email, profil?.name ?? "", !data.user.last_sign_in_at);
  } catch (e) {
    return { ok: false, erreur: `Mail non envoyé : ${messageErreur(e)}` };
  }
  return { ok: true, message: `Lien envoyé à ${data.user.email} (valable une heure).` };
}

export async function changerAcces(profilId: string, couper: boolean): Promise<Resultat> {
  const moi = await requireAdmin();
  if (couper && moi.id === profilId) return { ok: false, erreur: "Tu ne peux pas couper ton propre accès." };
  const admin = createAdminClient();
  const { error } = await admin.auth.admin.updateUserById(profilId, { ban_duration: couper ? COUPE_DUREE : "none" });
  if (error) return { ok: false, erreur: error.message };
  revalidatePath("/repertoire/collaborateurs");
  return { ok: true, message: couper ? "Accès coupé : il ne peut plus se connecter." : "Accès rétabli." };
}
