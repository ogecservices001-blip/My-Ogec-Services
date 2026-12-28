import { readFile } from "fs/promises";
import { libelleValidite } from "@/lib/devis/suivi-commercial";
import { delaiAppro } from "./constants";
import path from "path";
import { Document, Page, View, Text, Image, StyleSheet, renderToBuffer } from "@react-pdf/renderer";
import { PDFDocument, StandardFonts } from "pdf-lib";
import type { Tables } from "@/lib/types";
import { OGEC, ATTESTATION_CAPACITE } from "../commandes-fournisseur/constants";
import {
  calculerPrixRevient,
  designationLigneClient,
  prixUniteLigne,
  montantLigneDevis,
  remiseDuDevis,
  remiseActive,
  montantRemise,
  libelleRemise,
  type LigneDevis,
  type CoutRevient,
} from "./pricing";
import { pavesDuDevis, type PaveDevis } from "./paves";
import { initialesDe } from "./numerotation";

type Devis = Tables<"devis">;

const NOIR = "#000000";
const TRAIT_EPAIS = 1.2;
const HAUTEUR_MIN_CORPS = 400;
const BLEU_NOTE = "#0070C0";
const HAUTEUR_LIGNE_TOTAL = 19;

const MENTION_LEGALE =
  `La société OGEC SERVICES est titulaire de l'autorisation préfectorale n°${ATTESTATION_CAPACITE.numero}-R2, ` +
  "conformément à l'article R.543-106, délivrée par l'organisme bureau Veritas Certifications et Ministère de " +
  `l'Environnement, relative aux travaux de manipulation des fluides frigorigènes (valable du ${ATTESTATION_CAPACITE.validiteDu} au ${ATTESTATION_CAPACITE.validiteAu}).`;

const styles = StyleSheet.create({
  page: {
    paddingTop: 16,
    paddingBottom: 34,
    paddingHorizontal: 14,
    fontSize: 10,
    color: NOIR,
    fontFamily: "Times-Roman",
  },
  footerSociete: {
    position: "absolute",
    bottom: 14,
    left: 14,
    right: 14,
    textAlign: "center",
    fontSize: 8,
    fontFamily: "Helvetica",
  },
  headerRow: { flexDirection: "row", alignItems: "flex-start" },
  headerGauche: { flex: 1, paddingLeft: 34 },
  logoBloc: { width: 190, alignItems: "center", marginBottom: 8 },
  logo: { width: 104, height: 48 },
  companyName: { fontSize: 11, fontFamily: "Helvetica-Bold", marginBottom: 6 },
  companySub: { fontSize: 9.5, fontFamily: "Helvetica-Oblique", marginBottom: 4 },
  kvBox: { width: 287 },
  kvRow: { flexDirection: "row", paddingVertical: 2 },
  kvKey: { width: 92, fontSize: 12, fontFamily: "Times-BoldItalic" },
  kvVal: { flex: 1, fontSize: 10, fontFamily: "Helvetica", paddingTop: 1.5 },
  titleBox: {
    marginTop: 12,
    marginBottom: 8,
    minHeight: 36,
    borderWidth: TRAIT_EPAIS,
    borderColor: NOIR,
    paddingVertical: 4,
    paddingHorizontal: 8,
    justifyContent: "center",
  },
  titleText: { fontSize: 10, fontFamily: "Times-BoldItalic", textAlign: "center" },
  titleEquipement: { fontSize: 9.5, fontFamily: "Times-Italic", textAlign: "center", marginTop: 3 },
  tableHeaderRow: {
    flexDirection: "row",
    minHeight: 24,
    borderWidth: TRAIT_EPAIS,
    borderBottomWidth: TRAIT_EPAIS * 2,
    borderColor: NOIR,
    alignItems: "stretch",
  },
  corps: { minHeight: HAUTEUR_MIN_CORPS },
  tableRow: {
    flexDirection: "row",
    borderLeftWidth: TRAIT_EPAIS,
    borderRightWidth: TRAIT_EPAIS,
    borderColor: NOIR,
  },
  lignesVides: { flexGrow: 1 },
  finTableau: { borderTopWidth: TRAIT_EPAIS, borderColor: NOIR },
  tdInd: { width: 33, padding: 3, textAlign: "center", borderRightWidth: TRAIT_EPAIS, fontFamily: "Helvetica", fontSize: 10 },
  tdDesignation: { flex: 1, padding: 3, borderRightWidth: TRAIT_EPAIS, fontFamily: "Times-Roman", fontSize: 10 },
  tdUnite: { width: 36, padding: 3, textAlign: "center", borderRightWidth: TRAIT_EPAIS, fontFamily: "Helvetica", fontSize: 10 },
  tdQte: { width: 36, padding: 3, textAlign: "center", borderRightWidth: TRAIT_EPAIS, fontFamily: "Helvetica", fontSize: 10 },
  tdPu: { width: 73, padding: 3, textAlign: "center", borderRightWidth: TRAIT_EPAIS, fontFamily: "Helvetica", fontSize: 10 },
  tdMontant: { width: 85, padding: 3, textAlign: "center", fontFamily: "Helvetica", fontSize: 10 },
  thText: { fontFamily: "Helvetica-Bold", fontSize: 10, textAlign: "center", paddingTop: 6 },
  thDesignation: { textAlign: "left" },
  titreSection: { fontFamily: "Times-Bold" },
  note: { color: BLEU_NOTE, paddingTop: 36 },
  renvoiNote: { color: BLEU_NOTE, fontFamily: "Times-Bold" },
  piedRow: { flexDirection: "row", marginTop: 10, justifyContent: "space-between" },
  piedCol: { flex: 1 },
  piedLigne: { flexDirection: "row", alignItems: "baseline", minHeight: 19 },
  piedLabel: { width: 138, fontSize: 10 },
  piedDisponible: { fontSize: 8, fontFamily: "Times-Bold" },
  piedValidite: { fontSize: 10, fontFamily: "Times-Bold" },
  totauxBox: { width: 230 },
  totalRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "baseline", minHeight: HAUTEUR_LIGNE_TOTAL },
  totalLabel: { fontSize: 11, fontFamily: "Helvetica" },
  totalValeur: { fontSize: 10, fontFamily: "Helvetica-Bold", textAlign: "right" },
  mentionLegale: {
    marginTop: 12,
    marginHorizontal: 12,
    fontSize: 9.5,
    fontFamily: "Helvetica",
    textAlign: "center",
  },
});

