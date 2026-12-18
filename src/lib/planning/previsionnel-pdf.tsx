import { readFile } from "fs/promises";
import path from "path";
import { Document, Page, View, Text, Image, StyleSheet, renderToBuffer } from "@react-pdf/renderer";
import { OGEC } from "@/lib/commandes-fournisseur/constants";
import { formaterDate } from "@/lib/format";
import type { Previsionnel } from "./previsionnel";

const VERT = "#3f6212";
const GRIS = "#94a3b8";

const styles = StyleSheet.create({
  page: { paddingTop: 28, paddingBottom: 46, paddingHorizontal: 30, fontSize: 9, fontFamily: "Helvetica", color: "#0f172a" },
  entete: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 14 },
  logo: { width: 96, height: 44 },
  blocTitre: { alignItems: "flex-end" },
  titre: { fontSize: 15, fontFamily: "Helvetica-Bold", color: VERT },
  sousTitre: { fontSize: 10, marginTop: 3 },
  date: { fontSize: 8, color: "#475569", marginTop: 3 },
  client: { fontSize: 11, fontFamily: "Helvetica-Bold", marginBottom: 2 },
  intro: { fontSize: 9, color: "#334155", marginBottom: 10 },
  enteteTable: { flexDirection: "row", backgroundColor: "#ecfccb", borderTopWidth: 0.8, borderBottomWidth: 0.8, borderColor: GRIS, fontFamily: "Helvetica-Bold" },
  ligne: { flexDirection: "row", borderBottomWidth: 0.5, borderColor: GRIS },
  cellule: { paddingVertical: 4, paddingHorizontal: 4 },
  aConfirmer: { color: "#b45309" },
  legende: { fontSize: 8, color: "#475569", marginTop: 10 },
  pied: { position: "absolute", bottom: 18, left: 30, right: 30, fontSize: 7, color: "#64748b", textAlign: "center" },
});

let logoCache: Buffer | null | undefined;
async function chargerLogo(): Promise<Buffer | null> {
  if (logoCache !== undefined) return logoCache;
  logoCache = await readFile(path.join(process.cwd(), "public", "logo-devis.jpg")).catch(() => null);
  return logoCache;
}

function PrevisionnelDocument({ p, client, sousTitre, avecSite, logo, edite }: { p: Previsionnel; client: string; sousTitre: string; avecSite: boolean; logo: Buffer | null; edite: string }) {
  const colonnes = [
    ...(avecSite ? [{ titre: "Site", largeur: 150 }] : []),
    { titre: "Visite", largeur: 120 },
    { titre: "Semaine", largeur: 62 },
    { titre: "Dates", largeur: 190 },
    { titre: "Équipements concernés", largeur: avecSite ? 260 : 410 },
  ];
  return (
    <Document title={`Planning prévisionnel ${p.annee} — ${client}`}>
      <Page size="A4" orientation="landscape" style={styles.page}>
        <View style={styles.entete}>
          {logo ? <Image src={logo} style={styles.logo} /> : <Text style={styles.titre}>OGEC Services</Text>}
          <View style={styles.blocTitre}>
            <Text style={styles.titre}>Planning prévisionnel {p.annee}</Text>
            <Text style={styles.sousTitre}>Visites d&apos;entretien de votre contrat de maintenance</Text>
            <Text style={styles.date}>Édité le {edite}</Text>
          </View>
        </View>
        <Text style={styles.client}>{client}</Text>
        <Text style={styles.intro}>{sousTitre}</Text>
        <View style={styles.enteteTable} fixed>
          {colonnes.map((c) => (
            <Text key={c.titre} style={[styles.cellule, { width: c.largeur }]}>
              {c.titre}
            </Text>
          ))}
        </View>
        {p.lignes.length === 0 && <Text style={[styles.cellule, { marginTop: 6 }]}>Aucune visite d&apos;entretien prévue pour {p.annee}.</Text>}
        {p.lignes.map((l, i) => {
          const valeurs = [...(avecSite ? [l.site] : []), l.visites, l.semaines || "—", l.dates, l.equipements || "—"];
          return (
            <View key={i} style={styles.ligne} wrap={false}>
              {valeurs.map((v, j) => (
                <Text key={j} style={[styles.cellule, { width: colonnes[j].largeur }, colonnes[j].titre === "Dates" && !l.confirme ? styles.aConfirmer : {}]}>
                  {v}
                </Text>
              ))}
            </View>
          );
        })}
        <Text style={styles.legende}>
          Les dates indiquées « à confirmer » vous seront proposées pour validation quelques semaines avant chaque passage. Les dates confirmées peuvent
          être ajustées d&apos;un commun accord.
        </Text>
        <Text style={styles.pied} fixed>
          {OGEC.raisonSociale} — {OGEC.adresse}, {OGEC.codePostalCommune} — SIRET {OGEC.siret}
        </Text>
      </Page>
    </Document>
  );
}

export async function genererPdfPrevisionnel(p: Previsionnel, client: string, sites: string[], filtre = ""): Promise<Buffer> {
  const logo = await chargerLogo();
  const sousTitre = (filtre ? `${filtre} — ` : "") + (sites.length > 1 ? `Sites : ${sites.join(" · ")}` : `Site : ${sites[0] ?? ""}`);
  const edite = formaterDate(new Date().toLocaleDateString("sv-SE", { timeZone: "Indian/Reunion" }));
  return renderToBuffer(<PrevisionnelDocument p={p} client={client} sousTitre={sousTitre} avecSite={sites.length > 1} logo={logo} edite={edite} />);
}
