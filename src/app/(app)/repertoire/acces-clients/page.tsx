import Link from "next/link";
import { requireAdminOuAccueil } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { BoutonCouper } from "./bouton-couper";
import { Tableur } from "@/components/tableur";

const quand = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString("fr-FR", { timeZone: "Indian/Reunion", dateStyle: "short", timeStyle: "short" }) : "—";

/// Tous les accès « Mon contrat OGEC » ouverts par le bureau.
export default async function AccesClientsPage() {
  await requireAdminOuAccueil();
  const supabase = await createClient();
  const [{ data: acces }, { data: sites }] = await Promise.all([
    supabase.from("acces_clients").select("*").order("created_at", { ascending: false }),
    supabase.from("sites").select("id, nom, site"),
  ]);
  const siteParId = new Map((sites ?? []).map((s) => [s.id, s]));
  const actifs = (acces ?? []).filter((a) => !a.revoque_le);
  const coupes = (acces ?? []).filter((a) => a.revoque_le);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">Accès Mon contrat OGEC</h1>
        <p className="text-sm text-slate-500">
          Contacts clients qui peuvent consulter leur espace. Pour ouvrir un accès : fiche du site, bloc « Mon contrat OGEC ».
          Adresse de l&apos;espace pour les clients : <span className="font-semibold">/mon-contrat</span>
        </p>
      </div>

      <Tableur
        colonnes={[{ titre: "Client — Site" }, { titre: "Contact" }, { titre: "Invité le" }, { titre: "Dernière connexion" }, { titre: "" }]}
        vide="Aucun accès ouvert pour l'instant."
        lignes={actifs.map((a) => {
          const s = siteParId.get(a.site_id);
          return [
            <Link key="site" href={`/repertoire/clients/${a.site_id}`} className="font-semibold text-slate-800 hover:underline">
              {[s?.nom, s?.site].filter(Boolean).join(" — ") || "Site"}
            </Link>,
            `${a.nom ? `${a.nom} · ` : ""}${a.email}`,
            quand(a.invite_le),
            a.derniere_connexion ? quand(a.derniere_connexion) : "Jamais",
            <BoutonCouper key="couper" siteId={a.site_id} email={a.email} />,
          ];
        })}
        valeurs={actifs.map((a) => {
          const s = siteParId.get(a.site_id);
          return [[s?.nom, s?.site].filter(Boolean).join(" — ") || "Site", null, null, null, null];
        })}
      />

      {coupes.length > 0 && (
        <p className="text-xs text-slate-400">
          Accès coupés : {coupes.map((a) => `${a.email} (${siteParId.get(a.site_id)?.site ?? "site"})`).join(" · ")}
        </p>
      )}
    </div>
  );
}
