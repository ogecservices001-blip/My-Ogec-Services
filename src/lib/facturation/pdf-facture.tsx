import { readFile } from "fs/promises";
import path from "path";
import { Document, Image, Page, StyleSheet, Text, View, renderToBuffer } from "@react-pdf/renderer";
import { PDFDocument } from "pdf-lib";
import type { SupabaseClient } from "@supabase/supabase-js";
import { COLONNES_FACTURE, type FactureRegistre } from "@/lib/facturation/registre";
import {
  cleObjets,
  factureValide,
  montantLigneFacture,
  preparerDepuisRegistre,
  preparerFacture,
  type FacturePreparee,
  type ObjetFacture,
} from "@/lib/facturation/facture-preparee";
import { preparerPiecesJointes } from "@/lib/facturation/pieces-jointes";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Client = SupabaseClient<any>;

export const BUCKET_FACTURES = "factures";

const VERT = "#00843D";
const ROUGE = "#E00000";
const JAUNE = "#FFFFCC";
const GRIS = "#D9D9D9";

const CLAUSE = [
  "1 - La propriété des fournitures ou travaux objets du marché n'est transférée au client qu'après complet paiement du prix convenu en principal, intérêt et frais compris.",
  "2 - Les acomptes perçus resteront acquis au besoin à titre de dommages et intérêts compensatoires.",
  "3 - Les risques relatifs aux fournitures ou travaux sont supportés par le client à compter de la date de réception ou de livraison, laquelle est portée sur le \"procès-verbal de réception\" ou de \"bon de livraison\". A défaut, la mise en demeure, adressée au client, de réceptionner les travaux ou les fournitures transfèrera le risque sur celui-ci.",
  "4 - Retard de règlement : Si les conditions de règlement fixées contractuellement entre les parties mentionnées sur notre facture ne sont pas respectées, les conditions suivantes s'appliqueront de plein droit : des pénalités de retard égales à trois fois le taux d'intérêt légal, ainsi qu'une indemnité forfaitaire de 40 € par facture pour frais de recouvrement (article 5.1 de nos conditions générales de vente).",
  "NOTA : Ces dispositions ne s'appliquent pas aux marchés publics.",
];

