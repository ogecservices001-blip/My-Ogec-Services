"use server";

import { FILTRE_VIDE, filtrerLignes, libelleFiltre, sitesFiltres, type FiltrePrevisionnel } from "@/lib/planning/previsionnel-filtre";
import nodemailer from "nodemailer";
import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import type { ActionResult } from "@/lib/action-result";
import { messageErreur, signalerIncident } from "@/lib/incidents";
import { validerDestinataires } from "@/lib/repertoire/contacts-courriel";
import { chargerPrevisionnel } from "@/lib/planning/previsionnel";
import { genererPdfPrevisionnel } from "@/lib/planning/previsionnel-pdf";
import { resoudreCiblePrevisionnel, type CiblePrevisionnel } from "@/lib/planning/previsionnel-cible";

const GMAIL_USER = "ogecservices001@gmail.com";
const echapper = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export async function envoyerPrevisionnel(
  cible: CiblePrevisionnel,
  annee: number,
  destinataires: string[],
  message: string,
  filtre: FiltrePrevisionnel = FILTRE_VIDE,
): Promise<ActionResult> {
  const profile = await requireAdmin();
  const choix = validerDestinataires(destinataires);
  if (!choix.ok) return choix;
  if (!message.trim()) return { ok: false, erreur: "Le texte du mail est vide." };
  if (!Number.isInteger(annee) || annee < 2020 || annee > 2100) return { ok: false, erreur: "Année invalide." };
  const motDePasse = process.env.GMAIL_APP_PASSWORD;
  if (!motDePasse) return { ok: false, erreur: "Envoi email non configuré (GMAIL_APP_PASSWORD manquant)." };

  const supabase = await createClient();
  const r = await resoudreCiblePrevisionnel(supabase, cible);
  if (!r) return { ok: false, erreur: "Aucun site sous contrat." };
  const p = await chargerPrevisionnel(supabase, r.sites, annee);
  const lignes = filtrerLignes(p.lignes, filtre);
  if (lignes.length === 0) return { ok: false, erreur: "Aucune visite ne correspond aux filtres : rien à envoyer." };
  const sitesEnvoi = sitesFiltres(r.sites, filtre, lignes);
  const pdf = await genererPdfPrevisionnel({ ...p, lignes }, r.client, sitesEnvoi.map((s) => s.libelle), libelleFiltre(filtre));
  const nomFichier = `Planning previsionnel ${annee} ${r.client}`.normalize("NFD").replace(/[^\w -]+/g, "").trim() + ".pdf";
  const html = message
    .trim()
    .split(/\n{2,}/)
    .map((x) => `<p>${echapper(x).replace(/\n/g, "<br/>")}</p>`)
    .join("");

  try {
    const transporteur = nodemailer.createTransport({ service: "gmail", auth: { user: GMAIL_USER, pass: motDePasse } });
    await transporteur.sendMail({
      from: `OGEC Services <${GMAIL_USER}>`,
      replyTo: "ogec.services@orange.fr",
      to: choix.emails,
      subject: `Planning prévisionnel ${annee} des visites d'entretien — ${r.client}${sitesEnvoi.length === 1 ? ` — ${sitesEnvoi[0].libelle}` : ""}`,
      html,
      attachments: [{ filename: nomFichier, content: pdf, contentType: "application/pdf" }],
    });
  } catch (e) {
    return { ok: false, erreur: messageErreur(e) };
  }

  const aujourdhui = new Date().toLocaleDateString("sv-SE", { timeZone: "Indian/Reunion" });
  for (const s of sitesEnvoi) {
    const chemin = `${s.id}/${crypto.randomUUID()}.pdf`;
    const { error: e1 } = await supabase.storage.from("courriers").upload(chemin, pdf, { contentType: "application/pdf" });
    const { error: e2 } = e1
      ? { error: e1 }
      : await supabase.from("courriers").insert({
          site_id: s.id,
          sens: "envoi",
          date_courrier: aujourdhui,
          objet: `Planning prévisionnel ${annee} des visites d'entretien`,
          correspondant: choix.emails.join(", "),
          fichier_path: chemin,
          fichier_nom: nomFichier,
          created_by: profile.name,
        });
    if (e2) {
      await signalerIncident({
        source: "mail",
        titre: `Prévisionnel ${annee} envoyé mais non rangé dans les courriers — ${r.client} ${s.libelle}`,
        detail: e2.message,
        lien: `/repertoire/clients/${s.id}/courriers`,
      });
    }
  }
  revalidatePath("/repertoire/clients", "layout");
  return { ok: true };
}
