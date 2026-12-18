import { readFile } from "fs/promises";
import path from "path";
import { Document, Page, View, Text, Image, StyleSheet, renderToBuffer } from "@react-pdf/renderer";
import { PDFDocument } from "pdf-lib";
import type { Tables } from "@/lib/types";
import type { Interlocuteur } from "@/lib/validation/fournisseur";
import { formaterDate, telInternational, indicatifTel } from "@/lib/format";
import { OGEC, ATTESTATION_CAPACITE, DESTINATION_CONSOMMABLES, enStockFournisseur, phraseAccuseReception } from "./constants";
import { type LigneCommande, montantLigne, calculerTotaux, eur, libelleLigneTva } from "./format";

type Commande = Tables<"commandes_fournisseur">;
type Devis = Tables<"devis">;
type Fournisseur = Tables<"fournisseurs">;

const BLEU = "#1375D0";
const ENCRE = "#14202E";
const GRIS = "#697382";
const LIGNE = "#CBD3DD";
const FOND_SECTION = "#E2EEFB";

const MENTION_LEGALE =
  `la société ogec services est titulaire de l'autorisation préfectorale n°${ATTESTATION_CAPACITE.numero}-r2, ` +
  "conformément à l'article r.543-106, délivrée par l'organisme bureau veritas " +
  "certifications et ministere de l'environnement, relative aux travaux de manipulation " +
  `des fluides frigorigènes (valable du ${ATTESTATION_CAPACITE.validiteDu} au ${ATTESTATION_CAPACITE.validiteAu}).`;

/// Règle d'espacement : un pas vertical de base (ESPACE) et ses multiples,
/// adapté à la longueur du bon. Un bon court s'étale pour occuper la page,
/// un bon long se resserre ; le pas de référence (6) correspond à un bon
/// d'environ 6 lignes d'articles, qui remplit alors juste la page.
const INTERLIGNE = 1.4;
const PAS_REFERENCE = 6;
const LIGNES_REFERENCE = 6;

function pasPourContenu(lignes: { designation: string }[], adresseLivraison: string): number {
  const lignesTexte =
    lignes.reduce((n, l) => n + Math.max(1, Math.ceil(l.designation.length / 45)), 0) +
    Math.max(0, Math.ceil(adresseLivraison.length / 80) - 1);
  const pas = PAS_REFERENCE + (LIGNES_REFERENCE - lignesTexte) * 0.35;
  return Math.min(8, Math.max(4, pas));
}

