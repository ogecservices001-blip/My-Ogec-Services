import Link from "next/link";

export function Onglets({ base, vue }: { base: string; vue?: string }) {
  const sep = base.includes("?") ? "&" : "?";
  const onglets = [
    { cle: "", libelle: "Interventions", href: base },
    { cle: "previsionnel", libelle: "Prévisionnel", href: `${base}${sep}vue=previsionnel` },
  ];
  const actif = vue === "previsionnel" ? "previsionnel" : "";
  return (
    <div className="mb-5 flex gap-1 rounded-xl bg-white p-1 shadow-sm sm:w-fit">
      {onglets.map((o) => (
        <Link
          key={o.cle || "interventions"}
          href={o.href}
          className={`flex-1 rounded-lg px-4 py-1.5 text-center text-sm font-semibold transition sm:flex-none ${
            actif === o.cle ? "bg-brand-green text-white" : "text-slate-600 hover:bg-slate-100"
          }`}
        >
          {o.libelle}
        </Link>
      ))}
    </div>
  );
}
