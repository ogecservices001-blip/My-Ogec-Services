"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import type { ActionResult } from "@/lib/action-result";
import { TAUX_TVA_DEFAUT, calculerMontants, dansLeRegistre } from "@/lib/facturation/registre";
import { cleObjets, factureValide, totauxFacture, type ObjetFacture } from "@/lib/facturation/facture-preparee";
import { enregistrerPdfFacture } from "@/lib/facturation/pdf-facture";
import { messageErreur, signalerIncident } from "@/lib/incidents";
import { factureDepuisObjets, insererFacture } from "@/lib/facturation/registre-serveur";
import { supprimerFactureRegistre } from "./encaissements/actions";

type TypeLigne = "devis" | "bi";

function table(type: TypeLigne) {
  return type === "devis" ? "devis" : "bons_intervention";
}

function rafraichir() {
  revalidatePath("/facturation");
  revalidatePath("/facturation/factures");
  revalidatePath("/facturation/ca-facturable");
  revalidatePath("/facturation/encaissements");
  revalidatePath("/devis");
}

export async function marquerFacture(
  objets: { type: TypeLigne; id: string }[],
  numero: string,
  date: string,
  avecRetenue = false,
  pieces: { annexes: boolean; releves: boolean } = { annexes: true, releves: false },
): Promise<ActionResult & { numero?: string; factureId?: string; avertissement?: string }> {
  const profile = await requireAdmin();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return { ok: false, erreur: "Saisis la date de la facture." };
  if (objets.length === 0) return { ok: false, erreur: "Rien à facturer." };
  const supabase = await createClient();

  let n = numero.trim();
  let factureId: string | undefined;
  let avertissement: string | undefined;
  if (dansLeRegistre(date)) {
    const preparee = await factureDepuisObjets(supabase, objets, date, avecRetenue, profile.name);
    if (!preparee.ok) return preparee;
    const triees = (objets as ObjetFacture[]).slice().sort((a, b) => a.id.localeCompare(b.id));
    const { data: enregistree } = await supabase.from("factures_preparees").select("contenu").eq("cle", cleObjets(triees)).maybeSingle();
    if (enregistree && factureValide(enregistree.contenu)) {
      const ht = totauxFacture(enregistree.contenu.lignes).ht;
      if (ht !== 0 && Math.abs(ht - preparee.facture.montant_ht) > 0.009) Object.assign(preparee.facture, calculerMontants(ht, TAUX_TVA_DEFAUT, avecRetenue));
    }
    const creee = await insererFacture(supabase, preparee.facture);
    if (!creee.ok) return creee;
    n = creee.facture.numero;
    factureId = creee.facture.id;
    try {
      const pdf = await enregistrerPdfFacture(supabase, creee.facture.id, pieces);
      if (!pdf.ok) throw new Error(pdf.erreur);
      if (pdf.manquants.length) avertissement = `PDF fait, mais : ${pdf.manquants.join(" ; ")}.`;
    } catch (e) {
      avertissement = `Facture enregistrée, mais le PDF n'a pas pu être produit : ${messageErreur(e)}. Tu peux le relancer depuis le Suivi Encaissement.`;
      await signalerIncident({ source: "facture", titre: `PDF de la facture ${n} non produit`, detail: messageErreur(e), objetType: "facture", objetId: creee.facture.id, lien: `/facturation/encaissements?facture=${creee.facture.id}` });
    }
  } else if (!n) {
    return { ok: false, erreur: "Saisis le n° de facture." };
  }

  for (const type of ["devis", "bi"] as const) {
    const ids = objets.filter((o) => o.type === type).map((o) => o.id);
    if (ids.length === 0) continue;
    const { error } = await supabase.from(table(type)).update({ facture_numero: n, facture_le: date }).in("id", ids);
    if (error) return { ok: false, erreur: error.message };
  }
  rafraichir();
  return { ok: true, numero: n, factureId, avertissement };
}

export async function annulerFacture(type: TypeLigne, id: string): Promise<ActionResult> {
  await requireAdmin();
  const supabase = await createClient();
  const { data: ligne } = await supabase.from(table(type)).select("facture_numero").eq("id", id).maybeSingle();
  const numero = String(ligne?.facture_numero ?? "").trim();
  if (numero) {
    const { data: facture } = await supabase.from("factures").select("id").eq("numero", numero).maybeSingle();
    if (facture) {
      const r = await supprimerFactureRegistre(facture.id);
      rafraichir();
      return r;
    }
  }
  const { error } = await supabase.from(table(type)).update({ facture_numero: "", facture_le: null }).eq("id", id);
  if (error) return { ok: false, erreur: error.message };
  rafraichir();
  return { ok: true };
}
