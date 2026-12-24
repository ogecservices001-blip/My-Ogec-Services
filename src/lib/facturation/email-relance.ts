import nodemailer from "nodemailer";

const GMAIL_USER = "ogecservices001@gmail.com";

export async function envoyerMailRelance(params: {
  destinataires: string[];
  sujet: string;
  corps: string;
  piecesJointes?: { filename: string; content: Buffer; contentType: string }[];
}): Promise<void> {
  const motDePasse = process.env.GMAIL_APP_PASSWORD;
  if (!motDePasse) throw new Error("Envoi email non configuré (GMAIL_APP_PASSWORD manquant).");
  const echapper = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const html = params.corps
    .split(/\n{2,}/)
    .map((p) => `<p>${echapper(p).replace(/\n/g, "<br/>")}</p>`)
    .join("");
  const transporteur = nodemailer.createTransport({ service: "gmail", auth: { user: GMAIL_USER, pass: motDePasse } });
  await transporteur.sendMail({
    from: `OGEC Services <${GMAIL_USER}>`,
    replyTo: "ogec.services@orange.fr",
    to: params.destinataires,
    bcc: "ogec.services@orange.fr",
    subject: params.sujet,
    text: params.corps,
    html,
    attachments: params.piecesJointes ?? [],
  });
}
