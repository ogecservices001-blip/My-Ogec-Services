"use server";

import { messageErreur, signalerIncident } from "@/lib/incidents";
import { createAdminClient } from "@/lib/supabase/admin";
import { estJourOuvre, type DateProposee } from "@/lib/planning/periode";
import { ajouterHistorique } from "@/lib/planning/validation-historique";
import { demandeClientDesCreneaux } from "@/lib/planning/intervenants-demande";
import { envoyerAccuseClient, envoyerAlerteBureau, type InfosDemande, type JourDemande } from "@/lib/planning/validation-email";

/// Page publique de validation d'un créneau par le client : seul le jeton
/// (aléatoire, impossible à deviner) donne accès à SA demande.

export type StatutPublic = "attente" | "valide" | "autre_date" | "remplacee" | "refuse";

export type BlocPublic = { id: string; groupe: string; jours: JourDemande[]; statut: StatutPublic; expiree: boolean };

export type DemandePublique = {
  nom: string;
  infos: InfosDemande;
  statut: StatutPublic;
  blocs: BlocPublic[];
  expiree: boolean;
  datePropose: string | null;
  joursFeries: string[];
  demain: string;
};

const jetonValide = (t: string) => /^[0-9a-f-]{36}$/i.test(t);
const aujourdhui = () => new Date().toISOString().slice(0, 10);

async function charger(token: string) {
  if (!jetonValide(token)) return null;
  const admin = createAdminClient();
  const { data } = await admin.from("demandes_validation_client").select("*").eq("token", token).single();
  return data ? { admin, d: data } : null;
}

function infosDe(d: { client_nom: string; site: string; objet: string; jours: unknown; groupe?: string; envoi_id?: string | null }): InfosDemande {
  const jours = (d.jours as JourDemande[]) ?? [];
  return { client_nom: d.client_nom, site: d.site, objet: d.objet, jours, ...(d.envoi_id && d.groupe ? { groupes: [{ nom: d.groupe, jours }] } : {}) };
}

const derniereDate = (jours: JourDemande[]) => [...jours].map((j) => j.date).sort().pop() ?? "";

export async function chargerDemandePublique(token: string): Promise<DemandePublique | null> {
  const r = await charger(token);
  if (!r) return null;
  const { data: lot } = r.d.envoi_id
    ? await r.admin.from("demandes_validation_client").select("*").eq("envoi_id", r.d.envoi_id).order("groupe")
    : { data: [] };
  const blocs: BlocPublic[] = (lot ?? []).map((x) => {
    const jours = (x.jours as JourDemande[]) ?? [];
    const fin = derniereDate(jours);
    return { id: x.id, groupe: x.groupe, jours, statut: x.statut as StatutPublic, expiree: Boolean(fin) && fin < aujourdhui() };
  });
  const infos = blocs.length
    ? {
        ...infosDe({ ...r.d, envoi_id: null }),
        jours: [...new Map(blocs.flatMap((b) => b.jours).map((j) => [j.date, j])).values()].sort((a, b) => a.date.localeCompare(b.date)),
      }
    : infosDe(r.d);
  const derniere = derniereDate(infos.jours);
  const { data: feries } = await r.admin.from("jours_feries").select("date").gte("date", aujourdhui());
  return {
    nom: r.d.destinataire_nom,
    infos,
    blocs,
    statut: r.d.statut as StatutPublic,
    expiree: Boolean(derniere) && derniere < aujourdhui(),
    datePropose: r.d.date_proposee,
    joursFeries: (feries ?? []).map((f) => f.date),
    demain: new Date(Date.now() + 86400000).toISOString().slice(0, 10),
  };
}