function eur(v: number): string {
  return `${v.toFixed(2)} €`;
}

function dateLongue(date: string): string {
  const [j, m, a] = date.split("/").map(Number);
  if (!j || !m || !a) return date;
  return new Date(Date.UTC(a, m - 1, j)).toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
}

function Kv({ k, v }: { k: string; v: string }) {
  return (
    <View style={styles.kvRow}>
      <Text style={styles.kvKey}>{k} :</Text>
      <Text style={styles.kvVal}>{v}</Text>
    </View>
  );
}

function LigneTexte({ texte, montant, droite, gras, chapitre }: { texte: string; montant?: string; droite?: boolean; gras?: boolean; chapitre?: boolean }) {
  return (
    <View style={styles.tableRow} wrap={false}>
      <Text style={styles.tdInd} />
      <Text style={[styles.tdDesignation, ...(gras ? [styles.titreSection] : []), ...(droite ? [{ textAlign: "right" as const }] : []), ...(chapitre ? [{ fontSize: 8.5 }] : [])]}>
        {texte}
      </Text>
      <Text style={styles.tdUnite} />
      <Text style={styles.tdQte} />
      <Text style={styles.tdPu} />
      <Text style={[styles.tdMontant, ...(gras ? [{ fontFamily: "Helvetica-Bold" }] : [])]}>{montant ?? ""}</Text>
    </View>
  );
}

