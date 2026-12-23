import { after } from "next/server";
import { avecHeure } from "@/lib/depannage/heure";
import { notifierProfil } from "@/lib/notifications/push";

/// Prévient le technicien sur son téléphone qu'un dépannage lui est affecté.
export function prevenirTechnicien(
  technicienId: string,
  d: { numero: string; client: string; site: string; equipement: string; date: string; heure?: string; message: string },
) {
  const date = d.date ? ` · prévu le ${avecHeure(d.date.split("-").reverse().join("/"), d.heure)}` : "";
  const ligne = [[d.client, d.site].filter(Boolean).join(" — "), d.equipement].filter(Boolean).join(" · ");
  after(() =>
    notifierProfil(technicienId, {
      titre: `Nouveau dépannage N°${d.numero}`,
      texte: [`${ligne}${date}`, d.message.slice(0, 160)].filter(Boolean).join("\n"),
      url: "/",
      tag: `depannage-${d.numero}`,
    }),
  );
}
