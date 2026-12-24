import { readFile } from "fs/promises";
import path from "path";
import { Document, Image, Page, StyleSheet, Text, View, renderToBuffer } from "@react-pdf/renderer";
import type { SupabaseClient } from "@supabase/supabase-js";
import { OGEC } from "@/lib/commandes-fournisseur/constants";
import { adresseFacturation } from "@/lib/facturation/facture-preparee";
import { chargerFacturesSites } from "@/lib/facturation/factures-sites";
import { aujourdhuiReunion } from "@/lib/devis/suivi-commercial";

const BLEU = "#002060";
const VERT = "#008000";

const styles = StyleSheet.create({
  page: { paddingTop: 30, paddingBottom: 50, paddingHorizontal: 45, fontSize: 10, fontFamily: "Helvetica", color: "#111111", lineHeight: 1.35 },
  entete: { flexDirection: "row", alignItems: "flex-start", marginBottom: 18 },
  logo: { width: 105, height: 65, marginRight: 14 },
  ogec: { fontSize: 9, color: BLEU, lineHeight: 1.3 },
  ogecNom: { fontSize: 11, fontFamily: "Helvetica-Bold", color: BLEU },
  destinataire: { marginLeft: 260, marginBottom: 20 },
  destinataireNom: { fontFamily: "Helvetica-Bold" },
  lieuDate: { textAlign: "right", marginBottom: 14 },
  reference: { fontSize: 9, marginBottom: 10 },
  mention: { fontSize: 8.5, color: "#555555", marginBottom: 12 },
  recommande: { fontFamily: "Helvetica-Bold", fontSize: 10, marginBottom: 4 },
  objet: { fontFamily: "Helvetica-Bold", marginBottom: 14 },
  paragraphe: { marginBottom: 9, textAlign: "justify" },
  signature: { marginLeft: 300, marginTop: 14 },
  table: { marginBottom: 10, borderWidth: 0.8, borderColor: "#999999" },
  ligneTable: { flexDirection: "row", borderBottomWidth: 0.5, borderColor: "#BBBBBB" },
  enteteTable: { backgroundColor: "#E8EEF7", fontFamily: "Helvetica-Bold" },
  cellule: { paddingVertical: 3, paddingHorizontal: 5, fontSize: 9 },
  pied: { position: "absolute", bottom: 22, left: 45, right: 45, fontSize: 7.5, color: "#666666", textAlign: "center", borderTopWidth: 0.5, borderColor: VERT, paddingTop: 4 },
});

const COLS = [
  { titre: "Facture", largeur: "34%", droite: false },
  { titre: "Date", largeur: "16%", droite: false },
  { titre: "Échéance", largeur: "16%", droite: false },
  { titre: "Reste dû", largeur: "34%", droite: true },
];

const eur = (v: number) => `${v.toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).replace(/\u202f|\u00a0/g, " ")} €`;
const fr = (iso: string) => iso.split("-").reverse().join("/");

type LigneLettre = { numero: string; date_facture: string; echeance: string; reste: number };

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

function estListeFactures(p: string): boolean {
  const lignes = p.split("\n").map((l) => l.trim()).filter(Boolean);
  return lignes.length > 0 && lignes.some((l) => l.startsWith("- Facture")) && lignes.every((l) => l.startsWith("- ") || l.startsWith("Total"));
}

export const OBJETS_LETTRE: Record<number, string> = {
  1: "Relance – factures en attente de règlement",
  2: "2e relance – factures impayées",
  3: "Mise en demeure de payer",
};

const estSignature = (p: string) => /^cordialement/i.test(p);
const lignesSignature = (p: string) =>
  p
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l && !l.includes("@") && !/\d{2} \d{2} \d{2} \d{2} \d{2}/.test(l))
    .join("\n");

