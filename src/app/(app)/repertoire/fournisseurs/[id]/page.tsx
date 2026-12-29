import { notFound } from "next/navigation";
import Link from "next/link";
import { Building2, FileText, Landmark, MapPin, Package, Pencil, Phone, Mail, Users } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { getCurrentProfile } from "@/lib/profile";
import { BoutonSupprimer } from "@/components/bouton-supprimer";
import { FilAjouter } from "@/components/fil-extra-context";
import type { Fournisseur } from "@/lib/types";
import type { Interlocuteur } from "@/lib/validation/fournisseur";
import { tvaSurFacture } from "@/lib/validation/fournisseur";
import { telInternational, indicatifTel, formaterDate } from "@/lib/format";
import { enregistrerContactFournisseur, supprimerFournisseur } from "../actions";
import { BoutonContactCapture } from "@/components/contact-capture";
import { Carte, ListeChamps, type Champ } from "@/app/(app)/repertoire/clients/[id]/fiche-cartes";

const BOUTON = "inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-sm font-semibold text-white shadow-sm transition";

export default async function FournisseurDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const supabase = await createClient();
  const profile = await getCurrentProfile();
  const isAdmin = profile?.role === "admin";
  const { data } = await supabase.from("fournisseurs").select("*").eq("id", id).single();

  if (!data) notFound();
  const f = data as Fournisseur;
  const interlocuteurs = (f.interlocuteurs as unknown as Interlocuteur[] | null) ?? [];
  const indicatif = indicatifTel(f.localisation);

  const fourniture: Champ[] = [
    ["Nature fourniture", f.nature_fourniture],
    ...(isAdmin
      ? ([
          ["Produits clés", f.produits_cles],
          ["Code commande", f.code_commande],
          ["Remarques", f.remarques],
        ] as Champ[])
      : []),
  ];
  const adresse: Champ[] = [
    ["Adresse", [f.adresse, f.complement_adresse].filter(Boolean).join(" — ")],
    ["Ville", [f.code_postal, f.commune].filter(Boolean).join(" ")],
    ...(isAdmin
      ? ([
          ["Localisation", f.localisation],
          ["Site web", f.site_web],
        ] as Champ[])
      : []),
  ];
  const identite: Champ[] = [
    ["Raison sociale exacte", f.raison_sociale_exacte],
    ["Forme juridique", f.forme_juridique],
    ["SIREN", f.siren],
    ["SIRET", f.siret],
    ["N° TVA intracom.", f.tva_intracom],
    ["RCS / RM", f.rcs_rm],
  ];
  const paiement: Champ[] = [
    ["TVA sur facture", tvaSurFacture(f.localisation)],
    ["Délai de paiement", f.delai_paiement],
    ["Mode de règlement", f.mode_reglement],
    ["IBAN", f.iban],
    ["BIC / SWIFT", f.bic],
  ];
  const cgvOui = Boolean(f.cgv_path) || f.cgv_recues.trim().toLowerCase() === "oui";

  return (
    <div>
      <FilAjouter maillons={[{ nom: f.nom }]} />
      <h1 className="text-2xl font-bold tracking-tight text-slate-900">{f.nom}</h1>
      {isAdmin && f.fiche_maj_le && <p className="mt-0.5 text-xs text-slate-400">Fiche mise à jour le {formaterDate(f.fiche_maj_le)}</p>}

      {isAdmin && (
        <div className="mb-5 mt-4 flex flex-wrap items-center gap-2">
          <Link href={`/repertoire/fournisseurs/${id}/modifier`} className={`${BOUTON} bg-brand-green hover:bg-brand-green-dark`}>
            <Pencil className="h-4 w-4" strokeWidth={2.25} />
            Modifier
          </Link>
          <BoutonContactCapture
            classeBouton={`${BOUTON} bg-sky-600 hover:bg-sky-700`}
            choix={[
              { valeur: "nouveau", libelle: "Nouvel interlocuteur", actuel: null },
              ...interlocuteurs.map((it, i) => ({
                valeur: `i${i}`,
                libelle: `Remplacer l'interlocuteur ${i + 1}`,
                actuel: { nom: it.nom, fixe: it.tel, portable: it.portable, courriel: it.email },
              })),
            ]}
            parDefaut="nouveau"
            enregistrer={enregistrerContactFournisseur.bind(null, id)}
          />
          {f.cgv_path && (
            <a href={`/repertoire/fournisseurs/${id}/cgv`} target="_blank" rel="noopener noreferrer" className={`${BOUTON} bg-violet-600 hover:bg-violet-700`}>
              <FileText className="h-4 w-4" strokeWidth={2.25} />
              Voir les CGV
            </a>
          )}
          <BoutonSupprimer
            classeBouton={`${BOUTON} bg-red-600 hover:bg-red-700`}
            action={supprimerFournisseur.bind(null, id)}
            confirmation={`Supprimer définitivement le fournisseur "${f.nom}" ? Cette action est irréversible.`}
            redirectTo="/repertoire/fournisseurs"
          />
        </div>
      )}
      {!isAdmin && <div className="mb-5" />}

      <div className="grid gap-4 lg:grid-cols-2">
        <Carte titre="Interlocuteurs" icone={Users} className="lg:col-span-2">
          {interlocuteurs.length === 0 ? (
            <p className="text-sm text-slate-400">Aucun interlocuteur renseigné</p>
          ) : (
            <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {interlocuteurs.map((it, i) => (
                <li key={i} className="rounded-xl border border-slate-100 bg-slate-50/60 px-3 py-2.5">
                  <p className="text-sm font-semibold text-slate-900">{it.nom || "—"}</p>
                  <div className="mt-1 flex flex-col gap-1 text-sm">
                    {[it.portable, it.tel].filter(Boolean).map((t) => (
                      <a key={t} href={`tel:${telInternational(t, indicatif)}`} className="inline-flex items-center gap-1.5 text-brand-green-dark hover:underline">
                        <Phone className="h-3.5 w-3.5" strokeWidth={2} />
                        {telInternational(t, indicatif)}
                      </a>
                    ))}
                    {it.email && (
                      <a href={`mailto:${it.email}`} className="inline-flex items-center gap-1.5 break-all text-sky-700 hover:underline">
                        <Mail className="h-3.5 w-3.5 shrink-0" strokeWidth={2} />
                        {it.email}
                      </a>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Carte>

        <Carte titre="Fourniture" icone={Package}>
          <ListeChamps champs={fourniture} tous />
        </Carte>
        <Carte titre="Adresse" icone={MapPin}>
          <ListeChamps champs={adresse} tous />
        </Carte>

        {isAdmin && (
          <>
            <Carte titre="Identité légale" icone={Building2}>
              <ListeChamps champs={identite} tous />
            </Carte>
            <Carte titre="Paiement & CGV" icone={Landmark}>
              <ListeChamps champs={paiement} tous />
              <div className="mt-1 flex flex-col gap-0.5 border-t border-slate-50 py-1.5 sm:flex-row sm:items-baseline sm:gap-3">
                <dt className="text-[13px] text-slate-500 sm:w-48 sm:shrink-0">CGV reçues</dt>
                <dd className="flex flex-wrap items-center gap-2 text-sm font-medium">
                  {!cgvOui ? (
                    <span className="rounded-md bg-red-100 px-2 py-0.5 font-bold text-red-700">Non</span>
                  ) : f.cgv_path ? (
                    <>
                      <span className="rounded-md bg-green-100 px-2 py-0.5 font-bold text-green-700">Oui</span>
                      <span className="text-slate-600">à jour du {formaterDate(f.cgv_maj_le ?? "")}</span>
                      <a href={`/repertoire/fournisseurs/${id}/cgv`} target="_blank" rel="noopener noreferrer" className="font-semibold text-violet-700 hover:underline">
                        Voir les CGV
                      </a>
                    </>
                  ) : (
                    <>
                      <span className="rounded-md bg-green-100 px-2 py-0.5 font-bold text-green-700">Oui</span>
                      <span className="text-slate-500">fichier non joint</span>
                    </>
                  )}
                </dd>
              </div>
            </Carte>
          </>
        )}
      </div>
    </div>
  );
}
