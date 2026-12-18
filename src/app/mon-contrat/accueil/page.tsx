import Link from "next/link";
import { Building2, CalendarDays, ChevronRight, FileSignature, Wrench, type LucideIcon } from "lucide-react";
import { anneeClient, previsionnelClient } from "@/lib/espace-client/previsionnel";
import { accesClient } from "@/lib/espace-client/session-site";
import { depannagesClient, devisClient } from "@/lib/espace-client/donnees-parc";
import { jourCourt } from "../sites/[id]/carte";
import { EnteteClient } from "../entete-client";

export const dynamic = "force-dynamic";

function Tuile({
  href,
  titre,
  icone: Icone,
  couleur,
  alerte,
  lignes,
}: {
  href: string;
  titre: string;
  icone: LucideIcon;
  couleur: string;
  alerte?: { texte: string; href: string };
  lignes: string[];
}) {
  return (
    <div className="flex min-w-0 flex-col gap-3 rounded-2xl bg-white p-5 shadow-sm transition hover:shadow-md">
      <Link href={href} className="flex items-center gap-3">
        <span className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl text-white shadow-sm ${couleur}`}>
          <Icone className="h-6 w-6" />
        </span>
        <span className="flex-1 text-lg font-bold text-slate-900">{titre}</span>
        <ChevronRight className="h-5 w-5 shrink-0 text-slate-300" />
      </Link>
      {alerte && (
        <Link href={alerte.href} className="flex items-center justify-between gap-2 rounded-xl bg-amber-100 px-3 py-2 text-sm font-bold text-amber-800 hover:bg-amber-200">
          {alerte.texte}
          <ChevronRight className="h-4 w-4 shrink-0" />
        </Link>
      )}
      <Link href={href} className="flex-1">
        <ul className="space-y-1 text-sm text-slate-600">
          {lignes.map((l) => (
            <li key={l}>{l}</li>
          ))}
        </ul>
      </Link>
    </div>
  );
}

const pluriel = (n: number, un: string, plusieurs: string) => `${n} ${n > 1 ? plusieurs : un}`;

export default async function AccueilClientPage() {
  const { admin, email, sites } = await accesClient();
  const ids = sites.map((s) => s.id);
  const anneePrev = anneeClient(null);
  const [devis, depannages, { count: nbEquipements }, previsionnel] = await Promise.all([
    Promise.all(ids.map((id) => devisClient(admin, id))).then((l) => l.flat()),
    Promise.all(ids.map((id) => depannagesClient(admin, id))).then((l) => l.flat()),
    ids.length
      ? admin.from("equipements").select("id", { count: "exact", head: true }).in("site_id", ids)
      : Promise.resolve({ count: 0 }),
    previsionnelClient(admin, sites, anneePrev),
  ]);
  const prochainPassage = previsionnel.lignes.find((l) => l.confirme && l.tri >= new Date().toISOString().slice(0, 10)) ?? previsionnel.lignes.find((l) => !l.confirme);

  const enAttente = devis.filter((d) => d.attenteAccord).length;
  const commandes = devis.filter((d) => d.etat === "Commandé — travaux à venir").length;
  const realises = devis.filter((d) => d.etat === "Travaux réalisés").length;

  const aujourdhui = new Date().toISOString().slice(0, 10);
  const annee = aujourdhui.slice(0, 4);
  const enCours = depannages.filter((d) => d.etat !== "realisee");
  const prochaine = enCours
    .filter((d) => d.etat === "planifiee" && d.datePrevue >= aujourdhui)
    .map((d) => d.datePrevue)
    .sort()[0];
  const realiseesAnnee = depannages.filter((d) => d.etat === "realisee" && d.dateDemande.startsWith(annee)).length;

  const hrefSites = sites.length === 1 ? `/mon-contrat/sites/${sites[0].id}` : "/mon-contrat/sites";

  return (
    <div className="space-y-5">
      <EnteteClient titre="Bienvenue" sousTitre={`Connecté avec ${email}`} retour={false} />
      {sites.length === 0 ? (
        <p className="rounded-2xl bg-white p-6 text-center text-sm text-slate-500 shadow-sm">
          Aucun site n&apos;est ouvert pour cette adresse. Contactez-nous à ogec.services@orange.fr.
        </p>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
          <Tuile
            href="/mon-contrat/devis"
            titre="Mes devis"
            icone={FileSignature}
            couleur="bg-blue-600"
            alerte={enAttente ? { texte: `${pluriel(enAttente, "devis attend", "devis attendent")} votre accord`, href: "/mon-contrat/devis?etat=attente" } : undefined}
            lignes={[
              enAttente ? "" : "Aucun devis en attente de votre accord",
              pluriel(commandes, "devis commandé, travaux à venir", "devis commandés, travaux à venir"),
              pluriel(realises, "devis réalisé", "devis réalisés"),
            ].filter(Boolean)}
          />
          <Tuile
            href="/mon-contrat/depannages"
            titre="Mes dépannages"
            icone={Wrench}
            couleur="bg-orange-500"
            alerte={enCours.length ? { texte: pluriel(enCours.length, "demande en cours", "demandes en cours"), href: "/mon-contrat/depannages?etat=en-cours" } : undefined}
            lignes={[
              enCours.length ? "" : "Aucune demande en cours",
              prochaine ? `Prochaine intervention prévue le ${jourCourt(prochaine)}` : "",
              pluriel(realiseesAnnee, `intervention réalisée en ${annee}`, `interventions réalisées en ${annee}`),
            ].filter(Boolean)}
          />
          <Tuile
            href="/mon-contrat/previsionnel"
            titre="Planning prévisionnel"
            icone={CalendarDays}
            couleur="bg-teal-600"
            lignes={[
              pluriel(previsionnel.lignes.length, `passage d'entretien prévu en ${anneePrev}`, `passages d'entretien prévus en ${anneePrev}`),
              prochainPassage ? `Prochain : ${prochainPassage.semaines ? `${prochainPassage.semaines} — ` : ""}${prochainPassage.dates}` : "",
            ].filter(Boolean)}
          />
          <Tuile
            href={hrefSites}
            titre={sites.length === 1 ? "Mon site" : "Mes sites"}
            icone={Building2}
            couleur="bg-[#4f9a41]"
            lignes={[pluriel(sites.length, "site", "sites"), pluriel(nbEquipements ?? 0, "équipement suivi", "équipements suivis")]}
          />
        </div>
      )}
    </div>
  );
}
