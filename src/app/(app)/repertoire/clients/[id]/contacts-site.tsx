"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Mail, Phone, Smartphone } from "lucide-react";
import type { LigneAccesContact } from "@/components/espace-client/acces-mon-contrat";
import { activerAccesClient, couperAccesClient } from "./acces-client-actions";

export type ContactFiche = {
  cle: string;
  role: string;
  nom: string;
  qualite: string;
  fixe: string;
  portable: string;
  emails: string[];
};

const quand = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString("fr-FR", { timeZone: "Indian/Reunion" }) : "");

const lienTel = (numero: string) => `tel:${numero.replace(/[^\d+]/g, "")}`;

export function ContactsSite({
  siteId,
  contacts,
  acces,
  tous,
}: {
  siteId: string;
  contacts: ContactFiche[];
  acces: LigneAccesContact[] | null;
  tous: boolean;
}) {
  const router = useRouter();
  const [enCours, start] = useTransition();
  const [message, setMessage] = useState<{ texte: string; erreur: boolean } | null>(null);
  const parEmail = new Map((acces ?? []).map((a) => [a.email, a]));
  const visibles = tous ? contacts : contacts.filter((c) => c.nom || c.fixe || c.portable || c.emails.length > 0);

  function agir(action: () => Promise<{ ok: true } | { ok: false; erreur: string }>, succes: string) {
    setMessage(null);
    start(async () => {
      const r = await action();
      setMessage(r.ok ? { texte: succes, erreur: false } : { texte: r.erreur, erreur: true });
      router.refresh();
    });
  }

  if (visibles.length === 0) return <p className="text-sm text-slate-400">Aucun contact renseigné</p>;

  return (
    <div>
      <ul className="divide-y divide-slate-100">
        {visibles.map((c) => (
          <li key={c.cle} className="py-2.5 first:pt-0">
            <p className="text-sm font-semibold text-slate-900">
              {c.nom || <span className="font-normal text-slate-300">—</span>}
              <span className="ml-1.5 text-xs font-normal text-slate-500">
                {[c.qualite, c.role].filter(Boolean).join(" · ")}
              </span>
            </p>
            <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-sm">
              {c.fixe && (
                <a href={lienTel(c.fixe)} className="inline-flex items-center gap-1 text-blue-700 hover:underline">
                  <Phone className="h-3.5 w-3.5" strokeWidth={2} />
                  {c.fixe}
                </a>
              )}
              {c.portable && (
                <a href={lienTel(c.portable)} className="inline-flex items-center gap-1 text-blue-700 hover:underline">
                  <Smartphone className="h-3.5 w-3.5" strokeWidth={2} />
                  {c.portable}
                </a>
              )}
            </div>
            {c.emails.map((email) => {
              const a = parEmail.get(email);
              return (
                <div key={email} className="mt-1 flex flex-wrap items-center gap-2 text-sm">
                  <a href={`mailto:${email}`} className="inline-flex min-w-0 items-center gap-1 truncate text-blue-700 hover:underline">
                    <Mail className="h-3.5 w-3.5 shrink-0" strokeWidth={2} />
                    {email}
                  </a>
                  {a && acces && (
                    <span className="ml-auto flex flex-wrap items-center gap-1.5">
                      {a.actif ? (
                        <>
                          <span className="rounded-full bg-green-100 px-2 py-0.5 text-[11px] font-bold text-brand-green-dark" title={a.derniereConnexion ? `Dernière connexion le ${quand(a.derniereConnexion)}` : "Jamais connecté"}>
                            Mon contrat actif{a.inviteLe ? ` · invité le ${quand(a.inviteLe)}` : ""}
                          </span>
                          <button
                            disabled={enCours}
                            onClick={() => agir(() => activerAccesClient(siteId, email), `Invitation renvoyée à ${email}.`)}
                            className="rounded-lg border border-slate-200 px-2 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-60"
                          >
                            Renvoyer l&apos;invitation
                          </button>
                          <button
                            disabled={enCours}
                            onClick={() => {
                              if (confirm(`Couper l'accès de ${email} à ce site ?`)) agir(() => couperAccesClient(siteId, email), `Accès coupé pour ${email}.`);
                            }}
                            className="rounded-lg border border-red-200 px-2 py-1 text-xs font-semibold text-red-600 hover:bg-red-50 disabled:opacity-60"
                          >
                            Couper
                          </button>
                        </>
                      ) : (
                        <button
                          disabled={enCours}
                          onClick={() => agir(() => activerAccesClient(siteId, email), `Accès activé, invitation envoyée à ${email}.`)}
                          className="rounded-lg bg-brand-green px-2.5 py-1 text-xs font-semibold text-white hover:bg-brand-green-dark disabled:opacity-60"
                        >
                          Mon contrat : activer et inviter
                        </button>
                      )}
                    </span>
                  )}
                </div>
              );
            })}
          </li>
        ))}
      </ul>
      {message && <p className={`mt-2 text-sm ${message.erreur ? "text-red-600" : "text-brand-green-dark"}`}>{message.texte}</p>}
    </div>
  );
}