const s = StyleSheet.create({
  page: { paddingTop: 26, paddingBottom: 34, paddingHorizontal: 30, fontSize: 9, fontFamily: "Helvetica", color: "#111111" },
  entete: { flexDirection: "row", marginBottom: 10 },
  logo: { width: 120, height: 75 },
  ogec: { marginLeft: 22, width: 200 },
  ogecNom: { fontSize: 11, fontFamily: "Helvetica-Bold", color: VERT, marginBottom: 4 },
  ogecLigne: { fontSize: 7.5, fontFamily: "Helvetica-Bold", color: VERT, lineHeight: 1.35 },
  droite: { flex: 1, alignItems: "flex-end" },
  numero: { fontSize: 9, fontFamily: "Helvetica-Bold" },
  numeroValeur: { color: ROUGE },
  type: { marginTop: 22, fontSize: 18, fontFamily: "Helvetica-Bold", color: ROUGE, borderTopWidth: 1.5, borderLeftWidth: 1.5, borderColor: "#555599", paddingLeft: 6, paddingTop: 4, width: 150 },
  trait: { borderBottomWidth: 2, borderColor: "#000000", marginBottom: 8 },
  infos: { flexDirection: "row", marginBottom: 6 },
  infosGauche: { width: "48%" },
  infoLigne: { flexDirection: "row", marginBottom: 2.5 },
  infoLibelle: { width: 70 },
  infoValeur: { flex: 1 },
  adresse: { width: "52%", fontSize: 10, fontFamily: "Helvetica-Bold", lineHeight: 1.35 },
  table: { borderWidth: 0.8, borderColor: "#000000" },
  ligneEntete: { flexDirection: "row", borderBottomWidth: 0.8, borderColor: "#000000", fontFamily: "Helvetica-Bold" },
  cQte: { width: "12%", textAlign: "center", paddingVertical: 2, borderRightWidth: 0.8, borderColor: "#000000" },
  cDesc: { width: "56%", paddingVertical: 2, paddingHorizontal: 4, borderRightWidth: 0.8, borderColor: "#000000" },
  cPu: { width: "15%", textAlign: "right", paddingVertical: 2, paddingHorizontal: 4, borderRightWidth: 0.8, borderColor: "#000000" },
  cTotal: { width: "17%", textAlign: "right", paddingVertical: 2, paddingHorizontal: 4, backgroundColor: JAUNE },
  ligne: { flexDirection: "row" },
  titreBloc: { backgroundColor: GRIS, paddingVertical: 8, paddingHorizontal: 6, marginVertical: 6, fontSize: 9.5, fontFamily: "Helvetica-Bold", color: ROUGE, textAlign: "center" },
  reference: { fontSize: 8.5, marginBottom: 2 },
  important: { fontSize: 8, textAlign: "center", marginTop: 14, marginBottom: 4, lineHeight: 1.35 },
  totaux: { flexDirection: "row", marginTop: 8 },
  paiement: { width: "52%" },
  totauxDroite: { width: "48%" },
  totalLigne: { flexDirection: "row", justifyContent: "flex-end", marginBottom: 3 },
  totalLibelle: { width: 110, textAlign: "right", paddingRight: 6 },
  totalValeur: { width: 90, textAlign: "right", backgroundColor: JAUNE, paddingHorizontal: 4, paddingVertical: 1.5, borderWidth: 0.5, borderColor: "#999999" },
  totalFort: { fontFamily: "Helvetica-Bold" },
  bloc: { flexDirection: "row", marginBottom: 3 },
  blocLibelle: { width: 70, fontFamily: "Helvetica-Bold" },
  mentions: { fontSize: 7.5, color: "#333333", marginTop: 8, lineHeight: 1.35 },
  reserve: { position: "absolute", bottom: 40, left: 30, right: 30, fontSize: 7.5, fontFamily: "Helvetica-Oblique", textAlign: "center", borderWidth: 0.8, borderColor: "#000000", padding: 5, lineHeight: 1.35 },
  pied: { position: "absolute", bottom: 16, left: 30, right: 30, fontSize: 7, color: "#777777", textAlign: "center" },
  clauseTitre: { fontSize: 13, fontFamily: "Helvetica-Bold", textAlign: "center", marginTop: 40, marginBottom: 24 },
  clause: { fontSize: 10, marginBottom: 14, textAlign: "justify", lineHeight: 1.4 },
});

const eur = (v: number) => `${v.toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).replace(/\u202f|\u00a0/g, " ")} €`;

const prixUnitaire = (pu: string) => {
  const brut = pu.trim();
  if (!brut) return "";
  const v = Number(brut.replace(/[\s\u202f\u00a0€]/g, "").replace(",", "."));
  return Number.isFinite(v) ? eur(v) : `${brut} €`;
};
const fr = (iso: string) => (/^\d{4}-\d{2}-\d{2}/.test(iso) ? iso.slice(0, 10).split("-").reverse().join("/") : iso);

let logoCache: Buffer | null | undefined;
async function chargerLogo(): Promise<Buffer | null> {
  if (logoCache !== undefined) return logoCache;
  try {
    logoCache = await readFile(path.join(process.cwd(), "public", "logo-facture.png"));
  } catch {
    logoCache = null;
  }
  return logoCache;
}

