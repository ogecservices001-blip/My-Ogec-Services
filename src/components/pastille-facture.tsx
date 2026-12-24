import { dansLeRegistre } from "@/lib/facturation/registre";

export function lienFacture(numero: string, le: string | null | undefined): string {
  return dansLeRegistre(le ?? "") ? `/facturation/encaissements/pdf?numero=${encodeURIComponent(numero)}` : "/facturation/factures";
}

export function PastilleFacture({ numero, le }: { numero: string | null | undefined; le: string | null | undefined }) {
  if (!numero) return null;
  const pdf = dansLeRegistre(le ?? "");
  return (
    <a
      href={lienFacture(numero, le)}
      target={pdf ? "_blank" : undefined}
      rel={pdf ? "noopener noreferrer" : undefined}
      title={`Facture ${numero}`}
      className="shrink-0 rounded-full bg-green-100 px-2 py-0.5 text-[11px] font-bold text-green-800 hover:bg-green-200"
    >
      Facturé
    </a>
  );
}
