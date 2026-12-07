import { capitalize } from '@tet/backend/utils/excel/export-excel.utils';
import {
  buildPcaetDiagnosticIndicateurTables,
  DEMARCHE_PCAET_VULNERABILITE_NIVEAU_LABELS,
  PCAET_DIAGNOSTIC_EXPORT_VERSION,
  PCAET_DIAGNOSTIC_INDICATEURS,
  pcaetDiagnosticExportSchema,
  type DemarchePcaetVulnerabiliteNiveau,
  type DemarchePcaetVulnerabiliteThematique,
  type PcaetDiagnosticExport,
  type PcaetDiagnosticExportIndicateur,
  type PcaetDiagnosticExportValeur,
  type PcaetDiagnosticExportVulnerabilite,
} from '@tet/domain/demarches';
import { Workbook, type CellValue, type Row, type Worksheet } from 'exceljs';
import {
  INDICATEURS_HEADERS,
  NON_APPLICABLE_SUFFIX,
  toCategorie,
  VULNERABILITE_HEADERS,
} from '../build-workbooks/export-diagnostic.xlsx';

type IndicateurPlace = Pick<
  PcaetDiagnosticExportIndicateur,
  'volet' | 'section' | 'table'
>;

const ANNEE_HEADER = /^(\d{4}) (Résultat|Objectif)$/;

/**
 * Relit un classeur d'indicateurs figé avant que les données le soient, pour
 * en tirer ces données. Reprise ponctuelle : à retirer avec
 * `BackfillIndicateursDataService`.
 *
 * Le classeur a la mise en page que `exportDiagnosticXLSX` reproduit à
 * l'identique. Seuls volet, section et table n'y sont pas en colonnes
 * séparées : ils viennent de la configuration de l'écran, inchangée depuis la
 * génération de ces classeurs, à partir de l'identifiant, et la colonne
 * « Catégorie » doit le confirmer.
 *
 * Le code d'une thématique de vulnérabilité n'est pas dans le classeur : il
 * vient des thématiques de la démarche (`thematiques`), par le libellé. Un
 * libellé qu'elles ne connaissent pas (thématique renommée ou supprimée
 * depuis) est refusé : sinon une thématique du socle passerait pour une
 * thématique ajoutée, sans code.
 *
 * Tout écart à cette mise en page lève une erreur : mieux vaut une ligne non
 * reprise que des données fausses.
 */
export const parseDiagnosticXLSX = async (
  buffer: Buffer,
  { thematiques }: { thematiques: ThematiqueConnue[] }
): Promise<PcaetDiagnosticExport> => {
  const workbook = new Workbook();
  // Le type attendu par exceljs date d'avant les génériques de `Buffer`.
  await workbook.xlsx.load(buffer as unknown as ArrayBuffer);

  const names = workbook.worksheets.map((worksheet) => worksheet.name);
  if (names.join('|') !== 'Indicateurs|Vulnérabilité') {
    throw new Error(`Onglets inattendus : ${names.join(', ')}`);
  }

  return pcaetDiagnosticExportSchema.parse({
    version: PCAET_DIAGNOSTIC_EXPORT_VERSION,
    indicateurs: parseIndicateurs(getWorksheet(workbook, 'Indicateurs')),
    vulnerabilite: parseVulnerabilite(
      getWorksheet(workbook, 'Vulnérabilité'),
      indexCodes(thematiques)
    ),
  });
};

type ThematiqueConnue = Pick<
  DemarchePcaetVulnerabiliteThematique,
  'id' | 'code' | 'label' | 'parentId'
>;

/** Clé d'une ligne de l'onglet : thématique, puis sous-thématique s'il y a lieu. */
const thematiqueKey = (thematique: string, sousThematique: string | null) =>
  sousThematique === null ? thematique : `${thematique}\u0000${sousThematique}`;

const indexCodes = (
  thematiques: ThematiqueConnue[]
): Map<string, string | null> => {
  const labels = new Map(thematiques.map(({ id, label }) => [id, label]));
  return new Map(
    thematiques.map(({ code, label, parentId }) => {
      const parent = parentId === null ? undefined : labels.get(parentId);
      return [
        parent === undefined
          ? thematiqueKey(label, null)
          : thematiqueKey(parent, label),
        code,
      ];
    })
  );
};