function creerStyles(ESPACE: number, K: number) {
  return StyleSheet.create({
  page: { paddingTop: 32, paddingBottom: 40, paddingHorizontal: 32, fontSize: 9.5 * K, color: ENCRE, fontFamily: "Helvetica", lineHeight: INTERLIGNE },
  footer: { position: "absolute", bottom: 14, left: 32, right: 32, textAlign: "center" },
  footerText: { fontSize: 6.5 * K, color: GRIS, lineHeight: 1.3 },
  headerRow: { flexDirection: "row", alignItems: "center" },
  logo: { width: 96, height: 44 },
  headerInfo: { flex: 1, marginLeft: ESPACE * 3 },
  companyName: { fontSize: 12 * K, fontFamily: "Helvetica-Bold", marginBottom: ESPACE / 2 },
  companySub: { fontSize: 8 * K, color: GRIS },
  numeroBox: { marginLeft: ESPACE * 2, backgroundColor: FOND_SECTION, paddingVertical: ESPACE * 1.5, paddingHorizontal: 10, alignItems: "center", borderRadius: 3 },
  numeroText: { fontSize: 11 * K, fontFamily: "Helvetica-Bold", textAlign: "center" },
  titleRow: { marginTop: ESPACE * 4.5, marginBottom: ESPACE * 2 },
  title: { fontSize: 18 * K, fontFamily: "Helvetica-Bold", color: BLEU },
  section: { backgroundColor: BLEU, paddingHorizontal: ESPACE, paddingVertical: ESPACE / 2, marginBottom: ESPACE * 1.5, marginTop: ESPACE * 3 },
  sectionText: { fontSize: 10 * K, fontFamily: "Helvetica-Bold", color: "white" },
  kvRow: { flexDirection: "row", paddingVertical: ESPACE / 2.5 },
  kvKey: { width: 112, fontSize: 9.5 * K, fontFamily: "Helvetica-Bold" },
  kvVal: { flex: 1, fontSize: 9.5 * K },
  deuxCol: { flexDirection: "row", gap: ESPACE * 4 },
  col: { flex: 1 },
  table: { borderTopWidth: 0.6, borderTopColor: LIGNE },
  tableHeaderRow: { flexDirection: "row", backgroundColor: FOND_SECTION },
  tableRow: { flexDirection: "row", borderTopWidth: 0.6, borderTopColor: LIGNE },
  tdCode: { flex: 1, fontSize: 9 * K, paddingVertical: ESPACE, paddingHorizontal: ESPACE * 0.8 },
  tdDesignation: { flex: 2.6, fontSize: 9 * K, paddingVertical: ESPACE, paddingHorizontal: ESPACE * 0.8 },
  tdNb: { flex: 0.7, fontSize: 9 * K, paddingVertical: ESPACE, paddingHorizontal: ESPACE * 0.8 },
  tdPu: { flex: 1, fontSize: 9 * K, paddingVertical: ESPACE, paddingHorizontal: ESPACE * 0.8 },
  tdRemise: { flex: 0.7, fontSize: 9 * K, paddingVertical: ESPACE, paddingHorizontal: ESPACE * 0.8 },
  tdMontant: { flex: 1.2, fontSize: 9 * K, paddingVertical: ESPACE, paddingHorizontal: ESPACE * 0.8 },
  thText: { fontSize: 9 * K, fontFamily: "Helvetica-Bold" },
  totauxBox: { alignSelf: "flex-end", width: 270, marginTop: ESPACE * 2.5 },
  totalRow: { flexDirection: "row", justifyContent: "space-between", paddingVertical: ESPACE / 2 },
  totalLabel: { fontSize: 9.5 * K },
  totalValeur: { fontSize: 9.5 * K, textAlign: "right" },
  totalTtcLabel: { fontSize: 10.5 * K, fontFamily: "Helvetica-Bold" },
  totalTtcValeur: { fontSize: 10.5 * K, fontFamily: "Helvetica-Bold", textAlign: "right" },
});
}

type Styles = ReturnType<typeof creerStyles>;

function Kv({ k, v, styles, largeur }: { k: string; v: string; styles: Styles; largeur?: number }) {
  if (!v) return null;
  return (
    <View style={styles.kvRow}>
      <Text style={largeur ? [styles.kvKey, { width: largeur }] : styles.kvKey}>{k} :</Text>
      <Text style={styles.kvVal}>{v}</Text>
    </View>
  );
}

function Section({ titre, styles }: { titre: string; styles: Styles }) {
  return (
    <View style={styles.section}>
      <Text style={styles.sectionText}>{titre}</Text>
    </View>
  );
}

