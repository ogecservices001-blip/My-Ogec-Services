"use client";

import { Plus, Timer, X } from "lucide-react";
import { ListeRecherche } from "@/components/liste-recherche";
import { AlerteImpayes } from "@/components/alerte-impayes";
import { ChoixClientSite } from "@/components/choix-client-site";
import { useChampManquant, useSignalerRefusServeur } from "@/components/champ-manquant";
import { useActionState, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { creerDepannage, modifierDepannage, chargerEquipementsDuSite, type EquipementDuSite } from "./actions";
import { interlocuteursSite } from "@/lib/repertoire/interlocuteurs";
import { contactsAvecCourriel } from "@/lib/repertoire/contacts-courriel";
import { adressesDemande } from "@/lib/depannage/adresses";

type Site = {
  id: string;
  nom: string;
  site: string;
  n_affaire: string;
  courriel_interlocuteur_site: string;
  courriel_responsable: string;
  responsable_contrat: string;
  hors_contrat: boolean;
  [colonne: string]: unknown;
};

const AUTRE_EMAIL = "autre";
type AutreEquipement = { cle: string; equipementId: string; groupe: string; localisation: string; motif: string };
type Technicien = { id: string; name: string; portable: string };

export type DepannageInitial = {
  horsContrat: boolean;
  clientNom: string;
  siteId: string;
  equipementId: string;
  equipementsSupplementaires: string[];
  motifsSupplementaires: string[];
  message: string;
  lieuPanne: string;
  numeroDemandeClient: string;
  email: string;
  intervenantId: string;
  dateInterventionPrevue: string;
  heureInterventionPrevue: string;
  emailDejaEnvoye: boolean;
};

export function NouveauDepannageForm({
  sites,
  techniciens,
  idDepannage,
  initial,
  isAdmin = false,
}: {
  sites: Site[];
  techniciens: Technicien[];
  /// Présent = formulaire en mode édition (met à jour ce dépannage au
  /// lieu d'en créer un nouveau) — même formulaire des deux côtés, pour
  /// que le bureau retrouve exactement l'écran utilisé à la création.
  idDepannage?: string;
  initial?: DepannageInitial;
  /// Le bureau peut mettre d'autres contacts du site en copie.
  isAdmin?: boolean;
}) {
  const router = useRouter();
  const action = idDepannage ? modifierDepannage.bind(null, idDepannage) : creerDepannage;
  const [state, formAction, pending] = useActionState(action, null);

  const [type, setType] = useState<"" | "sous" | "hors">(initial ? (initial.horsContrat ? "hors" : "sous") : "");
  const sitesDuPerimetre = useMemo(
    () => (type ? sites.filter((s) => s.hors_contrat === (type === "hors")) : []),
    [sites, type],
  );
  const [clientNom, setClientNom] = useState(initial?.clientNom ?? "");
  const [siteId, setSiteId] = useState(initial?.siteId ?? "");
  const delaiContractuel = String(sites.find((s) => s.id === siteId)?.delai_intervention ?? "").trim();

  function changerType(valeur: "" | "sous" | "hors") {
    setType(valeur);
    setClientNom("");
    definirSiteId("");
  }

  const [equipementsChargees, setEquipementsChargees] = useState<EquipementDuSite[]>([]);
  const [chargementEquipements, startChargementEquipements] = useTransition();
  const equipements = siteId ? equipementsChargees : [];

  // Email du contact pré-rempli avec le "Courriel responsable" connu du
  // site (Répertoire) quand il change — sans écraser une saisie
  // manuelle déjà faite par le bureau (on ne remplace que si le champ
  // est resté tel qu'auto-rempli la fois précédente, ou vide).
  const adressesInitiales = adressesDemande(initial?.email);
  const [email, setEmail] = useState(adressesInitiales[0] ?? "");
  const [copies, setCopies] = useState<string[]>(adressesInitiales.slice(1));
  const [autreCopie, setAutreCopie] = useState("");
  const contactsCopie = useMemo(() => {
    const site = sites.find((s) => s.id === siteId);
    return contactsAvecCourriel(site).filter((c) => c.email.toLowerCase() !== email.trim().toLowerCase());
  }, [sites, siteId, email]);
  const copiesEnvoyees = [...copies.filter((c) => c.toLowerCase() !== email.trim().toLowerCase()), autreCopie.trim()].filter(Boolean);
  const dernierAutoRempli = useRef("");
  const emailRef = useRef<HTMLInputElement>(null);
  const contactsDuSite = useMemo(() => {
    const site = sites.find((s) => s.id === siteId);
    if (!site) return [];
    const liste = interlocuteursSite(site)
      .filter((i) => i.courriel)
      .map((i) => ({ nom: i.nom, courriel: i.courriel }));
    if (site.courriel_responsable && !liste.some((c) => c.courriel === site.courriel_responsable)) {
      liste.push({ nom: `${site.responsable_contrat || "Responsable contrat"} (responsable contrat)`, courriel: site.courriel_responsable });
    }
    return liste;
  }, [sites, siteId]);
  const choixEmail = (() => {
    const n = contactsDuSite.findIndex((c) => c.courriel.toLowerCase() === email.trim().toLowerCase());
    return n >= 0 ? String(n) : AUTRE_EMAIL;
  })();
  function choisirEmail(valeur: string) {
    if (valeur === AUTRE_EMAIL) {
      setEmail("");
      setTimeout(() => emailRef.current?.focus(), 0);
      return;
    }
    setEmail(contactsDuSite[Number(valeur)]?.courriel ?? "");
  }

  // La Localisation (enregistrée comme lieu de la panne) restreint la
  // liste d'équipements et se remplit au choix d'un équipement, comme
  // sur Nouveau devis. Le Groupe n'est qu'un filtre, jamais enregistré.
  const [equipementId, setEquipementId] = useState(initial?.equipementId ?? "");
  const [autres, setAutres] = useState<AutreEquipement[]>(() =>
    (initial?.equipementsSupplementaires ?? []).map((id, i) => ({
      cle: id,
      equipementId: id,
      groupe: "",
      localisation: "",
      motif: initial?.motifsSupplementaires?.[i] ?? "",
    })),
  );
  const autresChoisis = autres.filter((a) => a.equipementId);
  const [lieuPanne, setLieuPanne] = useState(initial?.lieuPanne ?? "");
  const [groupeFiltre, setGroupeFiltre] = useState("");
  const dernierLieuAutoRempli = useRef("");

  const groupesExistants = [...new Set(equipements.map((eq) => eq.groupe).filter(Boolean))].sort((a, b) =>
    a.localeCompare(b, "fr"),
  );
  const equipementsDuGroupe = groupeFiltre ? equipements.filter((eq) => eq.groupe === groupeFiltre) : equipements;
  const localisationsSuggerees = [...new Set(equipementsDuGroupe.map((eq) => eq.localisation).filter(Boolean))].sort(
    (a, b) => a.localeCompare(b, "fr"),
  );
  // L'équipement choisi reste toujours dans la liste : absent du select,
  // il serait envoyé vide à l'enregistrement et perdu.
  const equipementsFiltres = equipements.filter(
    (eq) =>
      eq.id === equipementId ||
      (equipementsDuGroupe.includes(eq) &&
        (!lieuPanne.trim() || eq.localisation.toLowerCase().includes(lieuPanne.trim().toLowerCase()))),
  );

  function majAutre(cle: string, champs: Partial<AutreEquipement>) {
    setAutres((liste) => liste.map((a) => (a.cle === cle ? { ...a, ...champs } : a)));
  }

  function ajouterAutre() {
    setAutres((liste) => [...liste, { cle: `nouveau-${Date.now()}`, equipementId: "", groupe: groupeFiltre, localisation: "", motif: "" }]);
  }

  function optionsAutre(a: AutreEquipement) {
    return equipements
      .filter(
        (eq) =>
          eq.id === a.equipementId ||
          ((!a.groupe || eq.groupe === a.groupe) &&
            (!a.localisation.trim() || eq.localisation.toLowerCase().includes(a.localisation.trim().toLowerCase())) &&
            eq.id !== equipementId &&
            !autres.some((o) => o.cle !== a.cle && o.equipementId === eq.id)),
      )
      .map((eq) => ({
        valeur: eq.id,
        label: eq.nom,
        detail: [eq.numero_equipement, eq.localisation].filter(Boolean).join(" — ") || undefined,
      }));
  }

  function localisationsAutre(a: AutreEquipement) {
    return [...new Set(equipements.filter((eq) => !a.groupe || eq.groupe === a.groupe).map((eq) => eq.localisation).filter(Boolean))].sort((x, y) =>
      x.localeCompare(y, "fr"),
    );
  }

  function choisirEquipementAutre(a: AutreEquipement, id: string) {
    const localisation = equipements.find((eq) => eq.id === id)?.localisation ?? "";
    majAutre(a.cle, { equipementId: id, ...(localisation ? { localisation } : {}) });
  }

  function changerEquipement(id: string) {
    setAutres((liste) => liste.map((a) => (a.equipementId === id ? { ...a, equipementId: "" } : a)));
    setEquipementId(id);
    const localisation = equipements.find((eq) => eq.id === id)?.localisation ?? "";
    if (localisation) setLieuPanne(localisation);
    else if (lieuPanne === dernierLieuAutoRempli.current) setLieuPanne("");
    dernierLieuAutoRempli.current = localisation;
  }

  function changerGroupeFiltre(groupe: string) {
    setGroupeFiltre(groupe);
    setEquipementId("");
    if (lieuPanne === dernierLieuAutoRempli.current) setLieuPanne("");
    dernierLieuAutoRempli.current = "";
  }

  useEffect(() => {
    if (!siteId) return;
    startChargementEquipements(async () => {
      const data = await chargerEquipementsDuSite(siteId);
      setEquipementsChargees(data);
      setAutres((liste) =>
        liste.map((a) => (a.localisation || !a.equipementId ? a : { ...a, localisation: data.find((eq) => eq.id === a.equipementId)?.localisation ?? "" })),
      );
      // Dépannage rouvert avec un équipement : son groupe et sa localisation
      // sont repris (le groupe n'est qu'un filtre, jamais enregistré).
      const choisi = initial?.equipementId ? data.find((eq) => eq.id === initial.equipementId) : undefined;
      if (choisi) {
        setGroupeFiltre((g) => g || choisi.groupe || "");
        if (choisi.localisation) {
          setLieuPanne((l) => l || choisi.localisation);
          dernierLieuAutoRempli.current = choisi.localisation;
        }
      }
    });

    const site = sites.find((s) => s.id === siteId);
    const courriel = site?.courriel_interlocuteur_site || site?.courriel_responsable || "";
    setEmail((valeurActuelle) => (valeurActuelle === "" || valeurActuelle === dernierAutoRempli.current ? courriel : valeurActuelle));
    dernierAutoRempli.current = courriel;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `sites` est une prop stable (jamais reconstruite en cours de vie du formulaire)
  }, [siteId]);

  useEffect(() => {
    if (state?.ok) {
      router.push("/depannages");
      router.refresh();
    }
  }, [state, router]);

  function definirSiteId(id: string) {
    if (id !== siteId) setCopies([]);
    setSiteId(id);
    setEquipementId("");
    setAutres([]);
    setGroupeFiltre("");
    setLieuPanne("");
    dernierLieuAutoRempli.current = "";
  }

  const { signaler, surChampInvalide, fenetre } = useChampManquant();
  useSignalerRefusServeur(state, signaler);

  /// Au clic, avant les contrôles du navigateur : le site vient en premier.
  function verifierSite(e: React.MouseEvent) {
    const manque: [string, string] | null = !type
      ? ["Choisis le type de client", "depannage-type"]
      : !clientNom
        ? ["Choisis le client", "depannage-client"]
        : !siteId
          ? ["Choisis le site", "depannage-site"]
          : (() => {
              const n = autres.findIndex((a) => !a.equipementId);
              return n >= 0 ? [`Choisis l'équipement ${n + 2} (ou retire ce bloc)`, `depannage-equipement-${n + 2}`] : null;
            })();
    if (!manque) return;
    e.preventDefault();
    signaler(manque[0], manque[1]);
  }

  return (
    <div>
      <p className="mb-5 text-sm text-slate-500">
        Pour un appel reçu par téléphone/email — l&apos;équipement est optionnel si le client ne sait pas
        précisément lequel est concerné.
      </p>

      {fenetre}
      <form action={formAction} onInvalidCapture={surChampInvalide} className="rounded-2xl bg-white p-5 shadow-sm">
        <input type="hidden" name="site_id" value={siteId} />

        {state && !state.ok && (
          <p className="mb-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{state.erreur}</p>
        )}

        <div className="space-y-3">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">Type de client *</label>
              <select
                id="depannage-type"
                value={type}
                onChange={(e) => changerType(e.target.value as "" | "sous" | "hors")}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-brand-green focus:ring-2 focus:ring-brand-green/20"
              >
                <option value="">— Choisir —</option>
                <option value="sous">Client sous contrat</option>
                <option value="hors">Client hors contrat</option>
              </select>
            </div>
            <div className="sm:col-span-2">
              <ChoixClientSite
                sites={sitesDuPerimetre}
                clientNom={clientNom}
                siteId={siteId}
                idClient="depannage-client"
                idSite="depannage-site"
                disabled={!type}
                onChange={(choix) => {
                  if (choix.clientNom !== clientNom) setClientNom(choix.clientNom);
                  if (choix.siteId !== siteId) definirSiteId(choix.siteId);
                }}
              />
              <AlerteImpayes siteId={siteId} className="mt-2" />
            </div>
            {delaiContractuel && (
              <p className="flex items-center gap-2 rounded-lg bg-amber-50 px-3 py-2 text-sm font-semibold text-amber-900 sm:col-span-3">
                <Timer className="h-4 w-4 shrink-0" strokeWidth={2.25} />
                Délai d&apos;intervention contractuel : {delaiContractuel}
              </p>
            )}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">Groupe</label>
              <select
                value={groupeFiltre}
                onChange={(e) => changerGroupeFiltre(e.target.value)}
                disabled={!siteId || groupesExistants.length === 0}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-brand-green focus:ring-2 focus:ring-brand-green/20 disabled:bg-slate-50"
              >
                <option value="">— tous —</option>
                {groupesExistants.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">Localisation</label>
              <input
                name="lieu_panne"
                autoComplete="off"
                value={lieuPanne}
                onChange={(e) => setLieuPanne(e.target.value)}
                placeholder="Ex : Bureau 43"
                list="localisations-depannage"
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-brand-green focus:ring-2 focus:ring-brand-green/20"
              />
              {localisationsSuggerees.length > 0 && (
                <datalist id="localisations-depannage">
                  {localisationsSuggerees.map((l) => (
                    <option key={l} value={l} />
                  ))}
                </datalist>
              )}
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">Équipement concerné (facultatif)</label>
              <input type="hidden" name="equipement_id" value={equipementId} />
              <ListeRecherche
                id="depannage-equipement"
                valeur={equipementId}
                onChange={changerEquipement}
                disabled={!siteId || chargementEquipements}
                placeholder={chargementEquipements ? "Chargement..." : "Tape pour chercher (facultatif)"}
                vide="Aucun équipement trouvé"
                options={equipementsFiltres.map((eq) => ({
                  valeur: eq.id,
                  label: eq.nom,
                  detail: [eq.numero_equipement, eq.localisation].filter(Boolean).join(" — ") || undefined,
                }))}
              />
            </div>
          </div>
          <FicheEquipement equipement={equipements.find((e) => e.id === equipementId)} />

          <div className="space-y-3 rounded-xl border border-slate-200 p-4">
            <h2 className="text-sm font-bold text-slate-900">
              Détails de la demande
              {autres.length > 0 && ` — ${equipements.find((e) => e.id === equipementId)?.nom ?? "équipement 1"}`}
            </h2>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">Motif de l&apos;appel</label>
              <textarea
                name="message"
                rows={3}
                required
                defaultValue={initial?.message}
                placeholder="Décris la panne rencontrée"
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-brand-green focus:ring-2 focus:ring-brand-green/20"
              />
            </div>
          </div>

          <input type="hidden" name="equipements_supplementaires" value={autresChoisis.map((a) => a.equipementId).join(",")} />
          <input type="hidden" name="motifs_supplementaires" value={JSON.stringify(autresChoisis.map((a) => a.motif))} />
          {autres.map((a, n) => {
            const nom = equipements.find((e) => e.id === a.equipementId)?.nom;
            return (
              <div key={a.cle} className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/60 p-4">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-bold text-slate-900">Équipement {n + 2}</p>
                  <button
                    type="button"
                    onClick={() => setAutres((liste) => liste.filter((x) => x.cle !== a.cle))}
                    aria-label={`Retirer l'équipement ${n + 2}`}
                    className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-slate-500 hover:bg-red-50 hover:text-red-600"
                  >
                    <X className="h-4 w-4" /> Retirer
                  </button>
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-600">Groupe</label>
                    <select
                      value={a.groupe}
                      onChange={(e) => majAutre(a.cle, { groupe: e.target.value, equipementId: "" })}
                      disabled={groupesExistants.length === 0}
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-brand-green focus:ring-2 focus:ring-brand-green/20 disabled:bg-slate-50"
                    >
                      <option value="">— tous —</option>
                      {groupesExistants.map((g) => (
                        <option key={g} value={g}>
                          {g}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-600">Localisation</label>
                    <input
                      autoComplete="off"
                      value={a.localisation}
                      onChange={(e) => majAutre(a.cle, { localisation: e.target.value })}
                      placeholder="Ex : Bureau 43"
                      list={`localisations-depannage-${a.cle}`}
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-brand-green focus:ring-2 focus:ring-brand-green/20"
                    />
                    {localisationsAutre(a).length > 0 && (
                      <datalist id={`localisations-depannage-${a.cle}`}>
                        {localisationsAutre(a).map((l) => (
                          <option key={l} value={l} />
                        ))}
                      </datalist>
                    )}
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-600">Équipement concerné *</label>
                    <ListeRecherche
                      id={`depannage-equipement-${n + 2}`}
                      valeur={a.equipementId}
                      onChange={(id) => choisirEquipementAutre(a, id)}
                      disabled={chargementEquipements}
                      placeholder={chargementEquipements ? "Chargement..." : "Tape pour chercher"}
                      vide="Aucun équipement trouvé"
                      options={optionsAutre(a)}
                    />
                  </div>
                </div>
                <FicheEquipement equipement={equipements.find((e) => e.id === a.equipementId)} />
                <div>
                  <h3 className="mb-2 text-sm font-bold text-slate-900">
                    Détails de la demande{nom ? ` — ${nom}` : ""}
                  </h3>
                  <label className="mb-1 block text-xs font-medium text-slate-600">Motif de l&apos;appel</label>
                  <textarea
                    rows={3}
                    required
                    value={a.motif}
                    onChange={(e) => majAutre(a.cle, { motif: e.target.value })}
                    placeholder="Décris la panne de cet équipement"
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-brand-green focus:ring-2 focus:ring-brand-green/20"
                  />
                </div>
              </div>
            );
          })}

          {siteId && (
            <button
              type="button"
              onClick={ajouterAutre}
              disabled={chargementEquipements || equipements.length < 2}
              className="inline-flex items-center gap-1.5 rounded-lg border border-dashed border-brand-green px-3 py-2 text-sm font-semibold text-brand-green-dark hover:bg-brand-green/5 disabled:opacity-50"
            >
              <Plus className="h-4 w-4" strokeWidth={2.5} /> Ajouter un autre équipement
            </button>
          )}
        </div>

        <div className="mt-5 space-y-3 border-t border-slate-100 pt-4">
          <h2 className="text-sm font-bold text-slate-900">Contact</h2>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">N° Demande Client</label>
            <input
              name="numero_demande_client"
              defaultValue={initial?.numeroDemandeClient ?? "Pas de référence"}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-brand-green focus:ring-2 focus:ring-brand-green/20"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">
              Email du contact (pour pouvoir lui répondre)
            </label>
            {contactsDuSite.length > 0 && (
              <select
                value={choixEmail}
                onChange={(e) => choisirEmail(e.target.value)}
                className="mb-2 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-brand-green focus:ring-2 focus:ring-brand-green/20"
              >
                {contactsDuSite.map((c, n) => (
                  <option key={n} value={String(n)}>
                    {c.nom ? `${c.nom} — ${c.courriel}` : c.courriel}
                  </option>
                ))}
                <option value={AUTRE_EMAIL}>Autre adresse</option>
              </select>
            )}
            <input
              ref={emailRef}
              type="email"
              name="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Pré-rempli avec le courriel responsable du site si connu"
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-brand-green focus:ring-2 focus:ring-brand-green/20"
            />
          </div>
          {isAdmin && (
            <div>
              <input type="hidden" name="copies" value={copiesEnvoyees.join(",")} />
              <p className="mb-1 text-xs font-medium text-slate-600">En copie</p>
              {contactsCopie.length === 0 && !siteId && <p className="text-xs text-slate-400">Choisis d&apos;abord le site.</p>}
              {contactsCopie.map((c) => (
                <label key={c.email} className="flex items-start gap-2 py-0.5 text-sm text-slate-700">
                  <input
                    type="checkbox"
                    checked={copies.some((x) => x.toLowerCase() === c.email.toLowerCase())}
                    onChange={() =>
                      setCopies((cs) =>
                        cs.some((x) => x.toLowerCase() === c.email.toLowerCase()) ? cs.filter((x) => x.toLowerCase() !== c.email.toLowerCase()) : [...cs, c.email],
                      )
                    }
                    className="mt-0.5 h-4 w-4 accent-brand-green"
                  />
                  <span>
                    {c.role} — {c.nom || c.email} <span className="text-xs text-slate-400">{c.email}</span>
                  </span>
                </label>
              ))}
              {copies
                .filter((x) => x.toLowerCase() !== email.trim().toLowerCase() && !contactsCopie.some((c) => c.email.toLowerCase() === x.toLowerCase()))
                .map((x) => (
                  <label key={x} className="flex items-center gap-2 py-0.5 text-sm text-slate-700">
                    <input type="checkbox" checked onChange={() => setCopies((cs) => cs.filter((y) => y !== x))} className="h-4 w-4 accent-brand-green" />
                    {x}
                  </label>
                ))}
              <input
                type="email"
                value={autreCopie}
                onChange={(e) => setAutreCopie(e.target.value)}
                placeholder="Autre email en copie (facultatif)"
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-brand-green focus:ring-2 focus:ring-brand-green/20"
              />
            </div>
          )}
          <label className="flex items-center gap-2 text-sm text-slate-700">
            <input
              type="checkbox"
              name="envoyer_email"
              value="1"
              defaultChecked={!initial?.emailDejaEnvoye}
              disabled={!email}
              className="h-4 w-4 accent-brand-green disabled:opacity-50"
            />
            Envoyer prise en compte par mail
          </label>
        </div>

        <div className="mt-5 border-t border-slate-100 pt-4">
          <h2 className="mb-3 text-sm font-bold text-slate-900">Affectation</h2>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">Intervenant assigné</label>
            <select
              name="intervenant_id"
              defaultValue={initial?.intervenantId ?? ""}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-brand-green focus:ring-2 focus:ring-brand-green/20"
            >
              <option value="">— Non assigné —</option>
              {techniciens.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">Date d&apos;intervention prévue</label>
            <input
              type="date"
              name="date_intervention_prevue"
              defaultValue={initial?.dateInterventionPrevue}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-brand-green focus:ring-2 focus:ring-brand-green/20"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">Heure d&apos;intervention prévue</label>
            <input
              type="time"
              name="heure_intervention_prevue"
              defaultValue={initial?.heureInterventionPrevue}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-brand-green focus:ring-2 focus:ring-brand-green/20"
            />
          </div>
          </div>
        </div>

        <div className="mt-6 flex justify-end">
          <button
            type="submit"
            onClick={verifierSite}
            disabled={pending}
            className="rounded-xl bg-red-700 px-6 py-2.5 text-sm font-semibold text-white shadow-md transition hover:bg-red-800 disabled:opacity-60"
          >
            {idDepannage
              ? pending
                ? "Enregistrement..."
                : "Enregistrer"
              : pending
                ? "Création..."
                : "Créer le dépannage"}
          </button>
        </div>
      </form>
    </div>
  );
}

function FicheEquipement({ equipement }: { equipement: EquipementDuSite | undefined }) {
  if (!equipement) return null;
  return (
    <p
      className="truncate whitespace-nowrap rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-700"
      title={`${equipement.nom} : ${equipement.fiche || "fiche équipement non renseignée"}`}
    >
      <span className="font-semibold text-slate-900">{equipement.nom}</span>
      {equipement.fiche ? ` : ${equipement.fiche}` : " : fiche équipement non renseignée"}
    </p>
  );
}
