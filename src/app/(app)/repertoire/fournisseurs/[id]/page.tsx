import { notFound } from "next/navigation";
import Link from "next/link";
import { Pencil, Phone } from "lucide-react";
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

export default async function FournisseurDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const supabase = await createClient();
  const profile = await getCurrentProfile();
  const isAdmin = profile?.role === "admin";
  const { data } = await supabase
    .from("fournisseurs")
    .select("*")
    .eq("id", id)
    .single();

  if (!data) notFound();
  const f = data as Fournisseur;
  const interlocuteurs = (f.interlocuteurs as unknown as Interlocuteur[] | null) ?? [];
  const indicatif = indicatifTel(f.localisation);

  const champsTechnicien: [string, string][] = [
    ["Nature fourniture", f.nature_fourniture],
    ["Adresse", [f.adresse, f.complement_adresse].filter(Boolean).join(" — ")],
    ["Ville", [f.code_postal, f.commune].filter(Boolean).join(" ")],
  ];

  const champsAdmin: [string, string][] = [
    ["Code commande", f.code_commande],
    ["Localisation", f.localisation],
    ["Site web", f.site_web],
    ["Produits clés", f.produits_cles],
    ["Remarques", f.remarques],
    ["Raison sociale exacte", f.raison_sociale_exacte],
    ["Forme juridique", f.forme_juridique],
    ["SIREN", f.siren],
    ["SIRET", f.siret],
    ["N° TVA intracom.", f.tva_intracom],
    ["RCS / RM", f.rcs_rm],
    ["TVA sur facture", tvaSurFacture(f.localisation)],
    ["Délai de paiement", f.delai_paiement],
    ["Mode de règlement", f.mode_reglement],
    ["CGV reçues", f.cgv_recues],
    ["IBAN", f.iban],
    ["BIC / SWIFT", f.bic],
    ["Fiche mise à jour le", formaterDate(f.fiche_maj_le ?? "")],
  ];

  return (
    <div>
      <FilAjouter maillons={[{ nom: f.nom }]} />
      <h1 className="mb-4 text-2xl font-bold tracking-tight text-slate-900">
        {f.nom}
      </h1>
      {isAdmin && (
        <div className="mb-5 flex flex-wrap items-center gap-2">
          <Link
            href={`/repertoire/fournisseurs/${id}/modifier`}
            className="inline-flex items-center gap-1.5 rounded-xl bg-white px-4 py-2 text-sm font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50"
          >
            <Pencil className="h-4 w-4" strokeWidth={2} />
            Modifier
          </Link>
          <BoutonContactCapture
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
          <BoutonSupprimer
            action={supprimerFournisseur.bind(null, id)}
            confirmation={`Supprimer définitivement le fournisseur "${f.nom}" ? Cette action est irréversible.`}
            redirectTo="/repertoire/fournisseurs"
          />
        </div>
      )}

      <div>
        <p className="border-t border-slate-100 px-4 py-2 text-xs font-bold uppercase tracking-wide text-slate-500 first:border-t-0">
          Interlocuteurs
        </p>
        {interlocuteurs.length === 0 ? (
          <p className="border-t border-slate-50 px-4 py-3 text-sm text-slate-300">Aucun interlocuteur renseigné</p>
        ) : (
          <ul className="divide-y divide-slate-50 border-t border-slate-50">
            {interlocuteurs.map((it, i) => (
              <li key={i} className="px-4 py-3">
                <p className="text-sm font-semibold text-slate-900">{it.nom || "—"}</p>
                <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-sm text-slate-600">
                  {it.portable && (
                    <a href={`tel:${telInternational(it.portable, indicatif)}`} className="inline-flex items-center gap-1.5 text-brand-green-dark hover:underline">
                      <Phone className="h-3.5 w-3.5" strokeWidth={2} />
                      {telInternational(it.portable, indicatif)}
                    </a>
                  )}
                  {it.tel && (
                    <a href={`tel:${telInternational(it.tel, indicatif)}`} className="inline-flex items-center gap-1.5 text-brand-green-dark hover:underline">
                      <Phone className="h-3.5 w-3.5" strokeWidth={2} />
                      {telInternational(it.tel, indicatif)}
                    </a>
                  )}
                  {it.email && (
                    <a href={`mailto:${it.email}`} className="hover:underline">
                      {it.email}
                    </a>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}

        <p className="border-t border-slate-100 px-4 py-2 text-xs font-bold uppercase tracking-wide text-slate-500">
          Fiche
        </p>
        <dl>
          {[...champsTechnicien, ...(isAdmin ? champsAdmin : [])].map(([label, valeur]) => (
            <div key={label} className="flex flex-col gap-0.5 border-t border-slate-50 px-4 py-2.5 sm:flex-row sm:items-baseline sm:gap-2">
              <dt className="text-[13px] text-slate-500 sm:w-52 sm:shrink-0">{label}</dt>
              <dd className={valeur ? "text-sm font-medium text-slate-900" : "text-sm text-slate-300"}>{valeur || "—"}</dd>
            </div>
          ))}
        </dl>
      </div>
    </div>
  );
}