function CommandeDocument({
  commande,
  devis,
  fournisseur,
  logo,
  pas,
  echelle,
}: {
  commande: Commande;
  devis: Devis | null;
  fournisseur: Fournisseur;
  logo: Buffer | null;
  pas: number;
  echelle: number;
}) {
  const interlocuteur = commande.interlocuteur as unknown as Interlocuteur;
  const lignes = (commande.lignes as unknown as LigneCommande[]) ?? [];
  const totaux = calculerTotaux(lignes, commande.taux_tva);
  const avecRemise = lignes.some((l) => l.remise && parseFloat(String(l.remise).replace(",", ".")) > 0);
  const metropole = fournisseur.localisation === "Métropole";
  const ESPACE = pas;
  const styles = creerStyles(ESPACE, echelle);

  return (
    <Document>
      <Page size="A4" style={styles.page}>
        <View style={styles.headerRow}>
          {/* eslint-disable-next-line jsx-a11y/alt-text -- Image de @react-pdf/renderer (rendu PDF), pas une balise HTML img */}
          {logo && <Image src={logo} style={styles.logo} />}
          <View style={styles.headerInfo}>
            <Text style={styles.companyName}>{OGEC.raisonSociale}</Text>
            <Text style={styles.companySub}>{OGEC.formeJuridique} — SIRET {OGEC.siret} — TVA {OGEC.tvaIntracom}</Text>
            <Text style={styles.companySub}>{OGEC.adresse} — {OGEC.codePostalCommune}</Text>
            <Text style={styles.companySub}>Tél. 0262 26 00 86 · ogec.services@orange.fr</Text>
          </View>
          <View style={styles.numeroBox}>
            <Text style={styles.numeroText}>{commande.numero.replace("-CONSO-", "-\nCONSO-")}</Text>
          </View>
        </View>

        <View style={styles.titleRow}>
          <Text style={styles.title}>BON DE COMMANDE</Text>
        </View>

        <View style={styles.deuxCol}>
          <View style={styles.col}>
            <Section styles={styles} titre="FOURNISSEUR" />
            <Kv styles={styles} largeur={92} k="Société" v={fournisseur.raison_sociale_exacte || fournisseur.nom} />
            <Kv styles={styles} largeur={92} k="Forme juridique" v={fournisseur.forme_juridique} />
            <Kv styles={styles} largeur={92} k="Adresse" v={[fournisseur.adresse, fournisseur.complement_adresse, [fournisseur.code_postal, fournisseur.commune].filter(Boolean).join(" ")].filter(Boolean).join(", ")} />
            <Kv styles={styles} largeur={92} k="SIRET" v={fournisseur.siret} />
            <Kv styles={styles} largeur={92} k="RCS / RM" v={fournisseur.rcs_rm} />
            <Kv styles={styles} largeur={92} k="TVA intracom." v={fournisseur.tva_intracom} />
            <Kv styles={styles} largeur={92} k="Interlocuteur" v={interlocuteur?.nom} />
            <Kv
              styles={styles}
              largeur={92}
              k="Tél"
              v={telInternational(interlocuteur?.portable || interlocuteur?.tel || "", indicatifTel(fournisseur.localisation))}
            />
            <Kv styles={styles} largeur={92} k="Email" v={interlocuteur?.email} />
          </View>
          <View style={styles.col}>
            <Section styles={styles} titre="COMMANDE" />
            <Kv styles={styles} largeur={128} k="Date" v={commande.date_commande} />
            {devis ? (
              <>
                <Kv styles={styles} largeur={128} k="Référence devis" v={devis.numero} />
                <Kv styles={styles} largeur={128} k="Désignation devis" v={devis.libelle} />
              </>
            ) : (
              <>
                <Kv styles={styles} largeur={128} k="Objet" v="Consommables d'entretien" />
                <Kv styles={styles} largeur={128} k="Destination" v={DESTINATION_CONSOMMABLES} />
              </>
            )}
            <Kv styles={styles} largeur={128} k="Devis fournisseur n°" v={commande.devis_fournisseur_numero} />
            <Kv styles={styles} largeur={128} k="En date du" v={commande.devis_fournisseur_date} />
            <Kv styles={styles} largeur={128} k="Validité de l'offre" v={commande.validite_offre} />
            <Kv styles={styles} largeur={128} k="Conditions de paiement" v={commande.conditions_paiement || fournisseur.delai_paiement} />
            <Kv styles={styles} largeur={128} k="Mode de règlement" v={fournisseur.mode_reglement} />
          </View>
        </View>

        <Section styles={styles} titre="LIVRAISON" />
        <Kv styles={styles} largeur={128} k="Adresse de livraison" v={commande.adresse_livraison} />
        <Kv
          styles={styles}
          largeur={128}
          k="Date de livraison prévue"
          v={
            enStockFournisseur(commande.adresse_livraison) && !commande.date_livraison_prevue
              ? "Sur appel"
              : formaterDate(commande.date_livraison_prevue)
          }
        />
        {metropole && <Kv styles={styles} largeur={128} k="Port" v={commande.port} />}
        {metropole && <Kv styles={styles} largeur={128} k="Incoterm" v={commande.incoterm} />}

        <Section styles={styles} titre="ARTICLES" />
        <View style={styles.table}>
          <View style={styles.tableHeaderRow}>
            <Text style={[styles.tdCode, styles.thText]}>Code</Text>
            <Text style={[styles.tdDesignation, styles.thText]}>Désignation</Text>
            <Text style={[styles.tdNb, styles.thText]}>Qté</Text>
            <Text style={[styles.tdPu, styles.thText]}>PU HT</Text>
            {avecRemise && <Text style={[styles.tdRemise, styles.thText]}>Remise</Text>}
            <Text style={[styles.tdMontant, styles.thText]}>Montant HT</Text>
          </View>
          {lignes.map((l, i) => (
            <View key={i} style={styles.tableRow}>
              <Text style={styles.tdCode}>{l.code}</Text>
              <Text style={styles.tdDesignation}>{l.designation}</Text>
              <Text style={styles.tdNb}>{l.quantite}</Text>
              <Text style={styles.tdPu}>{l.prix_unitaire ? eur(parseFloat(l.prix_unitaire.replace(",", "."))) : "—"}</Text>
              {avecRemise && <Text style={styles.tdRemise}>{l.remise ? `${l.remise} %` : "—"}</Text>}
              <Text style={styles.tdMontant}>{montantLigne(l) !== null ? eur(montantLigne(l)!) : "—"}</Text>
            </View>
          ))}
        </View>

        <View style={styles.totauxBox}>
          <View style={styles.totalRow}>
            <Text style={styles.totalLabel}>Total HT</Text>
            <Text style={styles.totalValeur}>{eur(totaux.ht)}</Text>
          </View>
          {commande.tva_non_applicable ? (
            <View style={styles.totalRow}>
              <Text style={styles.totalLabel}>TVA non applicable</Text>
              <Text style={styles.totalValeur}>—</Text>
            </View>
          ) : (
            totaux.ventilation.map((v) => (
              <View key={v.taux} style={styles.totalRow}>
                <Text style={styles.totalLabel}>{libelleLigneTva(v, totaux.ventilation.length > 1)}</Text>
                <Text style={styles.totalValeur}>{eur(v.tva)}</Text>
              </View>
            ))
          )}
          <View style={styles.totalRow}>
            <Text style={styles.totalTtcLabel}>{commande.tva_non_applicable ? "Total net HT" : "Total TTC"}</Text>
            <Text style={styles.totalTtcValeur}>{eur(totaux.ttc)}</Text>
          </View>
        </View>

        <View style={{ marginTop: ESPACE * 5 }} wrap={false}>
          <Text style={{ fontSize: 9.5 * echelle }}>
            {phraseAccuseReception(commande.adresse_livraison)}
          </Text>
          <Text style={{ fontSize: 9.5 * echelle, marginTop: ESPACE * 2.5 }}>Pour OGEC Services,</Text>
          <Text style={{ fontSize: 9.5 * echelle }}>{commande.redacteur}</Text>
        </View>

        <View style={styles.footer} fixed>
          <Text style={styles.footerText}>{MENTION_LEGALE}</Text>
        </View>
      </Page>
    </Document>
  );
}