function DocumentFacture({ f, d, logo }: { f: FactureRegistre; d: FacturePreparee; logo: Buffer | null }) {
  const avoir = f.type === "avoir";
  const infos: [string, string][] = [
    ["N° Client", d.numeroClient],
    ["Contrat", d.contrat],
    ["N° BI", d.numeroBi],
    ["Devis", d.devis],
    ["Date", fr(f.date_facture)],
    ["Échéance", fr(f.echeance)],
    ["Ordre service", d.ordreService],
    ["Tél", d.tel],
  ];
  const [site, ...suite] = d.titre.split(" - ");
  return (
    <Document title={`${avoir ? "Avoir" : "Facture"} ${f.numero}`} author="OGEC Services">
      <Page size="A4" style={s.page}>
        <View style={s.entete}>
          {logo && <Image src={logo} style={s.logo} />}
          <View style={s.ogec}>
            <Text style={s.ogecNom}>Sarl OGEC SERVICES</Text>
            <Text style={s.ogecLigne}>918 Chemin Tour des Roches</Text>
            <Text style={s.ogecLigne}>97460 SAINT PAUL</Text>
            <Text style={s.ogecLigne}>Tél : 02 62 59 27 39</Text>
            <Text style={s.ogecLigne}>Email : ogec.services@orange.fr</Text>
            <Text style={s.ogecLigne}>SIRET : 524 758 976 00020</Text>
          </View>
          <View style={s.droite}>
            <Text style={s.numero}>
              {avoir ? "Avoir" : "Facture"} n° <Text style={s.numeroValeur}>{f.numero}</Text>
            </Text>
            <Text style={s.type}>{avoir ? "AVOIR" : "FACTURE"}</Text>
          </View>
        </View>
        <View style={s.trait} />

        <View style={s.infos}>
          <View style={s.infosGauche}>
            {infos.map(([k, v]) => (
              <View key={k} style={s.infoLigne}>
                <Text style={[s.infoLibelle, k === "N° Client" ? s.totalFort : {}]}>{k}</Text>
                <Text style={s.infoValeur}>{v}</Text>
              </View>
            ))}
          </View>
          <View style={s.adresse}>
            {d.adresse.filter(Boolean).map((l, i) => (
              <Text key={i}>{l}</Text>
            ))}
          </View>
        </View>

        <View style={s.table}>
          <View style={s.ligneEntete} fixed>
            <Text style={s.cQte}>Qté</Text>
            <Text style={s.cDesc}>Description</Text>
            <Text style={s.cPu}>Prix unitaire</Text>
            <Text style={[s.cTotal, { textAlign: "center" }]}>TOTAL</Text>
          </View>
          <View style={s.ligne}>
            <Text style={s.cQte}> </Text>
            <View style={s.cDesc}>
              {d.titre.trim() ? (
                <Text style={s.titreBloc}>
                  {site}
                  {suite.length ? ` - ${suite.join(" - ")}` : ""}
                </Text>
              ) : null}
              {d.references.filter(Boolean).map((r, i) => (
                <Text key={i} style={[s.reference, i === 0 ? s.totalFort : {}]}>
                  {r}
                </Text>
              ))}
            </View>
            <Text style={s.cPu}> </Text>
            <Text style={s.cTotal}> </Text>
          </View>
          {d.lignes
            .filter((l) => l.designation.trim() || l.quantite.trim() || l.pu.trim())
            .map((l, i) => {
              const montant = montantLigneFacture(l);
              const titre = !l.quantite.trim() && !l.pu.trim();
              return (
                <View key={i} style={s.ligne} wrap={false}>
                  <Text style={s.cQte}>{l.quantite}</Text>
                  <Text style={[s.cDesc, titre ? { fontFamily: "Helvetica-Bold", paddingTop: 5 } : {}]}>{l.designation}</Text>
                  <Text style={s.cPu}>{prixUnitaire(l.pu)}</Text>
                  <Text style={s.cTotal}>{montant !== null ? eur(montant) : ""}</Text>
                </View>
              );
            })}
          <View style={s.ligne} wrap={false}>
            <Text style={s.cQte}> </Text>
            <View style={s.cDesc}>
              <Text style={s.important}>
                Important : les règlements par chèque doivent être à l&apos;ordre de OGEC Services,{"\n"}et doivent nous parvenir à l&apos;adresse suivante :{"\n"}918
                Chemin Tour Des Roches{"\n"}97460 - SAINT-PAUL
              </Text>
            </View>
            <Text style={s.cPu}> </Text>
            <Text style={s.cTotal}> </Text>
          </View>
        </View>

        <View style={s.totaux} wrap={false}>
          <View style={s.paiement}>
            <View style={s.bloc}>
              <Text style={s.blocLibelle}>Paiement</Text>
              <Text>Virement ou chèque</Text>
            </View>
            <View style={s.bloc}>
              <Text style={s.blocLibelle}>Commentaires</Text>
              <Text style={{ fontFamily: "Helvetica-BoldOblique" }}>{d.reglement || "Règlement à 30 jours"}, sans escompte</Text>
            </View>
            <View style={s.bloc}>
              <Text style={s.blocLibelle}>VIREMENT</Text>
              <Text style={s.totalFort}>BRED 10107 00755 00631022779 38</Text>
            </View>
            {avoir && f.facture_origine_numero ? (
              <View style={s.bloc}>
                <Text style={s.blocLibelle}>Avoir sur</Text>
                <Text>Facture n° {f.facture_origine_numero}</Text>
              </View>
            ) : null}
          </View>
          <View style={s.totauxDroite}>
            <View style={s.totalLigne}>
              <Text style={s.totalLibelle}>Sous-total H.T.</Text>
              <Text style={[s.totalValeur, s.totalFort]}>{eur(Number(f.montant_ht))}</Text>
            </View>
            <View style={s.totalLigne}>
              <Text style={s.totalLibelle}>T.V.A. {String(Number(f.taux_tva)).replace(".", ",")} %</Text>
              <Text style={s.totalValeur}>{eur(Number(f.montant_ttc) - Number(f.montant_ht))}</Text>
            </View>
            <View style={s.totalLigne}>
              <Text style={[s.totalLibelle, s.totalFort]}>Total T.T.C.</Text>
              <Text style={[s.totalValeur, s.totalFort]}>{eur(Number(f.montant_ttc))}</Text>
            </View>
            {Number(f.retenue_garantie) !== 0 && (
              <>
                <View style={s.totalLigne}>
                  <Text style={s.totalLibelle}>Retenue de garantie 5 %</Text>
                  <Text style={s.totalValeur}>- {eur(Math.abs(Number(f.retenue_garantie)))}</Text>
                </View>
                <View style={s.totalLigne}>
                  <Text style={[s.totalLibelle, s.totalFort]}>Net à payer</Text>
                  <Text style={[s.totalValeur, s.totalFort]}>{eur(Number(f.net_a_payer))}</Text>
                </View>
              </>
            )}
          </View>
        </View>
        <Text style={s.mentions}>
          Échéance : {fr(f.echeance)}. Pas d&apos;escompte pour paiement anticipé. Tout retard de paiement entraîne des pénalités de retard et une indemnité
          forfaitaire pour frais de recouvrement de 40 € (articles L441-10 et D441-5 du Code de commerce, article 5.1 de nos conditions générales de vente).
        </Text>

        <Text style={s.reserve} fixed>
          Le matériel installé reste la propriété de la société OGEC Services jusqu&apos;au paiement intégral (Loi n°80-335 du 12/05/1980). A défaut de paiement
          à l&apos;échéance, le contrat sera résolu de plein droit si bon nous semble, sur simple mise en demeure effectuée par lettre recommandée A.R. et la société
          OGEC Services se réserve le droit de retrait du matériel installé.
        </Text>
        <Text style={s.pied} fixed render={({ pageNumber, totalPages }) => `${f.numero} – Page ${pageNumber}/${totalPages}`} />
      </Page>
      <Page size="A4" style={s.page}>
        <Text style={s.clauseTitre}>CLAUSE DE RÉSERVE DE PROPRIÉTÉ</Text>
        {CLAUSE.map((c, i) => (
          <Text key={i} style={s.clause}>
            {c}
          </Text>
        ))}
        <Text style={s.pied} fixed render={({ pageNumber, totalPages }) => `${f.numero} – Page ${pageNumber}/${totalPages}`} />
      </Page>
    </Document>
  );
}

