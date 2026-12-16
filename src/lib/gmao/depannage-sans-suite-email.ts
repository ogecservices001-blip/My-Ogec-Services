import nodemailer from "nodemailer";

const GMAIL_USER = "ogecservices001@gmail.com";
const BUREAU_EMAIL = "ogec.services@orange.fr";

const echapper = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export async function envoyerDepannageSansSuite(params: {
  destinataires: string[];
  numero: string;
  clientNom: string;
  clientSite: string;
  equipements: string;
  dateDemande: string;
  texte: string;
  precision: string;
}): Promise<void> {
  const motDePasse = process.env.GMAIL_APP_PASSWORD;
  if (!motDePasse) throw new Error("Envoi email non configuré (GMAIL_APP_PASSWORD manquant).");

  const html = `
    <p>Bonjour,</p>
    <p>Concernant votre demande de dépannage <strong>n° ${echapper(params.numero)}</strong> du ${echapper(params.dateDemande)}${params.equipements ? ` (${echapper(params.equipements)})` : ""}, déclarée pour le site ${echapper([params.clientNom, params.clientSite].filter(Boolean).join(" — "))} :</p>
    <p>${echapper(params.texte)}</p>
    ${params.precision && params.texte !== params.precision ? `<p>${echapper(params.precision)}</p>` : ""}
    <p>Si vous pensez qu'il s'agit d'une erreur, merci de nous écrire à <strong>${BUREAU_EMAIL}</strong>.</p>
    <p>Cordialement,<br/>L'équipe OGEC Services</p>
  `;

  await nodemailer
    .createTransport({ service: "gmail", auth: { user: GMAIL_USER, pass: motDePasse } })
    .sendMail({
      from: `OGEC Services <${GMAIL_USER}>`,
      replyTo: BUREAU_EMAIL,
      to: params.destinataires,
      subject: `Demande de dépannage n° ${params.numero} — clôturée sans intervention`,
      html,
    });
}
