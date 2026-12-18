import { formuleBonjour } from "@/lib/formule-politesse";
import { formaterDate } from "@/lib/format";
import { prenomNom } from "@/lib/planning/demande-client-email";

export type BiPourMessage = {
  numero: string;
  date: string;
  depannage: boolean;
  techniciens: string[];
  equipement: string;
  localisation: string;
  compteRendu: string;
  horsService: boolean;
};

const enumerer = (l: string[]) => (l.length <= 1 ? l.join("") : `${l.slice(0, -1).join(", ")} et ${l[l.length - 1]}`);

export function messageEnvoiDevis(p: {
  nom: string;
  numero: string;
  libelle: string;
  site: { nom: string; site: string } | null;
  redacteur: string;
  bi: BiPourMessage | null;
  biJoint: boolean;
}): string {
  const lieu = p.site ? [p.site.nom, p.site.site].filter(Boolean).join(" — ") : "";
  const signature = `Cordialement,\n${[prenomNom(p.redacteur), "OGEC Services"].filter(Boolean).join("\n")}`;
  const numero = p.numero ? `notre devis ${p.numero}` : "notre devis";
  if (!p.bi?.depannage) {
    return [
      formuleBonjour(p.nom),
      `Veuillez trouver ci-joint ${numero}${lieu ? ` concernant ${lieu}` : ""}.`,
      p.bi && p.biJoint ? `Ce devis fait suite à notre intervention${p.bi.date ? ` du ${formaterDate(p.bi.date)}` : ""} (bon d'intervention ${p.bi.numero} joint, avec les photos).` : "",
      "Nous restons à votre disposition pour toute question.",
      signature,
    ]
      .filter(Boolean)
      .join("\n\n");
  }
  const bi = p.bi;
  const techs = bi.techniciens.map(prenomNom).filter(Boolean);
  const equipement = bi.equipement ? ` sur l'équipement ${bi.equipement}${bi.localisation ? ` (${bi.localisation})` : ""}` : "";
  const qui = techs.length === 0 ? "nous sommes intervenus" : techs.length === 1 ? `notre technicien ${techs[0]} est intervenu` : `nos techniciens ${enumerer(techs)} sont intervenus`;
  const compteRendu = bi.compteRendu.trim();
  const intro = `Lors de notre intervention de dépannage${bi.date ? ` du ${formaterDate(bi.date)}` : ""}${p.site?.site ? ` sur votre site ${p.site.site}` : ""}, ${qui}${equipement}${compteRendu ? " :" : "."}`;
  return [
    formuleBonjour(p.nom),
    compteRendu ? `${intro}\n« ${compteRendu} »` : intro,
    bi.horsService ? "L'équipement est actuellement hors service." : "",
    [
      `Veuillez trouver ci-joint ${numero}${p.libelle.trim() ? ` pour : ${p.libelle.trim()}` : ""}.`,
      p.biJoint ? `Le bon d'intervention ${bi.numero} est également joint, avec les photos.` : "",
    ]
      .filter(Boolean)
      .join("\n"),
    "Nous restons à votre disposition pour toute question.",
    signature,
  ]
    .filter(Boolean)
    .join("\n\n");
}
