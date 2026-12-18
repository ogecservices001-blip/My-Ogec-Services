import nodemailer from "nodemailer";
import type { Tables } from "@/lib/types";
import { formaterDate } from "@/lib/format";

type Devis = Tables<"devis">;

const GMAIL_USER = "ogecservices001@gmail.com";

/// Envoie le devis au client, PDF en pièce jointe — même mécanisme
/// Gmail que l'envoi des commandes fournisseur (@/lib/commandes-fournisseur/email),
/// déclenché manuellement par le bureau (voir envoyerDevisParEmail).
export async function envoyerDevis(params: {
  devis: Devis;
  site: { nom: string; site: string } | null;
  destinataire: string | string[];
  pdfBytes: Buffer;
  piecesJointes?: { filename: string; content: Buffer; contentType: string }[];
  biJoint?: { numero: string; date: string | null } | null;
  message?: string;
}): Promise<void> {
  const { devis, site, destinataire, pdfBytes, piecesJointes = [], biJoint, message } = params;
  const motDePasse = process.env.GMAIL_APP_PASSWORD;
  if (!motDePasse) throw new Error("Envoi email non configuré (GMAIL_APP_PASSWORD manquant).");

  const echapper = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const html = message
    ? message
        .split(/\n{2,}/)
        .map((p) => `<p>${echapper(p).replace(/\n/g, "<br/>")}</p>`)
        .join("")
    : `
    <p>Bonjour,</p>
    <p>Veuillez trouver ci-joint notre devis ${devis.numero}${site ? ` concernant ${[site.nom, site.site].filter(Boolean).join(" — ")}` : ""}.</p>${biJoint ? `
    <p>Ce devis fait suite à notre intervention${biJoint.date ? ` du ${formaterDate(biJoint.date)}` : ""} (bon d'intervention ${biJoint.numero} joint, avec les photos).</p>` : ""}
    <p>Nous restons à votre disposition pour toute question.</p>
    <p>Cordialement,<br/>${devis.redacteur}<br/>OGEC Services</p>
  `;

  const transporteur = nodemailer.createTransport({
    service: "gmail",
    auth: { user: GMAIL_USER, pass: motDePasse },
  });

  await transporteur.sendMail({
    from: `OGEC Services <${GMAIL_USER}>`,
    replyTo: "ogec.services@orange.fr",
    to: destinataire,
    subject: `Devis ${devis.numero}${devis.libelle ? ` — ${devis.libelle}` : ""}`,
    html,
    attachments: [{ filename: `${devis.numero || "devis"}.pdf`, content: pdfBytes, contentType: "application/pdf" }, ...piecesJointes],
  });
}
