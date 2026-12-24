export function lienFacture(numero: string): string {
  return `/facturation/encaissements/pdf?numero=${encodeURIComponent(numero)}`;
}

export function PastilleFacture({ numero }: { numero: string | null | undefined; le?: string | null }) {
  if (!numero) return null;
  return (
    <a
      href={lienFacture(numero)}
      target="_blank"
      rel="noopener noreferrer"
      title={`Facture ${numero}`}
      className="shrink-0 rounded-full bg-green-100 px-2 py-0.5 text-[11px] font-bold text-green-800 hover:bg-green-200"
    >
      Facturé
    </a>
  );
}
