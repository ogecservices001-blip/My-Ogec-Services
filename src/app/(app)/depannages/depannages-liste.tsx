"use client";

import { useFiltreClientSite } from "@/components/filtre-client-site";
import { avecHeure } from "@/lib/depannage/heure";
import { lieuComplet, motifComplet } from "@/lib/depannage/motifs";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Download, MessageCircle, Mail, X, Wrench, Pencil, Hand } from "lucide-react";
import type { Tables } from "@/lib/types";
import { Tableur, type ColonneTableur } from "@/components/tableur";
import { ChoixDestinataires, useDestinataires } from "@/components/choix-destinataires";
import { adressesDemande } from "@/lib/depannage/adresses";
import { envoyerConfirmation, marquerWhatsappEnvoye, prendreDepannage } from "./actions";
import type { DevisEnCours } from "@/lib/devis/en-cours";
import { LABEL_STATUT_DEVIS } from "@/app/(app)/devis/statut";
import { telInternational, formaterDateHeure } from "@/lib/format";

function deuxChiffres(n: number): string {
  return String(n).padStart(2, "0");
}

function formaterDelaiEntre(debut: string, fin: string | null): string {
  if (!fin) return "";
  const heures = (new Date(fin).getTime() - new Date(debut).getTime()) / 3_600_000;
  if (heures < 1) return `${Math.round(heures * 60)} min`;
  if (heures < 24) return `${heures.toFixed(1)} h`;
  return `${Math.floor(heures / 24)} j ${Math.round(heures % 24)} h`;
}

function formaterDate(iso: string): string {
  const d = new Date(`${iso}T00:00:00`);
  return `${deuxChiffres(d.getDate())}/${deuxChiffres(d.getMonth() + 1)}/${d.getFullYear()}`;
}

/// Lien wa.me : numéro international sans "+" ni espaces.
function lienWhatsapp(portable: string, texte: string): string | null {
  const numero = telInternational(portable).replace(/[^\d]/g, "");
  if (!numero) return null;
  return `https://wa.me/${numero}?text=${encodeURIComponent(texte)}`;
}

type TechniciensParId = Record<string, { name: string; portable: string }>;
type ContactsParSite = Record<string, { nom: string; tel: string; adresse?: string }>;

function CelluleSite({ d, adresse }: { d: Tables<"demandes_depannage">; adresse?: string }) {
  return (
    <div>
      <p>{[d.client_nom, d.client_site].filter(Boolean).join(" — ")}</p>
      {adresse && <p className="text-xs text-slate-500">{adresse}</p>}
    </div>
  );
}

function CelluleEquipement({ d, lieu }: { d: Tables<"demandes_depannage">; lieu: string }) {
  return (
    <div>
      {d.equipement_nom && <p className="font-bold uppercase text-blue-700">{d.equipement_nom}</p>}
      {lieu && <p className="whitespace-pre-line text-xs text-slate-500">{lieu}</p>}
    </div>
  );
}

const COLONNES_EN_COURS: ColonneTableur[] = [
  { titre: "Statut" },
  { titre: "N°" },
  { titre: "Client — Site" },
  { titre: "Équipement" },
  { titre: "Motif" },
  { titre: "Devis en cours" },
  { titre: "Créé le" },
  { titre: "Intervenant" },
  { titre: "Date prévue" },
  { titre: "" },
];

const COLONNES_TRAITEES: ColonneTableur[] = [
  { titre: "N°" },
  { titre: "Client — Site" },
  { titre: "Équipement" },
  { titre: "Motif" },
  { titre: "Créé le" },
  { titre: "Traité le" },
  { titre: "Technicien" },
  { titre: "BI" },
  { titre: "Délai", droite: true },
];

