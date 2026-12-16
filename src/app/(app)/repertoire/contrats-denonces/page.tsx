import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Tableur } from "@/components/tableur";
import { formaterDate } from "@/lib/format";
import { libellePartie } from "@/lib/repertoire/denonciation";

export const dynamic = "force-dynamic";

export default async function ContratsDenoncesPage() {
  await requireAdmin();
  const supabase = await createClient();
  const { data } = await supabase
    .from("sites")
    .select("id, nom, site, n_affaire, denonciation_le, denonciation_par, denonciation_fin, denonciation_motif, denonciation_observation, denonciation_courrier_id, montant_contrat_av")
    .not("denonciation_le", "is", null)
    .order("denonciation_fin", { ascending: true });
  const lignes = data ?? [];
  const jour = new Intl.DateTimeFormat("en-CA", { timeZone: "Indian/Reunion" }).format(new Date());
  const enCours = lignes.filter((l) => (l.denonciation_fin ?? "") >= jour).length;

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">Contrats dénoncés</h1>
        <p className="text-sm text-slate-500">
          {lignes.length} contrat(s) dénoncé(s) · {enCours} encore en cours jusqu&apos;à leur date de fin. Un site passe hors contrat le lendemain de sa date
          de fin.
        </p>
      </div>
      <Tableur
        colonnes={[
          { titre: "Client" },
          { titre: "Site" },
          { titre: "N° affaire", largeur: "110px" },
          { titre: "Dénoncé par", largeur: "120px" },
          { titre: "Courrier du", largeur: "120px" },
          { titre: "Fin le", largeur: "120px" },
          { titre: "État", largeur: "120px" },
          { titre: "Motif" },
          { titre: "Montant annuel HT", droite: true, largeur: "140px" },
          { titre: "Courrier", largeur: "90px" },
        ]}
        lignes={lignes.map((l) => [
          <Link key="c" href={`/repertoire/clients/${l.id}`} className="font-semibold text-brand-green-dark hover:underline">
            {l.nom}
          </Link>,
          l.site,
          l.n_affaire,
          libellePartie(l.denonciation_par),
          formaterDate(l.denonciation_le ?? ""),
          formaterDate(l.denonciation_fin ?? ""),
          (l.denonciation_fin ?? "") >= jour ? (
            <span key="e" className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-800">En cours</span>
          ) : (
            <span key="e" className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-600">Terminé</span>
          ),
          [l.denonciation_motif, l.denonciation_observation].filter(Boolean).join(" — "),
          l.montant_contrat_av,
          l.denonciation_courrier_id ? (
            <a key="l" href={`/repertoire/courriers/${l.denonciation_courrier_id}/pdf`} target="_blank" rel="noreferrer" className="font-semibold text-violet-700 underline">
              Voir
            </a>
          ) : (
            "—"
          ),
        ])}
        valeurs={lignes.map((l) => [l.nom, undefined, undefined, undefined, undefined, undefined, (l.denonciation_fin ?? "") >= jour ? "En cours" : "Terminé", undefined, undefined, undefined])}
        vide="Aucun contrat dénoncé."
      />
    </div>
  );
}
