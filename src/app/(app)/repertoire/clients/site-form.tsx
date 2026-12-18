"use client";

import { useChampManquant, useSignalerRefusServeur } from "@/components/champ-manquant";
import { startTransition, useActionState, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { CHAMPS_CONTRAT, groupesChampsSite, type SiteInput } from "@/lib/validation/site";
import { creerSite, modifierSite } from "./actions";
import type { Site } from "@/lib/types";
import { BoutonContactCapture, type ChoixEmplacementContact } from "@/components/contact-capture";
import type { ContactExtraitResultat } from "@/lib/repertoire/contact-ocr";
import { EMPLACEMENTS_CONTACT, colonneQualiteContact, contactDeLEmplacement, libelleEmplacement, telephoneContact, type ContactSite } from "@/lib/repertoire/emplacements-contact";
import { estHorsContrat, proposerNumeroAffaire, type SiteNumerote } from "@/lib/repertoire/numero-affaire";
import type { ActionResult } from "@/lib/action-result";
import { champsDepuisContrat, equipementsDepuisContrat, heuresContrat, pointsAVerifier, type ContratLuResultat, type EquipementContrat, type PointAVerifier } from "@/lib/repertoire/contrat-lu";
import { BoutonLireContrat, HeuresCalculees, RapportContrat, TableauEquipementsContrat } from "./contrat-lecture";
import type { ReferenceHoraire } from "@/lib/gmao/types";

/// `creation` : nouveau site — choix Sous contrat / Hors contrat, N° Affaire
/// proposé et lecture des contacts depuis une capture.
export function SiteForm({ site, creation }: { site?: Site; creation?: { horsContrat: boolean; sites: SiteNumerote[]; references?: ReferenceHoraire[] } }) {
  const router = useRouter();
  const action = site ? modifierSite.bind(null, site.id) : creerSite;
  const [state, formAction, pending] = useActionState(action, null);
  const { signaler, surChampInvalide, fenetre } = useChampManquant();
  useSignalerRefusServeur(state, signaler);

  const [horsContrat, setHorsContrat] = useState(creation?.horsContrat ?? false);
  // Hors contrat : pas de champs de contrat. À la création ils ne sont pas
  // envoyés ; en modification ils le restent, pour ne rien effacer.
  const sansContrat = creation ? horsContrat : Boolean(site?.hors_contrat);
  const masque = (cle: keyof SiteInput) => sansContrat && CHAMPS_CONTRAT.has(cle);

  const formRef = useRef<HTMLFormElement>(null);
  const numeroInitial = creation ? proposerNumeroAffaire(creation.sites, creation.horsContrat, "") : "";
  const numeroPropose = useRef(numeroInitial);

  useEffect(() => {
    if (state?.ok) {
      router.push(site ? `/repertoire/clients/${site.id}` : `/repertoire/clients${horsContrat ? "?horsContrat=1" : ""}`);
      router.refresh();
    }
    // Seul un nouveau résultat doit changer d'écran.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state, router, site]);

  // Envoi sans l'action du formulaire : React viderait la saisie en cas de refus.
  function envoyer(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const donnees = new FormData(e.currentTarget);
    startTransition(() => formAction(donnees));
  }

  const champ = (cle: string) => formRef.current?.elements.namedItem(cle) as HTMLInputElement | null;

  /// Le N° Affaire proposé suit le choix et le client, sauf s'il a été
  /// modifié à la main.
  function majNumero(hors: boolean) {
    const n = champ("n_affaire");
    if (!creation || !n || (n.value.trim() && n.value.trim() !== numeroPropose.current)) return;
    numeroPropose.current = proposerNumeroAffaire(creation.sites, hors, champ("nom")?.value ?? "");
    n.value = numeroPropose.current;
  }

  function choisirContrat(hors: boolean) {
    setHorsContrat(hors);
    // Un numéro de l'autre type ne peut pas être gardé.
    const n = champ("n_affaire");
    if (n && n.value.trim() && estHorsContrat(n.value) !== hors) n.value = "";
    majNumero(hors);
  }

  const [pointsContrat, setPointsContrat] = useState<PointAVerifier[] | null>(null);
  const [equipementsContrat, setEquipementsContrat] = useState<EquipementContrat[]>([]);
  const heures = useMemo(() => heuresContrat(equipementsContrat, creation?.references ?? []), [equipementsContrat, creation?.references]);

  function remplirDepuisContrat(lu: ContratLuResultat) {
    choisirContrat(false);
    for (const [cle, valeur] of Object.entries(champsDepuisContrat(lu))) {
      const input = champ(cle);
      if (input && valeur) input.value = valeur;
    }
    majNumero(false);
    const equipements = equipementsDepuisContrat(lu);
    setEquipementsContrat(equipements);
    setPointsContrat(pointsAVerifier(lu, equipements));
  }

  function allerAuChamp(cle: keyof SiteInput) {
    const input = champ(cle);
    if (!input) return;
    input.scrollIntoView({ behavior: "smooth", block: "center" });
    input.focus({ preventScroll: true });
  }

  function lireEmplacements(): ChoixEmplacementContact[] {
    const saisie = formRef.current ? Object.fromEntries(new FormData(formRef.current)) : {};
    return EMPLACEMENTS_CONTACT.map((e) => ({ valeur: e.valeur, libelle: libelleEmplacement(saisie, e), actuel: contactDeLEmplacement(saisie, e.valeur) }));
  }

  async function remplirContact(emplacement: string, contact: ContactSite, infos: ContactExtraitResultat): Promise<ActionResult> {
    const e = EMPLACEMENTS_CONTACT.find((x) => x.valeur === emplacement);
    if (!e) return { ok: false, erreur: "Emplacement inconnu." };
    const valeurs = [contact.nom.trim(), telephoneContact(contact.fixe), telephoneContact(contact.portable), contact.courriel.trim()];
    e.colonnes.forEach((cle, i) => {
      const input = champ(cle);
      if (input) input.value = valeurs[i];
    });
    const siVide = (cle: string, valeur: string) => {
      const input = champ(cle);
      if (input && !input.value.trim() && valeur.trim()) input.value = valeur.trim();
    };
    const colonneQualite = colonneQualiteContact(emplacement);
    if (colonneQualite) siVide(colonneQualite, infos.qualite);
    if (creation) {
      siVide("nom", infos.client);
      siVide("adresse", infos.adresse);
      siVide("complement_adresse", infos.complement_adresse);
      siVide("code_postal", infos.code_postal);
      siVide("commune", infos.commune);
      const remarques = champ("remarques_libres");
      const resume = infos.resume_demande.trim();
      if (remarques && resume && !remarques.value.includes(resume)) remarques.value = [remarques.value.trim(), resume].filter(Boolean).join("\n");
      majNumero(horsContrat);
    }
    return { ok: true };
  }

  return (
    <>
    {creation && (
      <div className="mb-5 flex flex-wrap items-center gap-3">
        <div className="flex gap-1.5 rounded-xl bg-slate-100 p-1">
          {[
            { v: false, l: "Sous contrat" },
            { v: true, l: "Hors contrat" },
          ].map((o) => (
            <button
              key={o.l}
              type="button"
              aria-pressed={horsContrat === o.v}
              onClick={() => choisirContrat(o.v)}
              className={`rounded-lg px-4 py-2 text-sm font-semibold transition ${
                horsContrat === o.v ? (o.v ? "bg-orange-500 text-white shadow-sm" : "bg-brand-green text-white shadow-sm") : "text-slate-500 hover:text-slate-900"
              }`}
            >
              {o.l}
            </button>
          ))}
        </div>
        <BoutonContactCapture
          lireChoix={lireEmplacements}
          parDefaut="site1"
          enregistrer={remplirContact}
          libelleEnregistrer="Remplir les champs"
          infosSite
          classeBouton="inline-flex items-center gap-1.5 rounded-xl border border-green-200 bg-green-50 px-4 py-2 text-sm font-semibold text-green-700 shadow-sm transition hover:bg-green-100"
        />
        <BoutonLireContrat surLu={remplirDepuisContrat} />
      </div>
    )}
    {creation && pointsContrat && (
      <RapportContrat points={pointsContrat} nbEquipements={equipementsContrat.length} heures={heures} allerA={allerAuChamp} fermer={() => setPointsContrat(null)} />
    )}
    <form ref={formRef} onSubmit={envoyer} onInvalidCapture={surChampInvalide}>
      {fenetre}
      {creation && <input type="hidden" name="type_contrat" value={horsContrat ? "hors" : "contrat"} />}
      {creation && equipementsContrat.length > 0 && <input type="hidden" name="equipements_contrat" value={JSON.stringify(equipementsContrat)} />}
      {state && !state.ok && (
        <p className="mb-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
          {state.erreur}
        </p>
      )}

      {groupesChampsSite.map((groupe) => (
        <div key={groupe.titre} className={groupe.champs.every((c) => masque(c.cle)) ? "hidden" : "mb-5"}>
          <h2 className="mb-2 border-t border-slate-100 pt-4 text-xs font-bold uppercase tracking-wide text-slate-500 first:border-t-0 first:pt-0">
            {groupe.titre === "Contrat" && sansContrat ? "Responsable" : groupe.titre}
          </h2>
          <div className="grid gap-3 sm:grid-cols-2">
            {groupe.champs.map((c) => {
              const erreur =
                state && !state.ok ? state.champs?.[c.cle] : undefined;
              return (
                <div key={c.cle} className={masque(c.cle) ? "hidden" : undefined}>
                  <label
                    htmlFor={c.cle}
                    className="mb-1 block text-xs font-medium text-slate-600"
                  >
                    {c.label}
                  </label>
                  {c.liste && (
                    <datalist id={`liste-${c.cle}`}>
                      {c.liste.map((v) => (
                        <option key={v} value={v} />
                      ))}
                    </datalist>
                  )}
                  <input
                    id={c.cle}
                    name={c.cle}
                    disabled={Boolean(creation) && masque(c.cle)}
                    list={c.liste ? `liste-${c.cle}` : undefined}
                    defaultValue={site ? String(site[c.cle] ?? "") : c.cle === "n_affaire" ? numeroInitial : ""}
                    onBlur={creation && c.cle === "nom" ? () => majNumero(horsContrat) : undefined}
                    className={`w-full rounded-lg border px-3 py-2 text-sm outline-none focus:ring-2 ${
                      erreur
                        ? "border-red-300 focus:border-red-400 focus:ring-red-500/20"
                        : "border-slate-200 focus:border-brand-green focus:ring-brand-green/20"
                    }`}
                  />
                  {erreur && <p className="mt-1 text-xs text-red-600">{erreur}</p>}
                </div>
              );
            })}
          </div>
        </div>
      ))}

      {creation && equipementsContrat.length > 0 && (
        <div className="mb-5">
          <TableauEquipementsContrat lignes={equipementsContrat} changer={setEquipementsContrat} />
          <HeuresCalculees heures={heures} />
        </div>
      )}

      <div className="sticky bottom-4 mt-6 flex justify-end gap-3">
        <button
          type="submit"
          disabled={pending}
          className="rounded-xl bg-brand-green px-6 py-2.5 text-sm font-semibold text-white shadow-md transition hover:bg-brand-green-dark disabled:opacity-60"
        >
          {pending ? "Enregistrement..." : "Enregistrer"}
        </button>
      </div>
    </form>
    </>
  );
}