const trierObjets = (objets: ObjetFacture[]) => objets.slice().sort((a, b) => a.id.localeCompare(b.id));

export async function donneesFacture(supabase: Client, f: FactureRegistre): Promise<FacturePreparee | null> {
  const objets = trierObjets(((f.objets as ObjetFacture[] | null) ?? []).filter((o) => o && (o.type === "bi" || o.type === "devis")));
  if (objets.length === 0) return preparerDepuisRegistre(supabase, f);
  const { data: enregistree } = await supabase.from("factures_preparees").select("contenu").eq("cle", cleObjets(objets)).maybeSingle();
  return enregistree && factureValide(enregistree.contenu) ? enregistree.contenu : preparerFacture(supabase, objets);
}

export type OptionsPdfFacture = { annexes: boolean; releves: boolean };

export async function genererPdfFacture(
  supabase: Client,
  f: FactureRegistre,
  options: OptionsPdfFacture,
): Promise<{ pdf: Buffer; manquants: string[] } | { erreur: string }> {
  const d = await donneesFacture(supabase, f);
  if (!d) return { erreur: "Le contenu de la facture est introuvable (BI ou devis supprimé ?)." };
  const facture = Buffer.from(await renderToBuffer(<DocumentFacture f={f} d={d} logo={await chargerLogo()} />));
  const objets = ((f.objets as ObjetFacture[] | null) ?? []).filter((o) => o && (o.type === "bi" || o.type === "devis"));
  if (!options.annexes || objets.length === 0) return { pdf: facture, manquants: [] };
  const pieces = await preparerPiecesJointes(supabase, objets, options.releves);
  if (!pieces) return { pdf: facture, manquants: ["Pièces jointes introuvables"] };
  const document = await PDFDocument.load(facture);
  const annexes = await PDFDocument.load(pieces.pdf);
  for (const page of await document.copyPages(annexes, annexes.getPageIndices())) document.addPage(page);
  return { pdf: Buffer.from(await document.save()), manquants: pieces.manquants };
}