export function DepannagesListe({
  demandes,
  techniciensParId,
  contactsParSite = {},
  isAdmin,
  vue,
  devisEnCours,
  brouillonBiParDepannageId = {},
  moiId,
  localisations = {},
  numeroBi = {},
}: {
  demandes: Tables<"demandes_depannage">[];
  techniciensParId: TechniciensParId;
  contactsParSite?: ContactsParSite;
  isAdmin: boolean;
  vue: "en_cours" | "traitees";
  devisEnCours: Record<string, DevisEnCours[]>;
  brouillonBiParDepannageId?: Record<string, string>;
  /// Technicien connecté : peut reprendre un dépannage d'un collègue.
  moiId?: string;
  localisations?: Record<string, string>;
  numeroBi?: Record<string, string>;
}) {
  const localisationParId = new Map(Object.entries(localisations));
  const lieuDe = (d: Tables<"demandes_depannage">, separateur: string) => lieuComplet(d, localisationParId, separateur);
  const enCours = demandes.filter((d) => d.statut !== "traitee");
  const traitees = demandes.filter((d) => d.statut === "traitee");
  const { filtrees, bloc } = useFiltreClientSite(vue === "en_cours" ? enCours : traitees, (d) => ({ client: d.client_nom, site: d.client_site }), "depannages");
  const [modaleId, setModaleId] = useState<string | null>(null);
  const demandeModale = demandes.find((d) => d.id === modaleId);
  const router = useRouter();
  const [, startTransitionWhatsapp] = useTransition();

  const [prise, startPrise] = useTransition();
  function prendre(id: string, collegue?: string) {
    if (collegue && !window.confirm(`Reprendre ce dépannage à ${collegue} ? Il sera prévenu.`)) return;
    startPrise(async () => {
      const r = await prendreDepannage(id);
      if (!r.ok) window.alert(r.erreur);
      router.refresh();
    });
  }

  function ouvrirWhatsapp(id: string, lien: string) {
    window.open(lien, "_blank", "noopener,noreferrer");
    startTransitionWhatsapp(async () => {
      await marquerWhatsappEnvoye(id);
      router.refresh();
    });
  }

  return (
    <div>
      <div className="mb-4 flex items-center justify-between">
        <div>
          <h1 className="mb-1 text-2xl font-bold tracking-tight text-slate-900">
            {vue === "en_cours" ? "Dépannages en cours" : "Dépannages traités"}
          </h1>
        </div>
        <div className="flex items-center gap-2">
          {isAdmin && (
            // eslint-disable-next-line @next/next/no-html-link-for-pages -- téléchargement de fichier, pas une page interne
            <a
              href="/depannages/export"
              className="inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3 py-2.5 text-sm font-semibold transition text-white shadow-sm bg-emerald-600 hover:bg-emerald-700"
              title="Exporter en Excel (format Chrono Dépannage)"
            >
              <Download className="h-4 w-4" strokeWidth={2.25} />
            </a>
          )}
        </div>
      </div>

      {bloc}
      {vue === "traitees" ? (
        <Tableur
          colonnes={COLONNES_TRAITEES}
          lignes={filtrees.map((d) => [
            isAdmin ? (
              <Link key="numero" href={`/depannages/${d.id}`} className="font-bold text-slate-900 hover:underline">
                {d.numero}
              </Link>
            ) : (
              <span key="numero" className="font-bold text-slate-900">
                {d.numero}
              </span>
            ),
            <CelluleSite key="site" d={d} adresse={d.site_id ? contactsParSite[d.site_id]?.adresse : undefined} />,
            <CelluleEquipement key="equipement" d={d} lieu={lieuDe(d, "\n")} />,
            motifComplet(d, " / "),
            formaterDateHeure(d.date_creation),
            d.sans_suite_le ? (
              <span key="traite" className="flex flex-col gap-0.5">
                <span className="w-fit rounded-full bg-slate-200 px-2 py-0.5 text-[11px] font-bold text-slate-700">Sans suite</span>
                <span className="text-xs text-slate-500">{formaterDateHeure(d.sans_suite_le)} — {d.sans_suite_motif}</span>
              </span>
            ) : d.date_traitement ? (
              formaterDateHeure(d.date_traitement)
            ) : (
              ""
            ),
            d.intervenant_id ? (techniciensParId[d.intervenant_id]?.name ?? "") : "",
            d.bon_intervention_id && numeroBi[d.bon_intervention_id] ? (
              <Link key="bi" href={`/bi/${d.bon_intervention_id}`} className="whitespace-nowrap font-semibold text-violet-700 hover:underline">
                {numeroBi[d.bon_intervention_id]}
              </Link>
            ) : (
              ""
            ),
            formaterDelaiEntre(d.date_creation, d.date_traitement),
          ])}
          valeurs={filtrees.map((d) => [
            d.numero,
            [d.client_nom, d.client_site].filter(Boolean).join(" — "),
            [d.equipement_nom, lieuDe(d, " / ")].filter(Boolean).join(" — "),
            motifComplet(d, " / "),
            formaterDateHeure(d.date_creation),
            d.sans_suite_le ? "Sans suite" : d.date_traitement ? formaterDateHeure(d.date_traitement) : "",
            d.intervenant_id ? (techniciensParId[d.intervenant_id]?.name ?? "") : "",
            d.bon_intervention_id ? (numeroBi[d.bon_intervention_id] ?? "") : "",
          ])}
          vide="Aucun dépannage traité"
        />
      ) : (
        <Tableur
          colonnes={COLONNES_EN_COURS}
          lignes={filtrees.map((d) => {
            const intervenant = d.intervenant_id ? techniciensParId[d.intervenant_id] : undefined;
            const contact = d.site_id ? contactsParSite[d.site_id] : undefined;
            const devis = [d.equipement_id, ...(d.equipements_supplementaires ?? [])]
              .flatMap((idEq) => (idEq ? (devisEnCours[idEq] ?? []) : []))
              .filter((dv, i, tous) => tous.findIndex((x) => x.numero === dv.numero) === i);
            const messageWhatsapp = `Dépannage N°${d.numero} — ${[d.client_nom, d.client_site].filter(Boolean).join(" — ")}\n${d.equipement_nom ? `${d.equipement_nom.includes(", ") ? "Équipements" : "Équipement"} : ${d.equipement_nom}\n` : ""}${lieuDe(d, " / ") ? `Lieu : ${lieuDe(d, " / ")}\n` : ""}${contact?.nom ? `Contact : ${contact.nom}\n` : ""}${contact?.tel ? `Tél : ${telInternational(contact.tel)}\n` : ""}Motif : ${motifComplet(d)}`;
            const whatsapp = isAdmin && intervenant?.portable ? lienWhatsapp(intervenant.portable, messageWhatsapp) : null;
            const libelleStatut = intervenant ? "En cours" : "Nouveau";
            return [
              <span key="statut" className={!intervenant ? "font-bold text-red-700" : "font-semibold text-green-700"}>
                {libelleStatut}
              </span>,
              isAdmin ? (
              <Link key="numero" href={`/depannages/${d.id}`} className="font-bold text-slate-900 hover:underline">
                {d.numero}
              </Link>
            ) : (
              <span key="numero" className="font-bold text-slate-900">
                {d.numero}
              </span>
            ),
              <CelluleSite key="site" d={d} adresse={contact?.adresse} />,
              <CelluleEquipement key="equipement" d={d} lieu={lieuDe(d, "\n")} />,
              motifComplet(d, " / "),
              devis.length > 0 ? devis.map((dv) => `${dv.numero} (${LABEL_STATUT_DEVIS[dv.statut]})`).join(", ") : "",
              formaterDateHeure(d.date_creation),
              intervenant?.name ?? "",
              d.date_intervention_prevue ? avecHeure(formaterDate(d.date_intervention_prevue), d.heure_intervention_prevue) : "",
              <div key="actions" className="flex flex-nowrap items-center justify-end gap-1.5 whitespace-nowrap">
                {!isAdmin && moiId && d.intervenant_id !== moiId && (
                  <button
                    onClick={() => prendre(d.id, intervenant?.name)}
                    disabled={prise}
                    title={intervenant ? `Reprendre ce dépannage (assigné à ${intervenant.name})` : "Prendre ce dépannage"}
                    className="flex h-7 items-center gap-1 rounded-lg border border-red-300 px-2 text-xs font-semibold text-red-700 transition hover:bg-red-50 disabled:opacity-50"
                  >
                    <Hand className="h-3.5 w-3.5" strokeWidth={2} />
                    Je le prends
                  </button>
                )}
                {isAdmin && (
                  <Link
                    href={`/depannages/${d.id}/modifier`}
                    title={intervenant ? "Modifier (date, technicien…)" : "Assigner un technicien et une date"}
                    className="flex h-7 w-7 items-center justify-center rounded-lg border border-slate-300 text-slate-600 transition hover:bg-slate-50"
                  >
                    <Pencil className="h-3.5 w-3.5" strokeWidth={2} />
                  </Link>
                )}
                {isAdmin && d.email && (
                  <button
                    onClick={() => setModaleId(d.id)}
                    title={d.email_prise_en_compte_envoye_le ? "Répondre par email (déjà envoyé)" : "Répondre par email (pas encore envoyé)"}
                    className={`flex h-7 w-7 items-center justify-center rounded-lg border transition ${
                      d.email_prise_en_compte_envoye_le
                        ? "border-blue-200 text-blue-700 hover:bg-blue-50"
                        : "border-red-300 text-red-700 hover:bg-red-50"
                    }`}
                  >
                    <Mail className="h-3.5 w-3.5" strokeWidth={2} />
                  </button>
                )}
                {whatsapp && (
                  <button
                    onClick={() => ouvrirWhatsapp(d.id, whatsapp)}
                    title={
                      d.whatsapp_envoye_le
                        ? `WhatsApp ${intervenant?.name} (déjà ouvert)`
                        : `WhatsApp ${intervenant?.name} (pas encore envoyé)`
                    }
                    className={`flex h-7 w-7 items-center justify-center rounded-lg border transition ${
                      d.whatsapp_envoye_le
                        ? "border-green-200 text-green-700 hover:bg-green-50"
                        : "border-red-300 text-red-700 hover:bg-red-50"
                    }`}
                  >
                    <MessageCircle className="h-3.5 w-3.5" strokeWidth={2} />
                  </button>
                )}
                {d.statut !== "traitee" && !isAdmin && (
                  brouillonBiParDepannageId[d.id] ? (
                    <Link
                      href={`/bi/nouveau?brouillonId=${brouillonBiParDepannageId[d.id]}`}
                      title="Reprendre le BI"
                      className="flex h-7 w-7 items-center justify-center rounded-lg bg-orange-500 text-white transition hover:bg-orange-600"
                    >
                      <Wrench className="h-3.5 w-3.5" strokeWidth={2} />
                    </Link>
                  ) : (
                    <Link
                      href={`/bi/nouveau?depannageId=${d.id}`}
                      title="Créer le BI"
                      className="flex h-7 w-7 items-center justify-center rounded-lg bg-violet-600 text-white transition hover:bg-violet-700"
                    >
                      <Wrench className="h-3.5 w-3.5" strokeWidth={2} />
                    </Link>
                  )
                )}
              </div>,
            ];
          })}
          valeurs={filtrees.map((d) => [
            d.intervenant_id ? "En cours" : "Nouveau",
            d.numero,
            [d.client_nom, d.client_site].filter(Boolean).join(" — "),
            [d.equipement_nom, lieuDe(d, " / ")].filter(Boolean).join(" — "),
            motifComplet(d, " / "),
            null,
            formaterDateHeure(d.date_creation),
            d.intervenant_id ? (techniciensParId[d.intervenant_id]?.name ?? "") : "",
          ])}
          vide="Aucun dépannage en cours"
        />
      )}

      {demandeModale && <ModaleConfirmation demande={demandeModale} onClose={() => setModaleId(null)} />}
    </div>
  );
}

