import {
  BOLD,
  buildUniqueWorksheetNames,
  formatDate,
  formatHeaderRow,
  toBuffer,
} from '@tet/backend/utils/excel/export-excel.utils';
import { statutInstructionLabel } from '@tet/domain/demarches';
import { Workbook, type Worksheet } from 'exceljs';
import { formatNiveau } from '../build-workbooks/export-diagnostic.xlsx';
import {
  formatOrigin,
  groupIndicateursByVolet,
  listVulnerabilite,
  EXCLUSION_REASON_LABELS,
  OBJECTIF_YEARS,
  type ExcludedDepot,
  type IncludedDepot,
  type IndicateurLigne,
} from './export-dossiers.rules';

export type ExportDossiersContent = {
  date: Date;
  /** Les filtres posés sur la liste, une ligne chacun, déjà rédigés. */
  filters: string[];
  included: IncludedDepot[];
  excluded: ExcludedDepot[];
  warnings: string[];
};

export const PERIMETRE_SHEET = 'Périmètre';
export const DONNEES_SHEET = 'Données';
export const VULNERABILITE_SHEET = 'Vulnérabilité';

const NON_APPLICABLE = 'Non applicable';

/** Les colonnes qui situent un dépôt, en tête de chaque onglet de données. */
const DEPOT_HEADERS = [
  'Collectivité',
  'SIREN',
  'Département',
  'Dépôt',
  'Statut',
  'Données',
];

const depotCells = ({ ligne, siren, origin }: IncludedDepot) => [
  ligne.collectivite.nom,
  siren ?? '',
  ligne.collectivite.departementCode ?? '',
  ligne.demarcheTitre ?? '',
  statutInstructionLabel(ligne.statut, ligne),
  formatOrigin(origin),
];

/**
 * Le classeur des indicateurs de plusieurs dépôts, fait pour sommer : un onglet
 * par onglet de l'écran, une ligne par indicateur et par collectivité. Une
 * valeur absente reste vide, jamais 0 ; aucune ligne de total, les années de
 * référence pouvant différer d'une collectivité à l'autre.
 */
export const exportDossiersXLSX = async (
  content: ExportDossiersContent
): Promise<Buffer> => {
  const workbook = new Workbook();
  const volets = groupIndicateursByVolet(content.included);
  const [perimetreName, ...names] = buildUniqueWorksheetNames([
    PERIMETRE_SHEET,
    ...volets.map(({ volet }) => volet),
    DONNEES_SHEET,
    VULNERABILITE_SHEET,
  ]);

  addPerimetreWorksheet(workbook.addWorksheet(perimetreName), content);
  volets.forEach(({ lignes }, index) =>
    addVoletWorksheet(workbook.addWorksheet(names[index]), lignes)
  );
  addDonneesWorksheet(
    workbook.addWorksheet(names[volets.length]),
    volets.flatMap(({ lignes }) => lignes)
  );
  addVulnerabiliteWorksheet(
    workbook.addWorksheet(names[volets.length + 1]),
    content.included
  );

  return toBuffer(await workbook.xlsx.writeBuffer());
};

const addPerimetreWorksheet = (
  worksheet: Worksheet,
  { date, filters, included, excluded, warnings }: ExportDossiersContent
) => {
  const titre = (texte: string) => {
    worksheet.addRow([]);
    worksheet.addRow([texte]).font = BOLD;
  };
  const enTete = (cells: string[]) => {
    worksheet.addRow(cells).font = BOLD;
  };

  worksheet.addRow(['Export des indicateurs PCAET']).font = BOLD;
  worksheet.addRow([
    'Date de l’export',
    `${formatDate(date)} ${date.toLocaleTimeString('fr-FR', {
      timeZone: 'Europe/Paris',
      hour: '2-digit',
      minute: '2-digit',
    })}`,
  ]);
  worksheet.addRow([
    'Les valeurs ne sont pas sommées : les années de référence peuvent différer d’une collectivité à l’autre.',
  ]);

  titre('Filtres de la liste');
  for (const filtre of filters.length > 0 ? filters : ['Aucun filtre']) {
    worksheet.addRow([filtre]);
  }

  titre(`Dépôts exportés (${included.length})`);
  enTete([...DEPOT_HEADERS, 'Date des données', 'EPCI couverts']);
  for (const depot of included) {
    worksheet.addRow([
      ...depotCells(depot),
      formatDate(depot.origin.date),
      depot.collectivitesCouvertes.map(({ nom }) => nom).join(', '),
    ]);
  }

  titre(`Dossiers non exportés (${excluded.length})`);
  enTete(['Collectivité', 'Département', 'Dépôt', 'Statut', 'Motif']);
  for (const { ligne, reason } of excluded) {
    worksheet.addRow([
      ligne.collectivite.nom,
      ligne.collectivite.departementCode ?? '',
      ligne.demarcheTitre ?? '',
      statutInstructionLabel(ligne.statut, ligne),
      EXCLUSION_REASON_LABELS[reason],
    ]);
  }

  titre(`Alertes (${warnings.length})`);
  for (const alerte of warnings.length > 0 ? warnings : ['Aucune alerte']) {
    worksheet.addRow([alerte]);
  }

  worksheet.getColumn(1).width = 40;
  for (let col = 2; col <= DEPOT_HEADERS.length + 2; col++) {
    worksheet.getColumn(col).width = 24;
  }
};

