import Link from "next/link";
import { requireAdmin } from "@/lib/auth";

function Section({ titre, children }: { titre: string; children: React.ReactNode }) {
  return (
    <section className="mb-4 rounded-2xl bg-white p-5 shadow-sm">
      <h2 className="mb-3 text-lg font-bold text-rose-700">{titre}</h2>
      <div className="space-y-2 text-sm leading-relaxed text-slate-700">{children}</div>
    </section>
  );
}

function Tableau({ entetes, lignes }: { entetes: string[]; lignes: (string | number)[][] }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full max-w-2xl border-collapse text-sm">
        <thead>
          <tr>
            {entetes.map((e) => (
              <th key={e} className="border-b border-slate-200 bg-slate-50 px-3 py-2 text-left font-semibold text-slate-800">
                {e}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {lignes.map((l, i) => (
            <tr key={i} className="border-b border-slate-100">
              {l.map((c, j) => (
                <td key={j} className={`px-3 py-1.5 ${j > 0 ? "font-semibold" : ""}`}>
                  {c}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default async function DecompteCongesPage() {
  await requireAdmin();
  return (
    <div>
      <h1 className="mb-1 text-2xl font-bold tracking-tight text-slate-900">Modalités de décompte des congés</h1>
      <p className="mb-4 text-sm text-slate-500">
        Mémo. C&apos;est cette règle qui calcule la colonne « Jours ouvrables décomptés » de la{" "}
        <Link href="/rh/absences" className="font-semibold text-rose-700 underline">
          déclaration des absences
        </Link>
        .
      </p>

      <Section titre="1. Le décompte en jours ouvrables">
        <p>On compte tous les jours de la semaine sauf :</p>
        <ul className="list-disc pl-5">
          <li>le dimanche ;</li>
          <li>les jours fériés chômés dans l&apos;entreprise.</li>
        </ul>
        <p>
          Le samedi est donc décompté, même si l&apos;entreprise ne travaille que du lundi au vendredi. On ne compte jamais plus de 6 jours ouvrables par
          semaine.
        </p>
      </Section>

      <Section titre="2. Le début et la fin du décompte">
        <ul className="list-disc pl-5">
          <li>
            <strong>Premier jour compté</strong> : le premier jour où le salarié aurait dû travailler.
          </li>
          <li>
            <strong>Dernier jour compté</strong> : le dernier jour ouvrable avant la reprise.
          </li>
        </ul>
        <Tableau
          entetes={["Absence", "Jours décomptés"]}
          lignes={[
            ["Du lundi au vendredi, reprise le lundi suivant", "6 (le samedi compte)"],
            ["Deux semaines complètes", "12"],
            ["Le vendredi seul, reprise le lundi", "2 (vendredi et samedi)"],
            ["Du mardi au vendredi, reprise le lundi", "5 (du mardi au samedi)"],
          ]}
        />
        <p className="text-slate-500">
          Une convention ou un usage d&apos;entreprise peut prévoir un décompte plus favorable au salarié, par exemple ne pas compter le samedi d&apos;un
          vendredi isolé. Vérifier la convention régionale.
        </p>
      </Section>

      <Section titre="3. Les jours fériés pendant un congé">
        <ul className="list-disc pl-5">
          <li>
            <strong>Férié chômé dans l&apos;entreprise</strong> : il n&apos;est pas décompté, ce qui allonge le congé d&apos;un jour. C&apos;est vrai aussi quand
            il tombe un samedi.
          </li>
          <li>
            <strong>Férié non chômé dans l&apos;entreprise</strong> : il est décompté comme un jour ordinaire.
          </li>
          <li>
            <strong>Férié tombant un dimanche</strong> : il n&apos;a aucun effet, parce que le dimanche n&apos;est de toute façon pas compté.
          </li>
        </ul>
        <p>
          À La Réunion, il y a un jour férié de plus : le <strong>20 décembre</strong>, fête de l&apos;abolition de l&apos;esclavage.
        </p>
        <p className="pt-2 font-semibold text-slate-800">Exemple : congé du lundi 21/12/2026, reprise le lundi 04/01/2027</p>
        <Tableau
          entetes={["Jour", "Compté"]}
          lignes={[
            ["Du lundi 21/12 au jeudi 24/12", 4],
            ["Vendredi 25/12 (Noël, férié)", 0],
            ["Samedi 26/12", 1],
            ["Du lundi 28/12 au jeudi 31/12", 4],
            ["Vendredi 01/01 (férié)", 0],
            ["Samedi 02/01", 1],
            ["Total", "10 jours ouvrables au lieu de 12"],
          ]}
        />
        <p>
          En 2026, le 20 décembre tombe un dimanche, donc il ne fait rien gagner. En 2027, il tombera un lundi : pour un congé du 20/12/2027 au 02/01/2028,
          seuls 9 jours seraient décomptés (le 20/12, le 25/12 et le 01/01 ne comptent pas).
        </p>
      </Section>

      <Section titre="4. La période de prise des congés">
        <ul className="list-disc pl-5">
          <li>
            La période est fixée par un accord d&apos;entreprise, ou à défaut par la convention de branche. S&apos;il n&apos;y a ni l&apos;un ni l&apos;autre,
            c&apos;est l&apos;employeur qui la fixe, après avis du CSE s&apos;il y en a un. Dans ce dernier cas, elle doit obligatoirement inclure la période du
            1er mai au 31 octobre.
          </li>
          <li>La période doit être annoncée aux salariés au moins 2 mois avant qu&apos;elle commence.</li>
          <li>
            L&apos;ordre des départs est communiqué au moins 1 mois avant. L&apos;employeur tient compte de la situation de famille, de l&apos;ancienneté, et
            d&apos;un éventuel autre emploi du salarié.
          </li>
          <li>Une fois fixées, les dates ne peuvent plus être changées moins d&apos;un mois avant, sauf circonstances exceptionnelles.</li>
        </ul>
        <p>
          <strong>À La Réunion</strong> : beaucoup d&apos;entreprises du BTP veulent faire prendre les congés en décembre-janvier (été austral, vacances
          scolaires). Pour que ce soit la règle normale, il faut que la convention régionale ou un accord d&apos;entreprise le prévoie. Sans un tel texte,
          c&apos;est le cadre légal du 1er mai au 31 octobre qui s&apos;applique.
        </p>
      </Section>

      <Section titre="5. Le congé principal et le fractionnement">
        <ul className="list-disc pl-5">
          <li>Le congé principal (4 semaines) fait au maximum 24 jours ouvrables d&apos;affilée.</li>
          <li>
            Si on le découpe, une partie d&apos;au moins 12 jours ouvrables consécutifs est obligatoire. Sans accord qui dise autre chose, cette partie doit
            être prise entre le 1er mai et le 31 octobre.
          </li>
          <li>Le découpage demande l&apos;accord du salarié, sauf en cas de fermeture de l&apos;entreprise.</li>
        </ul>
        <p className="pt-2 font-semibold text-slate-800">
          Jours de fractionnement : jours du congé principal (24 jours, sans la 5e semaine) pris en dehors du 1er mai au 31 octobre
        </p>
        <Tableau
          entetes={["Jours pris hors période", "Jours en plus"]}
          lignes={[
            ["6 ou plus", "+2 jours"],
            ["3 à 5", "+1 jour"],
            ["0 à 2", "rien"],
          ]}
        />
        <ul className="list-disc pl-5">
          <li>2 semaines en août + 2 semaines en décembre : 12 jours pris hors période, donc +2 jours.</li>
          <li>3 semaines en août + 1 semaine en décembre : 6 jours hors période, donc +2 jours. La 5e semaine n&apos;entre pas dans ce calcul.</li>
          <li>
            4 semaines d&apos;un seul bloc en décembre-janvier : en principe, aucun jour de plus. Le congé n&apos;a pas été découpé, il a seulement été pris hors
            période. À vérifier selon la convention.
          </li>
        </ul>
        <p className="pt-2 font-semibold text-slate-800">Points d&apos;attention</p>
        <ul className="list-disc pl-5">
          <li>Un accord d&apos;entreprise ou une convention peut fixer d&apos;autres règles, ou supprimer ces jours.</li>
          <li>
            Le salarié peut renoncer à ses jours de fractionnement, mais uniquement par un écrit individuel. C&apos;est très courant à La Réunion, quand
            l&apos;employeur accepte des congés à Noël.
          </li>
          <li>Dans le BTP, les jours de fractionnement sont payés par la caisse de congés payés, comme les autres jours de congé.</li>
        </ul>
      </Section>
    </div>
  );
}
