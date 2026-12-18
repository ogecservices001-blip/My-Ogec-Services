import nodemailer from "nodemailer";
import { URL_APPLI } from "@/lib/planning/validation";
import { formuleBonjour } from "@/lib/formule-politesse";

const GMAIL_USER = "ogecservices001@gmail.com";
const BUREAU_EMAIL = "ogec.services@orange.fr";

function transporteur() {
  const motDePasse = process.env.GMAIL_APP_PASSWORD;
  if (!motDePasse) throw new Error("Envoi email non configuré (GMAIL_APP_PASSWORD manquant).");
  return nodemailer.createTransport({ service: "gmail", auth: { user: GMAIL_USER, pass: motDePasse } });
}

const echapper = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export const lienConnexion = (jeton: string) => `${URL_APPLI.replace(/\/$/, "")}/mon-contrat/connexion?t=${encodeURIComponent(jeton)}`;

const bouton = (href: string, texte: string) =>
  `<p><a href="${href}" style="display:inline-block;padding:11px 20px;background:#4f9a41;color:#fff;border-radius:8px;text-decoration:none;font-weight:bold">${texte}</a></p>`;

/// Lien de connexion demandé par le client.
export async function envoyerLienConnexion(destinataire: string, jeton: string): Promise<void> {
  await transporteur().sendMail({
    from: `OGEC Services <${GMAIL_USER}>`,
    replyTo: BUREAU_EMAIL,
    to: destinataire,
    subject: "Votre lien de connexion — Mon contrat OGEC",
    html: `
      <p>Bonjour,</p>
      <p>Voici votre lien de connexion à <strong>Mon contrat OGEC</strong>.</p>
      ${bouton(lienConnexion(jeton), "Accéder à Mon contrat OGEC")}
      <p>Ce lien est valable 30 minutes et ne sert qu'une fois. Vous resterez ensuite connecté 90 jours sur cet appareil.</p>
      <p>Si vous n'êtes pas à l'origine de cette demande, ignorez simplement ce message.</p>
      <p>Cordialement,<br/>L'équipe OGEC Services</p>
    `,
  });
}

/// Invitation envoyée par le bureau à l'activation d'un contact.
export async function envoyerInvitation(params: { destinataire: string; nom: string; site: string; jeton: string }): Promise<void> {
  await transporteur().sendMail({
    from: `OGEC Services <${GMAIL_USER}>`,
    replyTo: BUREAU_EMAIL,
    to: params.destinataire,
    subject: "OGEC Services vous ouvre votre espace « Mon contrat OGEC »",
    html: `
      <p>${echapper(formuleBonjour(params.nom))}</p>
      <p>OGEC Services vous ouvre l'accès à <strong>Mon contrat OGEC</strong> pour le site <strong>${echapper(params.site)}</strong>.</p>
      <p>Vous y retrouvez vos prochains passages, l'historique des visites d'entretien et leurs rapports, à tout moment.</p>
      ${bouton(lienConnexion(params.jeton), "Découvrir mon espace")}
      <p>Ce lien est valable 7 jours et ne sert qu'une fois. Par la suite, il vous suffira de saisir votre adresse email sur la page de connexion pour recevoir un nouveau lien :<br/>
      <a href="${URL_APPLI.replace(/\/$/, "")}/mon-contrat">${URL_APPLI.replace(/\/$/, "")}/mon-contrat</a></p>
      <p>Pour toute question : ${BUREAU_EMAIL}</p>
      <p>Cordialement,<br/>L'équipe OGEC Services</p>
    `,
  });
}

/// Accord de devis donné en ligne : confirmation au client (PDF joint) et
/// avis au bureau.
export async function envoyerAccordDevis(params: {
  client: string;
  emailClient: string;
  nom: string;
  qualite: string;
  numeroDevis: string;
  objet: string;
  site: string;
  pdf: Uint8Array;
  nomFichier: string;
}): Promise<void> {
  const piece = [{ filename: params.nomFichier, content: Buffer.from(params.pdf), contentType: "application/pdf" }];
  await transporteur().sendMail({
    from: `OGEC Services <${GMAIL_USER}>`,
    replyTo: BUREAU_EMAIL,
    to: params.emailClient,
    subject: `Votre accord pour le devis ${params.numeroDevis} — OGEC Services`,
    html: `
      <p>${echapper(formuleBonjour(params.nom))}</p>
      <p>Nous avons bien reçu votre accord pour le devis <strong>${echapper(params.numeroDevis)}</strong>${params.objet ? ` (${echapper(params.objet)})` : ""}. Merci de votre confiance.</p>
      <p>Vous trouverez ci-joint votre bon pour accord signé. Nous revenons vers vous pour planifier les travaux.</p>
      <p>Cordialement,<br/>L'équipe OGEC Services</p>
    `,
    attachments: piece,
  });
  await transporteur().sendMail({
    from: `OGEC Services <${GMAIL_USER}>`,
    replyTo: params.emailClient,
    to: BUREAU_EMAIL,
    subject: `Devis ${params.numeroDevis} accepté en ligne — ${params.site}`,
    text: `Le devis ${params.numeroDevis}${params.objet ? ` (${params.objet})` : ""} a été accepté en ligne depuis Mon contrat OGEC.

Site : ${params.site}
Signé par : ${params.nom}${params.qualite ? ` (${params.qualite})` : ""} — ${params.emailClient}

Le devis est passé « Commandé ». Le bon pour accord est joint et rangé dans les commandes client du devis.`,
    attachments: piece,
  });
}