let logoCache: Buffer | null | undefined;
async function chargerLogo(): Promise<Buffer | null> {
  if (logoCache !== undefined) return logoCache;
  try {
    logoCache = await readFile(path.join(process.cwd(), "public", "logo-devis.jpg"));
  } catch {
    logoCache = null;
  }
  return logoCache;
}

export async function genererPdfCommande(params: { commande: Commande; devis: Devis | null; fournisseur: Fournisseur }): Promise<Buffer> {
  const logo = await chargerLogo();
  const lignes = (params.commande.lignes as unknown as LigneCommande[]) ?? [];
  const pasInitial = pasPourContenu(lignes, params.commande.adresse_livraison ?? "");
  const essais: [number, number][] = [
    [pasInitial, 1],
    ...[5, 4, 3, 2].filter((p) => p < pasInitial).map((p): [number, number] => [p, 1]),
    [2, 0.92],
    [2, 0.85],
    [1.5, 0.78],
    [1, 0.7],
  ];
  let pdf: Buffer | null = null;
  for (const [pas, echelle] of essais) {
    pdf = await renderToBuffer(<CommandeDocument {...params} logo={logo} pas={pas} echelle={echelle} />);
    if ((await PDFDocument.load(pdf)).getPageCount() <= 1) return pdf;
  }
  return pdf!;
}