function LettreRelance({
  logo,
  destinataire,
  date,
  lignes,
  corps,
  objet,
  recommande,
  numero,
  mention,
}: {
  logo: Buffer | null;
  destinataire: string[];
  date: string;
  lignes: LigneLettre[];
  corps: string;
  objet: string;
  recommande: boolean;
  numero: string;
  mention: string;
}) {
  const total = lignes.reduce((t, l) => t + l.reste, 0);
  const paragraphes = corps.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean);
  const indexListe = lignes.length > 0 ? paragraphes.findIndex(estListeFactures) : -1;
  const tableau = (
    <View style={styles.table} wrap={false}>
      <View style={[styles.ligneTable, styles.enteteTable]}>
        {COLS.map((c) => (
          <Text key={c.titre} style={[styles.cellule, { width: c.largeur, textAlign: c.droite ? "right" : "left" }]}>
            {c.titre}
          </Text>
        ))}
      </View>
      {lignes.map((l) => (
        <View key={l.numero} style={styles.ligneTable}>
          <Text style={[styles.cellule, { width: COLS[0].largeur }]}>{l.numero}</Text>
          <Text style={[styles.cellule, { width: COLS[1].largeur }]}>{fr(l.date_facture)}</Text>
          <Text style={[styles.cellule, { width: COLS[2].largeur }]}>{fr(l.echeance)}</Text>
          <Text style={[styles.cellule, { width: COLS[3].largeur, textAlign: "right" }]}>{eur(l.reste)}</Text>
        </View>
      ))}
      <View style={[styles.ligneTable, { borderBottomWidth: 0 }]}>
        <Text style={[styles.cellule, { width: "66%", fontFamily: "Helvetica-Bold" }]}>Total dû</Text>
        <Text style={[styles.cellule, { width: "34%", textAlign: "right", fontFamily: "Helvetica-Bold" }]}>{eur(total)}</Text>
      </View>
    </View>
  );

  return (
    <Document title={objet} author="OGEC Services">
      <Page size="A4" style={styles.page}>
        <View style={styles.entete}>
          {logo && <Image src={logo} style={styles.logo} />}
          <View>
            <Text style={styles.ogecNom}>Sarl OGEC SERVICES</Text>
            <Text style={styles.ogec}>918 Chemin Tour des Roches</Text>
            <Text style={styles.ogec}>97460 SAINT-PAUL</Text>
            <Text style={styles.ogec}>Tél : 02 62 59 27 39</Text>
            <Text style={styles.ogec}>Email : ogec.services@orange.fr</Text>
            <Text style={styles.ogec}>SIRET : {OGEC.siret}</Text>
          </View>
        </View>

        <View style={styles.destinataire}>
          {destinataire.map((l, i) => (
            <Text key={i} style={i === 0 ? styles.destinataireNom : undefined}>
              {l}
            </Text>
          ))}
        </View>

        <Text style={styles.lieuDate}>Saint-Paul, le {fr(date)}</Text>
        {numero && <Text style={styles.reference}>N/Réf : {numero}</Text>}
        {mention && <Text style={styles.mention}>{mention}</Text>}
        {recommande && <Text style={styles.recommande}>LETTRE RECOMMANDÉE AVEC ACCUSÉ DE RÉCEPTION</Text>}
        <Text style={styles.objet}>Objet : {objet}</Text>

        {paragraphes.map((p, i) => {
          if (i === indexListe) return <View key={i}>{tableau}</View>;
          if (indexListe >= 0 && estListeFactures(p)) return null;
          if (estSignature(p))
            return (
              <Text key={i} style={styles.signature}>
                {lignesSignature(p)}
              </Text>
            );
          return (
            <Text key={i} style={styles.paragraphe}>
              {p}
            </Text>
          );
        })}
        {indexListe === -1 && lignes.length > 0 && tableau}

        <Text style={styles.pied} fixed>
          {OGEC.raisonSociale} · {OGEC.formeJuridique} · SIRET {OGEC.siret} · TVA {OGEC.tvaIntracom} · {OGEC.adresse}, {OGEC.codePostalCommune}
        </Text>
      </Page>
    </Document>
  );
}

export type LettreGeneree = { pdf: Buffer; nomFichier: string; total: number; client: string; siteId: string | null; objet: string };

export async function genererLettreRelance(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  supabase: SupabaseClient<any>,
  factureIds: string[],
  options: { niveau: number; corps: string; numero?: string; mention?: string },
): Promise<LettreGeneree | { erreur: string }> {
  if (factureIds.length === 0) return { erreur: "Coche au moins une facture." };
  const { data: factures } = await supabase.from("factures").select("id, site_id, client_nom, site_nom").in("id", factureIds);
  if (!factures || factures.length !== factureIds.length) return { erreur: "Une des factures est introuvable : actualise la page." };
  const siteId = factures[0].site_id as string | null;
  const jour = aujourdhuiReunion();
  const toutes = siteId ? await chargerFacturesSites(supabase, [siteId], jour) : [];
  const lignes = toutes
    .filter((l) => factureIds.includes(l.id))
    .sort((a, b) => a.date_facture.localeCompare(b.date_facture))
    .map((l) => ({ numero: l.numero, date_facture: l.date_facture, echeance: l.echeance, reste: l.reste }));

  let destinataire = [String(factures[0].client_nom ?? "")];
  if (siteId) {
    const { data: s } = await supabase
      .from("sites")
      .select("id, nom, site, adresse, complement_adresse, code_postal, commune, adresse_facturation, complement_adresse_facturation, code_postal_facturation, commune_facturation")
      .eq("id", siteId)
      .maybeSingle();
    if (s) destinataire = adresseFacturation(s as unknown as Parameters<typeof adresseFacturation>[0]).filter(Boolean);
  }

  const niveau = Math.min(3, Math.max(1, options.niveau));
  const objet = OBJETS_LETTRE[niveau];
  const numero = options.numero ?? "";
  const pdf = await renderToBuffer(
    <LettreRelance
      logo={await chargerLogo()}
      destinataire={destinataire}
      date={jour}
      lignes={lignes}
      corps={options.corps}
      objet={objet}
      recommande={niveau === 3}
      numero={numero}
      mention={options.mention ?? ""}
    />,
  );
  const client = String(factures[0].client_nom ?? "");
  const libelle = niveau === 3 ? "Mise en demeure" : niveau === 2 ? "2e relance" : "Relance";
  const nomFichier = `${numero ? `${numero} ` : ""}${libelle} ${client} ${fr(jour).replace(/\//g, "-")}.pdf`.replace(/[\\/:*?"<>|]/g, "");
  return { pdf: Buffer.from(pdf), nomFichier, total: lignes.reduce((t, l) => t + l.reste, 0), client, siteId, objet };
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function genererMiseEnDemeure(supabase: SupabaseClient<any>, factureIds: string[], corps: string) {
  return genererLettreRelance(supabase, factureIds, { niveau: 3, corps });
}