function ModaleConfirmation({
  demande,
  onClose,
}: {
  demande: Tables<"demandes_depannage">;
  onClose: () => void;
}) {
  const router = useRouter();
  const [info, setInfo] = useState("");
  const [pending, startTransition] = useTransition();
  const [erreur, setErreur] = useState<string | null>(null);
  const destinataires = useDestinataires(demande.site_id, adressesDemande(demande.email));

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-slate-900/40 p-4" onClick={onClose}>
      <div
        className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-2xl bg-white p-5 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-base font-bold text-slate-900">Répondre au client</h2>
          <button
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100"
          >
            <X className="h-4.5 w-4.5" strokeWidth={2} />
          </button>
        </div>
        <p className="mb-3 text-xs text-slate-500">
          Envoie un email récapitulatif (client, site, motif, intervenant assigné, date prévue...) — ajoute
          une information complémentaire si besoin.
        </p>
        <div className="mb-3">
          <ChoixDestinataires etat={destinataires} />
        </div>
        <textarea
          value={info}
          onChange={(e) => setInfo(e.target.value)}
          rows={3}
          placeholder="Information complémentaire (optionnel)"
          className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-brand-green focus:ring-2 focus:ring-brand-green/20"
        />
        {erreur && <p className="mt-2 text-sm text-red-600">{erreur}</p>}
        <div className="mt-4 flex justify-end gap-2">
          <button
            onClick={onClose}
            disabled={pending}
            className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-600 transition hover:bg-slate-50"
          >
            Annuler
          </button>
          <button
            onClick={() =>
              startTransition(async () => {
                const res = await envoyerConfirmation(demande.id, info, destinataires.destinataires());
                if (!res.ok) {
                  setErreur(res.erreur);
                  return;
                }
                onClose();
                router.refresh();
              })
            }
            disabled={pending}
            className="rounded-xl bg-blue-700 px-5 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-800 disabled:opacity-60"
          >
            {pending ? "Envoi..." : "Envoyer"}
          </button>
        </div>
      </div>
    </div>
  );
}