function DevisDocument({
  devis,
  site,
  logo,
}: {
  devis: Devis;
  site: { nom: string; site: string } | null;
  logo: Buffer | null;
}) {
  const paves = pavesDuDevis(devis).map((p) => ({ ...p, lignes: p.lignes.filter((l) => l.designation.trim()) }));
  const plusieursPaves = paves.length > 1;
  const lignesValides = paves.flatMap((p) => p.lignes);
  const coutRevient = devis.cout_revient as unknown as CoutRevient;
  const prixRevient = calculerPrixRevient(lignesValides, coutRevient);
  const montantDe = (l: LigneDevis) => montantLigneDevis(l, prixRevient.coefficientVente, prixRevient.tauxHoraire);

  const totalHT = lignesValides.reduce((s, l) => s + (montantDe(l) ?? 0), 0);
  const remise = remiseDuDevis(devis);
  const avecRemise = remiseActive(remise);
  const remiseEuros = montantRemise(totalHT, remise);
  const totalNet = totalHT - remiseEuros;
  const tva = Math.round(totalNet * 0.085 * 100) / 100;
  const ttc = totalNet + tva;

  // Pour le client : nom de l'équipement et localisation, jamais le numéro interne (405-02-08).
  const equipementClient = (p: { equipementNom: string; localisation: string }) =>
    [p.equipementNom.split(" — ")[0].trim(), p.localisation.trim()].filter(Boolean).join(" — ");
  const nomsEquipements = paves.map(equipementClient).filter(Boolean).join(", ");
  const titreChapitre = (p: PaveDevis) => (p.equipementId ? "" : (p.chapitre ?? "").trim());
  const sansEquipement = paves.every((p) => !p.equipementId);
  const libelleDevis = plusieursPaves && !sansEquipement ? nomsEquipements || "Plusieurs équipements" : devis.libelle;
  const objet = [site?.site, libelleDevis].filter(Boolean).join(" - ");
  const paveUnique = plusieursPaves ? null : paves[0];
  const equipementTitre = paveUnique
    ? [
        paveUnique.equipementNom.split(" — ")[0].trim() && `Équipement concerné : ${paveUnique.equipementNom.split(" — ")[0].trim()}`,
        paveUnique.localisation.trim() && `Localisation : ${paveUnique.localisation.trim()}`,
      ]
        .filter(Boolean)
        .join(" — ")
    : "";
  const note = (devis.note ?? "").trim();
  const avecRenvoi = Boolean(note) && lignesValides.some((l) => l.noteRef && l.quantite.trim());
  const rangDesLignes = new Map(lignesValides.filter((l) => l.quantite.trim()).map((l, i) => [l, i + 1]));

  return (
    <Document>
      <Page size="A4" style={styles.page}>
        <View style={styles.headerRow}>
          <View style={styles.headerGauche}>
            {/* eslint-disable-next-line jsx-a11y/alt-text -- Image de @react-pdf/renderer (rendu PDF), pas une balise HTML img */}
            <View style={styles.logoBloc}>{logo && <Image src={logo} style={styles.logo} />}</View>
            <Text style={styles.companyName}>Omnium Genie Climatique Services</Text>
            <Text style={styles.companySub}>S.A.R.L. Ogec Services</Text>
            <Text style={styles.companySub}>{OGEC.adresse.toUpperCase()}</Text>
            <Text style={styles.companySub}>{OGEC.codePostalCommune.replace("-", " ").toUpperCase()}</Text>
            <Text style={styles.companySub}>Tel : 02 62 26 00 86</Text>
          </View>
          <View style={styles.kvBox}>
            <Kv k="Devis N°" v={devis.numero || "(brouillon)"} />
            <Kv k="Date" v={dateLongue(devis.date_devis)} />
            <Kv k="Clients" v={site?.nom ?? ""} />
            <Kv k="Sites" v={site?.site ?? ""} />
            <Kv k="Rédacteur" v={initialesDe(devis.redacteur)} />
            <Kv k="Objet" v={libelleDevis} />
          </View>
        </View>

        {objet && (
          <View style={styles.titleBox}>
            <Text style={styles.titleText}>{objet}</Text>
            {equipementTitre && <Text style={styles.titleEquipement}>{equipementTitre}</Text>}
          </View>
        )}

        <View style={styles.tableHeaderRow}>
          <Text style={[styles.tdInd, styles.thText]}>Ind.</Text>
          <Text style={[styles.tdDesignation, styles.thText, styles.thDesignation]}>Désignation</Text>
          <Text style={[styles.tdUnite, styles.thText]}>Unité</Text>
          <Text style={[styles.tdQte, styles.thText]}>Qté</Text>
          <Text style={[styles.tdPu, styles.thText]}>Prix U. H.T</Text>
          <Text style={[styles.tdMontant, styles.thText]}>Prix Total H.T</Text>
        </View>
        <View style={avecRemise ? { minHeight: HAUTEUR_MIN_CORPS - 2 * HAUTEUR_LIGNE_TOTAL } : styles.corps}>
          {paves.map((pave, p) => (
            <View key={p}>
              {titreChapitre(pave) ? (
                <LigneTexte texte={`${p + 1} – ${titreChapitre(pave).toUpperCase()}`} gras chapitre />
              ) : (
                plusieursPaves && <LigneTexte texte={[equipementClient(pave), pave.libelle].filter(Boolean).join(" — ")} gras />
              )}
              {pave.lignes.map((l, i) => {
                const estTitre = !l.quantite.trim();
                const pu = prixUniteLigne(l, prixRevient.coefficientVente, prixRevient.tauxHoraire);
                const montant = montantDe(l);
                return (
                  <View key={i} style={styles.tableRow} wrap={false}>
                    <Text style={styles.tdInd}>{estTitre ? "" : rangDesLignes.get(l)}</Text>
                    <Text style={estTitre ? [styles.tdDesignation, styles.titreSection] : styles.tdDesignation}>
                      {designationLigneClient(l)}
                      {avecRenvoi && l.noteRef && !estTitre && !l.designation.trim().endsWith("*") ? <Text style={styles.renvoiNote}> *</Text> : null}
                    </Text>
                    <Text style={styles.tdUnite}>{estTitre ? "" : l.unite === "U" ? "u" : l.unite}</Text>
                    <Text style={styles.tdQte}>{l.quantite}</Text>
                    <Text style={styles.tdPu}>{pu !== null ? eur(pu) : ""}</Text>
                    <Text style={styles.tdMontant}>{montant !== null ? eur(montant) : ""}</Text>
                  </View>
                );
              })}
              {plusieursPaves && (
                <LigneTexte
                  texte="Sous-total H.T."
                  montant={eur(pave.lignes.reduce((s, l) => s + (montantDe(l) ?? 0), 0))}
                  droite
                  gras
                />
              )}
            </View>
          ))}
          {note && (
            <View style={styles.tableRow} wrap={false}>
              <View style={styles.tdInd} />
              <Text style={[styles.tdDesignation, styles.note]}>{avecRenvoi && !note.startsWith("*") ? `* ${note}` : note}</Text>
              <View style={styles.tdUnite} />
              <View style={styles.tdQte} />
              <View style={styles.tdPu} />
              <View style={styles.tdMontant} />
            </View>
          )}
          <View style={[styles.tableRow, styles.lignesVides]}>
            <View style={styles.tdInd} />
            <View style={styles.tdDesignation} />
            <View style={styles.tdUnite} />
            <View style={styles.tdQte} />
            <View style={styles.tdPu} />
            <View style={styles.tdMontant} />
          </View>
          <View style={styles.finTableau} />
        </View>

        <View wrap={false}>
          <View style={styles.piedRow}>
            <View style={styles.piedCol}>
              <View style={styles.piedLigne}>
                <Text style={styles.piedLabel}>Délai d&apos;approvisionnement :</Text>
                <Text style={styles.piedDisponible}>{delaiAppro(devis.delai_approvisionnement)}</Text>
              </View>
              <View style={styles.piedLigne}>
                <Text style={styles.piedLabel}>Validité de l&apos;offre :</Text>
                <Text style={styles.piedValidite}>{libelleValidite(devis.validite_mois)}</Text>
              </View>
              <View style={styles.piedLigne}>
                <Text style={styles.piedLabel}>Travaux non compris :</Text>
              </View>
            </View>
            <View style={styles.totauxBox}>
              <View style={styles.totalRow}>
                <Text style={styles.totalLabel}>Travaux Total H.T.</Text>
                <Text style={styles.totalValeur}>{eur(totalHT)}</Text>
              </View>
              {avecRemise && (
                <>
                  <View style={styles.totalRow}>
                    <Text style={[styles.totalLabel, { fontSize: 9 }]}>{libelleRemise(remise)}</Text>
                    <Text style={styles.totalValeur}>-{eur(remiseEuros)}</Text>
                  </View>
                  <View style={styles.totalRow}>
                    <Text style={styles.totalLabel}>Total H.T. net</Text>
                    <Text style={styles.totalValeur}>{eur(totalNet)}</Text>
                  </View>
                </>
              )}
              <View style={styles.totalRow}>
                <Text style={styles.totalLabel}>Tva 8,5%</Text>
                <Text style={styles.totalValeur}>{eur(tva)}</Text>
              </View>
              <View style={styles.totalRow}>
                <Text style={styles.totalLabel}>Travaux Total T.T.C.</Text>
                <Text style={styles.totalValeur}>{eur(ttc)}</Text>
              </View>
            </View>
          </View>
          <Text style={styles.mentionLegale}>{MENTION_LEGALE}</Text>
        </View>

        <Text style={styles.footerSociete} fixed>
          Omnium Genie Climatique Services  SIRET : {OGEC.siret.replace(/\s/g, "")}
        </Text>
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

let cgvCache: Buffer | null | undefined;
async function chargerCgv(): Promise<Buffer | null> {
  if (cgvCache !== undefined) return cgvCache;
  try {
    cgvCache = await readFile(path.join(process.cwd(), "public", "cgv-devis.pdf"));
  } catch {
    cgvCache = null;
  }
  return cgvCache;
}

/// Devis généré par @react-pdf/renderer, puis les pages des CGV (PDF
/// à part, voir public/cgv-devis.pdf) ajoutées à la suite via pdf-lib
/// — @react-pdf ne sait pas inclure un PDF existant tel quel.
/// Devis facturable : ses BI réalisés s'insèrent entre le devis et les CGV,
/// et toutes leurs photos vont à la toute fin du document.
export type AnnexeBi = { bi: Buffer; avecPhotos: Buffer | null };

async function ajouterPages(document: PDFDocument, source: Buffer, aPartirDe = 0) {
  const pdf = await PDFDocument.load(source);
  const indices = pdf.getPageIndices().slice(aPartirDe);
  for (const page of await document.copyPages(pdf, indices)) document.addPage(page);
}

/// Commande du client jointe au devis : un PDF garde ses pages, une photo
/// ou un scan occupe une page A4 à lui seul.
export type AnnexeCommande = { type: string; bytes: Buffer };

async function ajouterCommande(document: PDFDocument, annexe: AnnexeCommande) {
  if (annexe.type === "application/pdf") {
    await ajouterPages(document, annexe.bytes);
    return;
  }
  // Copie indispensable : pdf-lib lit l'image depuis le début de son bloc
  // mémoire, faux pour un Buffer Node qui n'en occupe qu'une partie.
  const octets = Uint8Array.from(annexe.bytes);
  const image = annexe.type === "image/png" ? await document.embedPng(octets) : await document.embedJpg(octets);
  const page = document.addPage([595.28, 841.89]);
  const marge = 28;
  const echelle = Math.min((page.getWidth() - 2 * marge) / image.width, (page.getHeight() - 2 * marge) / image.height, 1);
  const largeur = image.width * echelle;
  const hauteur = image.height * echelle;
  page.drawImage(image, {
    x: (page.getWidth() - largeur) / 2,
    y: (page.getHeight() - hauteur) / 2,
    width: largeur,
    height: hauteur,
  });
}

export async function genererPdfDevis(params: {
  devis: Devis;
  site: { nom: string; site: string } | null;
  commandeClient?: AnnexeCommande[];
  bonsIntervention?: AnnexeBi[];
  biPapier?: AnnexeCommande[];
}): Promise<Buffer> {
  const logo = await chargerLogo();
  const devisBytes = await renderToBuffer(<DevisDocument devis={params.devis} site={params.site} logo={logo} />);
  const bons = params.bonsIntervention ?? [];
  const commande = params.commandeClient ?? [];

  const cgvBytes = await chargerCgv();

  const document = await PDFDocument.load(devisBytes);
  for (const c of commande) await ajouterCommande(document, c);
  for (const b of bons) await ajouterPages(document, b.bi);
  for (const p of params.biPapier ?? []) await ajouterCommande(document, p);
  if (cgvBytes) await ajouterPages(document, cgvBytes);
  for (const b of bons) {
    if (!b.avecPhotos) continue;
    const pagesBi = (await PDFDocument.load(b.bi)).getPageCount();
    await ajouterPages(document, b.avecPhotos, pagesBi);
  }

  const police = await document.embedFont(StandardFonts.Helvetica);
  const pages = document.getPages();
  pages.forEach((page, i) => {
    const texte = `Page ${i + 1} / ${pages.length}`;
    const largeur = police.widthOfTextAtSize(texte, 8);
    page.drawText(texte, { x: page.getWidth() - 14 - largeur, y: 16, size: 8, font: police });
  });

  return Buffer.from(await document.save());
}
