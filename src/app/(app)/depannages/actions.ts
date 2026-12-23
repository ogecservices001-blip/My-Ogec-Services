"use server";

import { validerDestinataires } from "@/lib/repertoire/contacts-courriel";
import { avecHeure } from "@/lib/depannage/heure";
import { lieuComplet, localisationsDe, motifComplet } from "@/lib/depannage/motifs";
import { createClient } from "@/lib/supabase/server";
import { requireAdmin, requireProfile } from "@/lib/auth";
import { notifierProfil } from "@/lib/notifications/push";
import { after } from "next/server";
import { revalidatePath } from "next/cache";
import { envoyerConfirmationDepannage } from "@/lib/gmao/depannage-confirmation-email";
import { telInternational } from "@/lib/format";
import type { ActionResult } from "@/lib/action-result";
import { adressesDemande } from "@/lib/depannage/adresses";
import { MOTIFS_SANS_SUITE, texteClientSansSuite } from "@/lib/depannage/sans-suite";
import { envoyerDepannageSansSuite } from "@/lib/gmao/depannage-sans-suite-email";

function deuxChiffres(n: number): string {
  return String(n).padStart(2, "0");
}

function formaterDateHeure(iso: string): string {
  const d = new Date(iso);
  return `${deuxChiffres(d.getDate())}/${deuxChiffres(d.getMonth() + 1)}/${d.getFullYear()}`;
}

function formaterDateJour(iso: string): string {
  const d = new Date(`${iso}T00:00:00`);
  return `${deuxChiffres(d.getDate())}/${deuxChiffres(d.getMonth() + 1)}/${d.getFullYear()}`;
}

/// Envoie au client l'email de confirmation/prise en compte (tableau
/// récapitulatif) — n'exige pas que le ticket soit marqué "traitée",
/// c'est une action indépendante.
export async function envoyerConfirmation(
  id: string,
  informationComplementaire: string,
  destinataires: string[],
): Promise<ActionResult> {
  await requireAdmin();
  const choix = validerDestinataires(destinataires);
  if (!choix.ok) return choix;
  const supabase = await createClient();

  const { data: demande, error: errD } = await supabase
    .from("demandes_depannage")
    .select("*")
    .eq("id", id)
    .single();
  if (errD || !demande) return { ok: false, erreur: "Demande introuvable." };

  const { data: site } = demande.site_id
    ? await supabase
        .from("sites")
        .select("n_affaire, code_postal, commune, adresse, interlocuteur_site, tel_fixe_interlocuteur_site, portable_interlocuteur_site")
        .eq("id", demande.site_id)
        .single()
    : { data: null };

  let intervenantTexte = "";
  if (demande.intervenant_id) {
    const { data: intervenant } = await supabase
      .from("profiles")
      .select("name, portable")
      .eq("id", demande.intervenant_id)
      .single();
    if (intervenant) intervenantTexte = [intervenant.name, telInternational(intervenant.portable)].filter(Boolean).join(" — ");
  }

  try {
    await envoyerConfirmationDepannage({
      destinataire: choix.emails,
      numero: demande.numero,
      nAffaire: site?.n_affaire ?? "",
      clientNom: demande.client_nom,
      clientSite: demande.client_site,
      dateDemande: formaterDateHeure(demande.date_creation),
      motif: motifComplet(demande),
      lieuPanne: lieuComplet(demande, await localisationsDe(supabase, demande)),
      equipements: demande.equipement_nom,
      numeroDemandeClient: demande.numero_demande_client,
      intervenant: intervenantTexte,
      dateInterventionPrevue: demande.date_intervention_prevue ? avecHeure(formaterDateJour(demande.date_intervention_prevue), demande.heure_intervention_prevue) : "",
      codePostal: site?.code_postal ?? "",
      commune: site?.commune ?? "",
      adresse: site?.adresse ?? "",
      interlocuteurSite: site?.interlocuteur_site ?? "",
      tel1: telInternational(site?.tel_fixe_interlocuteur_site ?? ""),
      tel2: telInternational(site?.portable_interlocuteur_site ?? ""),
      informationComplementaire,
    });
  } catch (e) {
    return { ok: false, erreur: e instanceof Error ? e.message : "Échec de l'envoi." };
  }

  await supabase
    .from("demandes_depannage")
    .update({ email_prise_en_compte_envoye_le: new Date().toISOString() })
    .eq("id", id);

  return { ok: true };
}

/// Enregistre que le lien WhatsApp a été ouvert pour ce ticket —
/// optimiste (on ne peut pas savoir si le message a réellement été
/// envoyé une fois WhatsApp ouvert), sert uniquement à afficher un
/// indicateur visuel "déjà contacté" sur le listing.
export async function marquerWhatsappEnvoye(id: string): Promise<ActionResult> {
  await requireAdmin();
  const supabase = await createClient();
  const { error } = await supabase
    .from("demandes_depannage")
    .update({ whatsapp_envoye_le: new Date().toISOString() })
    .eq("id", id);
  if (error) return { ok: false, erreur: error.message };
  return { ok: true };
}