export async function enregistrerPdfFacture(
  supabase: Client,
  factureId: string,
  options: OptionsPdfFacture,
): Promise<{ ok: true; chemin: string; manquants: string[] } | { ok: false; erreur: string }> {
  const { data } = await supabase.from("factures").select(COLONNES_FACTURE).eq("id", factureId).maybeSingle();
  const f = data as unknown as FactureRegistre | null;
  if (!f) return { ok: false, erreur: "Facture introuvable." };
  if (f.pdf_path) return { ok: true, chemin: f.pdf_path, manquants: [] };
  const r = await genererPdfFacture(supabase, f, options);
  if ("erreur" in r) return { ok: false, erreur: r.erreur };
  const chemin = `${f.annee}/${f.numero}.pdf`;
  const { error: errFichier } = await supabase.storage.from(BUCKET_FACTURES).upload(chemin, r.pdf, { contentType: "application/pdf" });
  if (errFichier) return { ok: false, erreur: errFichier.message };
  const { error } = await supabase.from("factures").update({ pdf_path: chemin }).eq("id", f.id);
  if (error) {
    await supabase.storage.from(BUCKET_FACTURES).remove([chemin]);
    return { ok: false, erreur: error.message };
  }
  return { ok: true, chemin, manquants: r.manquants };
}

export async function telechargerPdfFacture(supabase: Client, chemin: string): Promise<Buffer | null> {
  if (!chemin) return null;
  const { data } = await supabase.storage.from(BUCKET_FACTURES).download(chemin);
  return data ? Buffer.from(await data.arrayBuffer()) : null;
}