/** Section et groupe ne prennent une colonne que si l'onglet en a. */
const addVoletWorksheet = (worksheet: Worksheet, lignes: IndicateurLigne[]) => {
  const avecSection = lignes.some(({ section }) => section !== null);
  const avecGroupe = lignes.some(({ groupe }) => groupe !== null);

  worksheet.addRow([
    ...DEPOT_HEADERS,
    ...(avecSection ? ['Section'] : []),
    ...(avecGroupe ? ['Groupe'] : []),
    'Ligne',
    'ID indicateur',
    'Unité',
    'Année de référence',
    'Valeur de référence',
    ...OBJECTIF_YEARS.map((annee) => `Objectif ${annee}`),
    NON_APPLICABLE,
  ]);

  for (const ligne of lignes) {
    worksheet.addRow([
      ...depotCells(ligne.depot),
      ...(avecSection ? [ligne.section ?? ''] : []),
      ...(avecGroupe ? [ligne.groupe ?? ''] : []),
      ligne.indicateur.label,
      ligne.indicateur.identifiant,
      ligne.indicateur.unite,
      ligne.anneeReference,
      ligne.valeurReference,
      ...ligne.objectifs,
      ligne.indicateur.applicable ? null : 'Oui',
    ]);
  }
  formatDataSheet(worksheet);
};

/**
 * Tout à plat : une ligne par valeur renseignée (collectivité × indicateur ×
 * année × résultat ou objectif), années hors colonnes des onglets comprises.
 * Un indicateur non applicable garde une ligne, sans valeur.
 */
const addDonneesWorksheet = (
  worksheet: Worksheet,
  lignes: IndicateurLigne[]
) => {
  worksheet.addRow([
    ...DEPOT_HEADERS,
    'Onglet',
    'Section',
    'Groupe',
    'Ligne',
    'ID indicateur',
    'Unité',
    NON_APPLICABLE,
    'Année',
    'Type',
    'Valeur',
  ]);
  for (const ligne of lignes) {
    const { indicateur } = ligne;
    const prefix = [
      ...depotCells(ligne.depot),
      ligne.volet,
      ligne.section ?? '',
      ligne.groupe ?? '',
      indicateur.label,
      indicateur.identifiant,
      indicateur.unite,
      indicateur.applicable ? null : 'Oui',
    ];
    if (!indicateur.applicable) {
      worksheet.addRow(prefix);
      continue;
    }
    for (const valeur of indicateur.valeurs) {
      if (valeur.resultat !== null) {
        worksheet.addRow([
          ...prefix,
          valeur.annee,
          'Résultat',
          valeur.resultat,
        ]);
      }
      if (valeur.objectif !== null) {
        worksheet.addRow([
          ...prefix,
          valeur.annee,
          'Objectif',
          valeur.objectif,
        ]);
      }
    }
  }
  formatDataSheet(worksheet);
};

const addVulnerabiliteWorksheet = (
  worksheet: Worksheet,
  depots: IncludedDepot[]
) => {
  worksheet.addRow([
    ...DEPOT_HEADERS,
    'Code',
    'Thématique',
    'Sous-thématique',
    'Vulnérabilité actuelle',
    'Vulnérabilité 2050',
    'Vulnérabilité 2100',
    'Objectifs 2050',
    'Objectifs 2100',
  ]);
  for (const { depot, ligne } of listVulnerabilite(depots)) {
    worksheet.addRow([
      ...depotCells(depot),
      ligne.code ?? '',
      ligne.thematique,
      ligne.sousThematique ?? '',
      formatNiveau(ligne.niveauActuel),
      formatNiveau(ligne.niveau2050),
      formatNiveau(ligne.niveau2100),
      ligne.objectifs2050 ?? '',
      ligne.objectifs2100 ?? '',
    ]);
  }
  formatDataSheet(worksheet);
};

/** Max de largeur : un objectif en texte libre ne doit pas étirer sa colonne. */
const MAX_COLUMN_WIDTH = 60;

/** En-tête figé, filtre automatique, colonnes à leur contenu (bornées). */
const formatDataSheet = (worksheet: Worksheet) => {
  formatHeaderRow(worksheet);
  worksheet.autoFilter = {
    from: { row: 1, column: 1 },
    to: { row: 1, column: worksheet.columnCount },
  };
  worksheet.columns.forEach((column) => {
    if (column.width !== undefined && column.width > MAX_COLUMN_WIDTH) {
      column.width = MAX_COLUMN_WIDTH;
    }
  });
};