/// Un technicien reprend un dépannage en cours, même assigné à un collègue
/// (il est à côté du site) : il en devient l'intervenant, le collègue est
/// prévenu. C'est la seule modification qu'un technicien fait sur un dépannage.
export async function prendreDepannage(id: string): Promise<ActionResult> {
  const profile = await requireProfile();
  if (profile.role !== "technicien") return { ok: false, erreur: "Réservé aux techniciens." };
  const supabase = await createClient();
  const { data: d } = await supabase.from("demandes_depannage").select("numero, statut, intervenant_id, client_nom, client_site").eq("id", id).single();
  if (!d) return { ok: false, erreur: "Dépannage introuvable." };
  if (d.statut === "traitee") return { ok: false, erreur: "Ce dépannage est déjà traité." };
  if (d.intervenant_id === profile.id) return { ok: true };
  const { error } = await supabase.from("demandes_depannage").update({ intervenant_id: profile.id }).eq("id", id);
  if (error) return { ok: false, erreur: error.message };
  const ancien = d.intervenant_id;
  if (ancien) {
    after(() =>
      notifierProfil(ancien, {
        titre: `Dépannage N°${d.numero} repris par ${profile.name}`,
        texte: [d.client_nom, d.client_site].filter(Boolean).join(" — "),
        url: "/depannages",
        tag: `depannage-${d.numero}`,
      }),
    );
  }
  revalidatePath("/depannages");
  revalidatePath("/");
  return { ok: true };
}

export async function classerSansSuite(
  id: string,
  motif: string,
  precision: string,
  prevenirClient: boolean,
): Promise<ActionResult & { message?: string }> {
  const profil = await requireAdmin();
  if (!MOTIFS_SANS_SUITE.includes(motif as (typeof MOTIFS_SANS_SUITE)[number])) return { ok: false, erreur: "Choisis un motif." };
  if (motif === "Autre" && !precision.trim()) return { ok: false, erreur: "Précise le motif." };
  const supabase = await createClient();
  const { data: demande } = await supabase.from("demandes_depannage").select("*").eq("id", id).single();
  if (!demande) return { ok: false, erreur: "Demande introuvable." };
  if (demande.bon_intervention_id) return { ok: false, erreur: "Un BI existe déjà pour ce dépannage : il ne peut pas être classé sans suite." };

  let message = "Dépannage classé sans suite.";
  if (prevenirClient) {
    const destinataires = adressesDemande(demande.email);
    if (destinataires.length === 0) return { ok: false, erreur: "Aucune adresse mail sur la demande : décoche « Prévenir le client »." };
    try {
      await envoyerDepannageSansSuite({
        destinataires,
        numero: demande.numero,
        clientNom: demande.client_nom,
        clientSite: demande.client_site,
        equipements: demande.equipement_nom,
        dateDemande: new Date(demande.date_creation).toLocaleDateString("fr-FR", { timeZone: "Indian/Reunion" }),
        texte: texteClientSansSuite(motif, precision.trim()),
        precision: precision.trim(),
      });
      message = `Dépannage classé sans suite. Le client a été prévenu (${destinataires.join(", ")}).`;
    } catch (e) {
      return { ok: false, erreur: `Mail non envoyé, rien n'a été modifié : ${e instanceof Error ? e.message : "erreur"}` };
    }
  }

  const maintenant = new Date().toISOString();
  const { error } = await supabase
    .from("demandes_depannage")
    .update({
      statut: "traitee",
      date_traitement: maintenant,
      sans_suite_motif: motif === "Autre" ? precision.trim() : precision.trim() ? `${motif} — ${precision.trim()}` : motif,
      sans_suite_le: maintenant,
      sans_suite_par: profil.id,
    })
    .eq("id", id);
  if (error) return { ok: false, erreur: error.message };

  revalidatePath("/depannages");
  revalidatePath("/depannages/traitees");
  revalidatePath("/planning", "layout");
  revalidatePath("/");
  return { ok: true, message };
}

export async function rouvrirDepannage(id: string): Promise<ActionResult> {
  await requireAdmin();
  const supabase = await createClient();
  const { error } = await supabase
    .from("demandes_depannage")
    .update({ statut: "nouvelle", date_traitement: null, sans_suite_motif: "", sans_suite_le: null, sans_suite_par: null })
    .eq("id", id)
    .not("sans_suite_le", "is", null);
  if (error) return { ok: false, erreur: error.message };
  revalidatePath("/depannages");
  revalidatePath("/depannages/traitees");
  revalidatePath("/planning", "layout");
  revalidatePath("/");
  return { ok: true };
}