const getWorksheet = (workbook: Workbook, name: string): Worksheet => {
  const worksheet = workbook.getWorksheet(name);
  if (!worksheet) {
    throw new Error(`Onglet « ${name} » absent`);
  }
  return worksheet;
};

const parseIndicateurs = (
  worksheet: Worksheet
): PcaetDiagnosticExportIndicateur[] => {
  const header = readRow(worksheet.getRow(1));
  const headers = readTexts(header, header.length);
  assertHeaders('Indicateurs', headers, INDICATEURS_HEADERS);
  const annees = headers.slice(INDICATEURS_HEADERS.length).map((header) => {
    const match = ANNEE_HEADER.exec(header);
    if (!match) {
      throw new Error(`Colonne inattendue dans « Indicateurs » : ${header}`);
    }
    return {
      annee: Number(match[1]),
      type: match[2] === 'Résultat' ? 'resultat' : 'objectif',
    } as const;
  });
  const colonnes = new Set<string>();
  for (const { annee, type } of annees) {
    const colonne = `${annee}|${type}`;
    if (colonnes.has(colonne)) {
      throw new Error(
        `Colonne en double dans « Indicateurs » : ${annee} ${type}`
      );
    }
    colonnes.add(colonne);
  }

  const places = listIndicateurPlaces();
  return dataRows(worksheet).map(({ number, cells }) => {
    assertRowWidth('Indicateurs', number, cells, headers.length);
    const [identifiant, nom, categorie, unite] = readTexts(cells, 4);
    const place = places.get(identifiant);
    if (!place) {
      throw new Error(`Ligne ${number} : indicateur ${identifiant} inconnu`);
    }
    if (toCategorie(place) !== categorie) {
      throw new Error(
        `Ligne ${number} : catégorie « ${categorie} » au lieu de « ${toCategorie(
          place
        )} »`
      );
    }
    const applicable = !nom.endsWith(NON_APPLICABLE_SUFFIX);

    const byAnnee = new Map<number, PcaetDiagnosticExportValeur>();
    annees.forEach(({ annee, type }, index) => {
      const valeur = toNumber(cells[INDICATEURS_HEADERS.length + index], {
        number,
        header: headers[INDICATEURS_HEADERS.length + index],
      });
      if (valeur === null) return;
      const entree = byAnnee.get(annee) ?? {
        annee,
        resultat: null,
        objectif: null,
      };
      entree[type] = valeur;
      byAnnee.set(annee, entree);
    });

    return {
      identifiant,
      label: applicable ? nom : nom.slice(0, -NON_APPLICABLE_SUFFIX.length),
      ...place,
      unite,
      applicable,
      valeurs: [...byAnnee.values()].sort((a, b) => a.annee - b.annee),
    };
  });
};

/**
 * La place à l'écran de chaque ligne saisissable. Une ligne présente dans deux
 * tables est rangée sous la première, comme `toPcaetDiagnosticExport`.
 */
const listIndicateurPlaces = (): Map<string, IndicateurPlace> => {
  const places = new Map<string, IndicateurPlace>();
  for (const config of PCAET_DIAGNOSTIC_INDICATEURS) {
    for (const table of buildPcaetDiagnosticIndicateurTables(config)) {
      for (const { indicateurDefinitionId } of table.rows) {
        if (places.has(indicateurDefinitionId)) continue;
        places.set(indicateurDefinitionId, {
          volet: config.label,
          section: table.section,
          table: table.title,
        });
      }
    }
  }
  return places;
};

const NIVEAUX_BY_LABEL = new Map(
  Object.entries(DEMARCHE_PCAET_VULNERABILITE_NIVEAU_LABELS).map(
    ([niveau, label]) => [
      capitalize(label),
      niveau as DemarchePcaetVulnerabiliteNiveau,
    ]
  )
);

