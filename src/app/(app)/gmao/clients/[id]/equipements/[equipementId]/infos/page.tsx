import { notFound } from "next/navigation";
import { ReserveTechnicien } from "@/components/gmao/reserve-technicien";
import { peutIntervenir } from "@/lib/gmao/realisation";
import { requireProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { FilAjouter } from "@/components/fil-extra-context";
import type { Equipement, TypeEquipement, ReferenceHoraire } from "@/lib/gmao/types";
import { InfosForm } from "./infos-form";

export default async function InfosEquipementPage({ params }: { params: Promise<{ id: string; equipementId: string }> }) {
  const profile = await requireProfile();
  const { id, equipementId } = await params;
  const supabase = await createClient();
  const [{ data: site }, { data: eqData }, { data: references }, { data: techniciens }] = await Promise.all([
    supabase.from("sites").select("id, nom, site").eq("id", id).single(),
    supabase.from("equipements").select("*").eq("id", equipementId).eq("site_id", id).single(),
    supabase.from("references_horaires").select("*"),
    supabase.from("profiles").select("name").in("role", ["technicien", "en_attente"]).order("name"),
  ]);
  if (!site || !eqData) notFound();
  if (!peutIntervenir(profile, (eqData as Equipement).type_equipement_id)) return <ReserveTechnicien siteId={id} nom={(eqData as Equipement).nom} />;
  const equipement = eqData as Equipement;
  const { data: typeData } = await supabase.from("types_equipement").select("*").eq("id", equipement.type_equipement_id).single();
  if (!typeData) notFound();

  return (
    <div>
      <FilAjouter
        maillons={[
          { nom: site.site || site.nom, href: `/gmao/clients/${id}/equipements` },
          { nom: equipement.nom, href: `/gmao/clients/${id}/equipements/${equipementId}` },
          { nom: "Modifier les informations" },
        ]}
      />
      <InfosForm
        siteId={id}
        equipement={equipement}
        type={typeData as TypeEquipement}
        references={(references ?? []) as ReferenceHoraire[]}
        nomsTechniciens={[...new Set((techniciens ?? []).map((t) => t.name).filter(Boolean))]}
        bloquerChampsBureau={profile.role !== "admin"}
      />
    </div>
  );
}
