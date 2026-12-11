import {
  ALIGN_LEFT_WRAP,
  capitalize,
  formatHeaderRow,
  toBuffer,
} from '@tet/backend/utils/excel/export-excel.utils';
import {
  DEMARCHE_PCAET_VULNERABILITE_NIVEAU_LABELS,
  type DemarchePcaetVulnerabiliteNiveau,
  type PcaetDiagnosticExport,
  type PcaetDiagnosticExportIndicateur,
} from '@tet/domain/demarches';
import { Workbook } from 'exceljs';

export const INDICATEURS_HEADERS = [
  'Identifiant',
  "Nom de l'indicateur",
  'Catégorie',
  'Unité',
];

export const VULNERABILITE_HEADERS = [
  'Thématique',
  'Sous-thématique',
  'Vulnérabilité actuelle',
  'Vulnérabilité 2050',
  'Vulnérabilité 2100',
  'Objectifs 2050',
  'Objectifs 2100',
];

const CATEGORIE_SEPARATOR = ' – ';

/** Marque, dans son libellé, un indicateur déclaré non applicable. */
export const NON_APPLICABLE_SUFFIX = ' (non applicable)';

/** Largeur des colonnes d'objectifs : du texte libre, renvoyé à la ligne. */
const OBJECTIFS_COLUMN_WIDTH = 60;

/**
 * Classeur des données de l'étape Diagnostic & Objectifs d'un dépôt, rendu
 * depuis ses données (figées ou du jour) : onglet « Indicateurs », une ligne
 * par ligne saisissable de l'écran (la colonne « Catégorie » reprend ses
 * titres), et onglet « Vulnérabilité ».
 */
export const exportDiagnosticXLSX = async (
  data: PcaetDiagnosticExport
): Promise<Buffer> => {
  const workbook = new Workbook();
  addIndicateursWorksheet(workbook, data.indicateurs);
  addVulnerabiliteWorksheet(workbook, data.vulnerabilite);
  return toBuffer(await workbook.xlsx.writeBuffer());
};

/**
 * Une colonne `<année> Résultat` par année où au moins un résultat est
 * renseigné, puis une colonne `<année> Objectif` de même : pas de colonne vide.
 */
const addIndicateursWorksheet = (
  workbook: Workbook,
  indicateurs: PcaetDiagnosticExportIndicateur[]
) => {
  const worksheet = workbook.addWorksheet('Indicateurs');
  const valeurs = indicateurs.flatMap((indicateur) => indicateur.valeurs);
  const anneesResultat = listAnnees(valeurs, 'resultat');
  const anneesObjectif = listAnnees(valeurs, 'objectif');

  worksheet.addRow([
    ...INDICATEURS_HEADERS,
    ...anneesResultat.map((annee) => `${annee} Résultat`),
    ...anneesObjectif.map((annee) => `${annee} Objectif`),
  ]);

  for (const indicateur of indicateurs) {
    const byAnnee = new Map(
      indicateur.valeurs.map((valeur) => [valeur.annee, valeur])
    );
    worksheet.addRow([
      indicateur.identifiant,
      // Sa ligne vide ne se confond pas avec une saisie manquante.
      indicateur.applicable
        ? indicateur.label
        : `${indicateur.label}${NON_APPLICABLE_SUFFIX}`,
      toCategorie(indicateur),
      indicateur.unite,
      ...anneesResultat.map((annee) => byAnnee.get(annee)?.resultat ?? null),
      ...anneesObjectif.map((annee) => byAnnee.get(annee)?.objectif ?? null),
    ]);
  }

  formatHeaderRow(worksheet);
};

const listAnnees = (
  valeurs: PcaetDiagnosticExportIndicateur['valeurs'],
  type: 'resultat' | 'objectif'
): number[] =>
  [
    ...new Set(
      valeurs
        .filter((valeur) => valeur[type] !== null)
        .map((valeur) => valeur.annee)
    ),
  ].sort((a, b) => a - b);

/** Titres de l'écran au-dessus d'une table : volet, section, table. */
export const toCategorie = ({
  volet,
  section,
  table,
}: Pick<
  PcaetDiagnosticExportIndicateur,
  'volet' | 'section' | 'table'
>): string =>
  [volet, section, table]
    .filter((titre) => titre !== null)
    // Un volet à table unique donne son nom à sa table : pas de doublon.
    .filter((titre, index, titres) => titre !== titres[index - 1])
    .join(CATEGORIE_SEPARATOR);

const addVulnerabiliteWorksheet = (
  workbook: Workbook,
  vulnerabilite: PcaetDiagnosticExport['vulnerabilite']
) => {
  const worksheet = workbook.addWorksheet('Vulnérabilité');
  worksheet.addRow(VULNERABILITE_HEADERS);

  for (const ligne of vulnerabilite) {
    worksheet.addRow([
      ligne.thematique,
      ligne.sousThematique ?? '',
      formatNiveau(ligne.niveauActuel),
      formatNiveau(ligne.niveau2050),
      formatNiveau(ligne.niveau2100),
      ligne.objectifs2050 ?? '',
      ligne.objectifs2100 ?? '',
    ]);
  }

  formatHeaderRow(worksheet);
  for (const colNumber of [6, 7]) {
    const column = worksheet.getColumn(colNumber);
    column.width = OBJECTIFS_COLUMN_WIDTH;
    column.alignment = ALIGN_LEFT_WRAP;
  }
};

export const formatNiveau = (niveau: DemarchePcaetVulnerabiliteNiveau | null) =>
  niveau ? capitalize(DEMARCHE_PCAET_VULNERABILITE_NIVEAU_LABELS[niveau]) : '';