const parseVulnerabilite = (
  worksheet: Worksheet,
  codes: Map<string, string | null>
): PcaetDiagnosticExportVulnerabilite[] => {
  const header = readRow(worksheet.getRow(1));
  assertHeaders(
    'Vulnérabilité',
    readTexts(header, header.length),
    VULNERABILITE_HEADERS,
    { exact: true }
  );

  return dataRows(worksheet).map(({ number, cells }) => {
    assertRowWidth(
      'Vulnérabilité',
      number,
      cells,
      VULNERABILITE_HEADERS.length
    );
    const [
      thematique,
      sousThematique,
      niveauActuel,
      niveau2050,
      niveau2100,
      objectifs2050,
      objectifs2100,
    ] = readTexts(cells, VULNERABILITE_HEADERS.length);
    if (thematique === '') {
      throw new Error(`Ligne ${number} de « Vulnérabilité » sans thématique`);
    }
    const toNiveau = (label: string) => {
      if (label === '') return null;
      const niveau = NIVEAUX_BY_LABEL.get(label);
      if (!niveau) {
        throw new Error(`Ligne ${number} : niveau « ${label} » inconnu`);
      }
      return niveau;
    };
    const sous = sousThematique || null;
    const code = codes.get(thematiqueKey(thematique, sous));
    if (code === undefined) {
      throw new Error(
        `Ligne ${number} : thématique « ${
          sous === null ? thematique : `${thematique} / ${sous}`
        } » inconnue de la démarche`
      );
    }
    return {
      code,
      thematique,
      sousThematique: sous,
      niveauActuel: toNiveau(niveauActuel),
      niveau2050: toNiveau(niveau2050),
      niveau2100: toNiveau(niveau2100),
      objectifs2050: objectifs2050 || null,
      objectifs2100: objectifs2100 || null,
    };
  });
};

const assertHeaders = (
  sheet: string,
  headers: string[],
  expected: readonly string[],
  { exact = false }: { exact?: boolean } = {}
) => {
  const head = exact ? headers : headers.slice(0, expected.length);
  if (head.join('|') !== expected.join('|')) {
    throw new Error(
      `En-tête inattendu dans « ${sheet} » : ${headers.join(', ')}`
    );
  }
};

/**
 * Refuse une cellule renseignée au-delà du dernier en-tête : sa valeur serait
 * ignorée sans bruit.
 */
const assertRowWidth = (
  sheet: string,
  number: number,
  cells: (CellValue | undefined)[],
  width: number
) => {
  const index = cells.findIndex(
    (cell, i) =>
      i >= width && cell !== null && cell !== undefined && cell !== ''
  );
  if (index !== -1) {
    throw new Error(
      `Ligne ${number} de « ${sheet} » : cellule renseignée hors des colonnes (colonne ${
        index + 1
      })`
    );
  }
};

/** Les lignes sous l'en-tête ; exceljs saute les lignes vides. */
const dataRows = (worksheet: Worksheet) => {
  const rows: { number: number; cells: (CellValue | undefined)[] }[] = [];
  worksheet.eachRow((row, number) => {
    if (number > 1) rows.push({ number, cells: readRow(row) });
  });
  return rows;
};

/**
 * Les valeurs d'une ligne, à partir de la colonne A : exceljs indexe à 1 et
 * laisse des trous pour les cellules vides.
 */
const readRow = (row: Row): (CellValue | undefined)[] => {
  const values = row.values;
  return Array.isArray(values) ? Array.from(values.slice(1)) : [];
};

/** Les `count` premières cellules en texte, vides comprises. */
const readTexts = (cells: (CellValue | undefined)[], count: number) =>
  Array.from({ length: count }, (_, index) => toText(cells[index]));

const toText = (value: CellValue | undefined): string => {
  if (value === null || value === undefined) return '';
  if (typeof value === 'string') return value;
  if (typeof value === 'number') return String(value);
  throw new Error(`Cellule inattendue : ${JSON.stringify(value)}`);
};

const toNumber = (
  value: CellValue | undefined,
  { number, header }: { number: number; header: string }
): number | null => {
  if (value === null || value === undefined) return null;
  if (typeof value === 'number') return value;
  throw new Error(
    `Ligne ${number}, colonne « ${header} » : nombre attendu, lu ${JSON.stringify(
      value
    )}`
  );
};