export async function repondreDemande(
  token: string,
  reponse: { accepte: true } | { accepte: false; dates: DateProposee[]; commentaire: string } | { refuse: true; commentaire: string },
  demandeId?: string,
): Promise<{ ok: true } | { ok: false; erreur: string }> {
  const r = await charger(token);
  if (!r) return { ok: false, erreur: "Lien introuvable." };
  const { admin } = r;
  let d = r.d;
  if (demandeId && demandeId !== d.id) {
    if (!d.envoi_id) return { ok: false, erreur: "Lien introuvable." };
    const { data: autre } = await admin.from("demandes_validation_client").select("*").eq("id", demandeId).eq("envoi_id", d.envoi_id).single();
    if (!autre) return { ok: false, erreur: "Lien introuvable." };
    d = autre;
  }
  if (d.statut !== "attente") return { ok: false, erreur: "Cette proposition a déjà reçu une réponse." };
  const infos = infosDe(d);
  const derniere = derniereDate(infos.jours);
  if (derniere && derniere < aujourdhui()) return { ok: false, erreur: "Cette proposition a expiré." };

  if ("refuse" in reponse) {
    const { error } = await admin
      .from("demandes_validation_client")
      .update({ statut: "refuse", reponse_le: new Date().toISOString(), commentaire: reponse.commentaire.trim().slice(0, 1000) })
      .eq("id", d.id)
      .eq("statut", "attente");
    if (error) return { ok: false, erreur: "Enregistrement impossible, réessayez plus tard." };
    await ajouterHistorique(admin, d.id, {
      evenement: "reponse_refus",
      par: [d.destinataire_nom, "client"].filter(Boolean).join(", "),
      detail: reponse.commentaire.trim() || undefined,
    });
    try {
      await envoyerAccuseClient({ destinataire: d.destinataire_email, nom: d.destinataire_nom, infos, reponse: "refuse" });
      await envoyerAlerteBureau({
        infos,
        evenement: "refuse",
        destinataire: [d.destinataire_nom, d.destinataire_email].filter(Boolean).join(" — "),
        commentaire: reponse.commentaire,
      });
    } catch (e) {
      await signalerIncident({
        source: "mail",
        titre: `Refus du client sur un créneau : mail non envoyé — ${[d.client_nom, d.site].filter(Boolean).join(" — ")}`,
        detail: `${d.destinataire_email}
${messageErreur(e)}`,
        lien: "/planning/point-rdv-client",
      });
    }
    return { ok: true };
  }

  if (reponse.accepte) {
    const { error } = await admin
      .from("demandes_validation_client")
      .update({ statut: "valide", reponse_le: new Date().toISOString() })
      .eq("id", d.id)
      .eq("statut", "attente");
    if (error) return { ok: false, erreur: "Enregistrement impossible, réessayez plus tard." };
  } else {
    const nbJours = Math.max(1, infos.jours.length);
    if (reponse.dates.length !== nbJours) return { ok: false, erreur: `Proposez ${nbJours} date${nbJours > 1 ? "s" : ""}.` };
    const { data: feries } = await admin.from("jours_feries").select("date").gte("date", aujourdhui());
    const listeFeries = (feries ?? []).map((f) => f.date);
    const dates: DateProposee[] = [];
    for (const [i, d] of reponse.dates.entries()) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(d.date) || d.date <= aujourdhui()) return { ok: false, erreur: `Jour ${i + 1} : choisissez une date à venir.` };
      if (!estJourOuvre(d.date, listeFeries)) return { ok: false, erreur: `Jour ${i + 1} : choisissez un jour de semaine, hors jour férié.` };
      if (i > 0 && d.date <= dates[i - 1].date) return { ok: false, erreur: `Le jour ${i + 1} doit être après le jour ${i}.` };
      const heure = typeof d.heure === "string" && /^\d{2}:\d{2}$/.test(d.heure) ? d.heure : "";
      dates.push({ date: d.date, moment: ["matin", "apres_midi"].includes(d.moment) ? d.moment : "", ...(heure ? { heure } : {}) });
    }
    const { error } = await admin
      .from("demandes_validation_client")
      .update({
        statut: "autre_date",
        reponse_le: new Date().toISOString(),
        date_proposee: dates[0].date,
        moment: dates[0].moment,
        dates_proposees: dates,
        commentaire: reponse.commentaire.trim().slice(0, 1000),
      })
      .eq("id", d.id)
      .eq("statut", "attente");
    if (error) return { ok: false, erreur: "Enregistrement impossible, réessayez plus tard." };
  }

  await ajouterHistorique(admin, d.id, {
    evenement: reponse.accepte ? "reponse_valide" : "reponse_autre_date",
    par: [d.destinataire_nom, "client"].filter(Boolean).join(", "),
    detail: reponse.accepte
      ? undefined
      : [
          reponse.dates
            .map(
              (x) =>
                x.date.split("-").reverse().join("/") +
                (typeof x.heure === "string" && /^\d{2}:\d{2}$/.test(x.heure) ? ` à ${x.heure.replace(":", "h")}` : "") +
                (x.moment ? ` (${x.moment === "matin" ? "matin" : "après-midi"})` : ""),
            )
            .join(", "),
          reponse.commentaire.trim(),
        ]
          .filter(Boolean)
          .join(" — "),
  });

  try {
    await envoyerAccuseClient({
      destinataire: d.destinataire_email,
      nom: d.destinataire_nom,
      infos: { ...infos, demandeClient: await demandeClientDesCreneaux(admin, (d.creneau_ids as string[]) ?? []) },
      reponse: reponse.accepte ? "valide" : "autre_date",
      proposees: reponse.accepte ? undefined : reponse.dates,
    });
    await envoyerAlerteBureau({
      infos,
      evenement: reponse.accepte ? "valide" : "autre_date",
      destinataire: [d.destinataire_nom, d.destinataire_email].filter(Boolean).join(" — "),
      proposees: reponse.accepte ? undefined : reponse.dates,
      commentaire: reponse.accepte ? undefined : reponse.commentaire,
    });
  } catch (e) {
    // La réponse est enregistrée ; seuls les mails ont échoué.
    await signalerIncident({
      source: "mail",
      titre: `Réponse du client sur un créneau : mail non envoyé — ${[d.client_nom, d.site].filter(Boolean).join(" — ")}`,
      detail: `${reponse.accepte ? "Créneau accepté" : "Autre date proposée"} par ${d.destinataire_email}
${messageErreur(e)}`,
      lien: "/planning/point-rdv-client",
    });
  }
  return { ok: true };
}
