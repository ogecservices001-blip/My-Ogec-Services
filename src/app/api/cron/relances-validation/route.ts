import { NextResponse, type NextRequest } from "next/server";
import { messageErreur, signalerIncident } from "@/lib/incidents";
import { createAdminClient } from "@/lib/supabase/admin";
import { joursOuvresEcoules, lienValidation } from "@/lib/planning/validation";
import { ajouterHistorique } from "@/lib/planning/validation-historique";
import { envoyerAlerteBureau, envoyerRelance, type InfosDemande, type JourDemande } from "@/lib/planning/validation-email";

const DELAI_JOURS_OUVRES = 3;

/// Relances des demandes de validation client sans réponse, lancée chaque
/// matin par Vercel Cron. Idempotente : chaque relance est datée en base et
/// n'est jamais renvoyée, un appel en trop ne fait rien.
export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ erreur: "Non autorisé" }, { status: 401 });
  }
  const admin = createAdminClient();
  const maintenant = new Date();
  const aujourdhui = maintenant.toISOString().slice(0, 10);
  const [{ data: demandes }, { data: feries }] = await Promise.all([
    admin.from("demandes_validation_client").select("*").eq("statut", "attente"),
    admin.from("jours_feries").select("date"),
  ]);
  const joursFeries = (feries ?? []).map((f) => f.date);
  const bilan = { relance1: 0, relance2: 0, sansReponse: 0, erreurs: 0 };

  const lots = new Map<string, NonNullable<typeof demandes>>();
  for (const x of demandes ?? []) {
    const cle = x.envoi_id ?? x.id;
    lots.set(cle, [...(lots.get(cle) ?? []), x]);
  }

  for (const lot of lots.values()) {
    const d = lot[0];
    const joursLot = [...new Map(lot.flatMap((x) => (x.jours as JourDemande[]) ?? []).map((j) => [j.date, j])).values()].sort((a, b) => a.date.localeCompare(b.date));
    const infos: InfosDemande = {
      client_nom: d.client_nom,
      site: d.site,
      objet: d.objet,
      jours: joursLot,
      ...(d.envoi_id ? { groupes: [...lot].sort((a, b) => a.groupe.localeCompare(b.groupe, "fr")).map((x) => ({ nom: x.groupe, jours: (x.jours as JourDemande[]) ?? [] })) } : {}),
    };
    const derniere = infos.jours[infos.jours.length - 1]?.date ?? "";
    if (derniere && derniere < aujourdhui) continue;
    const ecoules = (depuis: string) => joursOuvresEcoules(new Date(depuis), maintenant, joursFeries);
    const marquer = async (maj: { relance1_le?: string; relance2_le?: string; sans_reponse_le?: string }, entree: Parameters<typeof ajouterHistorique>[2]) => {
      for (const x of lot) {
        await admin.from("demandes_validation_client").update(maj).eq("id", x.id);
        await ajouterHistorique(admin, x.id, entree);
      }
    };
    try {
      if (!d.relance1_le && ecoules(d.envoye_le) >= DELAI_JOURS_OUVRES) {
        await envoyerRelance({ destinataire: d.destinataire_email, nom: d.destinataire_nom, lien: lienValidation(d.token), infos, numero: 1 });
        await marquer({ relance1_le: maintenant.toISOString() }, { evenement: "relance_auto", par: "Automatique", detail: `1re relance — ${d.destinataire_email}` });
        bilan.relance1++;
      } else if (d.relance1_le && !d.relance2_le && ecoules(d.relance1_le) >= DELAI_JOURS_OUVRES) {
        await envoyerRelance({ destinataire: d.destinataire_email, nom: d.destinataire_nom, lien: lienValidation(d.token), infos, numero: 2 });
        await marquer({ relance2_le: maintenant.toISOString() }, { evenement: "relance_auto", par: "Automatique", detail: `2e relance — ${d.destinataire_email}` });
        bilan.relance2++;
      } else if (d.relance2_le && !d.sans_reponse_le && ecoules(d.relance2_le) >= DELAI_JOURS_OUVRES) {
        await envoyerAlerteBureau({
          infos,
          evenement: "sans_reponse",
          destinataire: [d.destinataire_nom, d.destinataire_email].filter(Boolean).join(" — "),
        });
        await marquer({ sans_reponse_le: maintenant.toISOString() }, { evenement: "sans_reponse", par: "Automatique" });
        bilan.sansReponse++;
      }
    } catch (e) {
      bilan.erreurs++;
      await signalerIncident({
        source: "relance_auto",
        titre: `Relance automatique en échec — ${[d.client_nom, d.site].filter(Boolean).join(" — ")}`,
        detail: `${d.destinataire_email}
${messageErreur(e)}`,
        lien: "/planning/point-rdv-client",
      });
    }
  }
  return NextResponse.json(bilan);
}
