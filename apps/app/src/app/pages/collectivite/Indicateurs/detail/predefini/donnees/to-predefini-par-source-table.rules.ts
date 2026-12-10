import type { SousIndicateurOpenData } from '@/app/indicateurs/sous-indicateurs/sous-indicateurs-open-data.rules';
import {
  hasValeur,
  toIncoherentDetailSum,
  type IncoherentDetail,
  type SousIndicateurCell,
  type SousIndicateurRowCell,
  type SousIndicateurTableRow,
} from '@/app/indicateurs/sous-indicateurs/sous-indicateurs-table.rules';
import type { IndicateurValeurField } from '@/app/indicateurs/valeurs/grid/types';
import {
  COLLECTIVITE_SOURCE_ID,
  IndicateurPeriodes,
  isInSegmentation,
  type IndicateurPeriode,
  type IndicateurPeriodicite,
  type Segmentation,
} from '@tet/domain/indicateurs';
import { sortBy, uniqBy } from 'es-toolkit';

const MOYENNE_SOURCE_ID = 'moyenne';
const EMPTY_CELL: SousIndicateurCell = { status: 'empty' };

export type SourceGroup = Readonly<{
  key: string;
  sourceId: string;
  label: string;
}>;

type ParentSource = Readonly<{ key: string; sourceId: string; label: string }>;

export const toGroupRowKey = (groupKey: string): string => `group:${groupKey}`;

const toGroupedRowKey = ({
  groupKey,
  rowKey,
}: {
  groupKey: string;
  rowKey: string;
}): string => `${groupKey}|${rowKey}`;

export const filterRowsBySegmentation = ({
  rows,
  segmentation,
}: {
  rows: readonly SousIndicateurTableRow[];
  segmentation: Segmentation | undefined;
}): SousIndicateurTableRow[] => {
  if (segmentation === undefined) {
    return [...rows];
  }
  const keptRootKeys = rows
    .filter(
      ({ depth, categoryNames = [] }) =>
        depth === 0 && isInSegmentation({ categoryNames }, segmentation)
    )
    .map(({ rowKey }) => rowKey);
  return rows.filter(({ rowKey }) =>
    keptRootKeys.some(
      (rootKey) => rowKey === rootKey || rowKey.startsWith(`${rootKey}/`)
    )
  );
};

const LEADING_SOURCE_IDS: readonly string[] = [
  COLLECTIVITE_SOURCE_ID,
  'pcaet-collectivite',
  'snbc3',
  'snbc',
];

const toSourceRank = (sourceId: string): number => {
  if (sourceId === MOYENNE_SOURCE_ID) {
    return LEADING_SOURCE_IDS.length + 1;
  }
  const leadingRank = LEADING_SOURCE_IDS.indexOf(sourceId);
  return leadingRank === -1 ? LEADING_SOURCE_IDS.length : leadingRank;
};

export const listSourceGroups = ({
  parentSources,
  childrenOpenData,
  labels,
}: {
  parentSources: readonly ParentSource[];
  childrenOpenData: Iterable<SousIndicateurOpenData>;
  labels: Readonly<{ collectivite: string; moyenne: string }>;
}): SourceGroup[] => {
  const parentOtherSources = parentSources.filter(
    ({ sourceId }) => sourceId !== COLLECTIVITE_SOURCE_ID
  );
  const childSources = [...childrenOpenData].flatMap(({ sources, moyenne }) => [
    ...sources.map(({ id, label }) => ({ sourceId: id, label })),
    ...(moyenne
      ? [{ sourceId: MOYENNE_SOURCE_ID, label: labels.moyenne }]
      : []),
  ]);
  const known = new Set([
    COLLECTIVITE_SOURCE_ID,
    ...parentOtherSources.map(({ sourceId }) => sourceId),
  ]);
  const childOnlySources = uniqBy(
    childSources.filter(({ sourceId }) => !known.has(sourceId)),
    ({ sourceId }) => sourceId
  );

  const parentCollectivite = parentSources.find(
    ({ sourceId }) => sourceId === COLLECTIVITE_SOURCE_ID
  );

  return sortBy(
    [
      {
        key: parentCollectivite?.key ?? COLLECTIVITE_SOURCE_ID,
        sourceId: COLLECTIVITE_SOURCE_ID,
        label: labels.collectivite,
      },
      ...parentOtherSources.map(({ key, sourceId, label }) => ({
        key,
        sourceId,
        label,
      })),
      ...childOnlySources.map(({ sourceId, label }) => ({
        key: sourceId,
        sourceId,
        label,
      })),
    ],
    [({ sourceId }) => toSourceRank(sourceId)]
  );
};

const toValueCell = (valeur: number | null): SousIndicateurCell =>
  valeur === null ? EMPTY_CELL : { status: 'value', valeur };

const toCellsOfSource = ({
  openData,
  sourceId,
}: {
  openData: SousIndicateurOpenData | undefined;
  sourceId: string;
}): SousIndicateurRowCell[] => {
  if (sourceId === MOYENNE_SOURCE_ID) {
    return (openData?.moyenne?.valeurs ?? []).map(({ dateValeur, valeur }) => ({
      dateValeur,
      resultat: toValueCell(valeur),
      objectif: EMPTY_CELL,
    }));
  }
  return (
    openData?.sources
      .find(({ id }) => id === sourceId)
      ?.valeurs.map(({ dateValeur, resultat, objectif }) => ({
        dateValeur,
        resultat: toValueCell(resultat),
        objectif: toValueCell(objectif),
      })) ?? []
  );
};

export const listPeriodesOfRows = ({
  rows,
  periodicite,
}: {
  rows: readonly SousIndicateurTableRow[];
  periodicite: IndicateurPeriodicite;
}): IndicateurPeriode[] =>
  uniqBy(
    rows.flatMap(({ cells }) =>
      cells
        .filter(
          ({ resultat, objectif }) => hasValeur(resultat) || hasValeur(objectif)
        )
        .map(({ dateValeur }) =>
          IndicateurPeriodes.containing(periodicite, dateValeur)
        )
    ),
    IndicateurPeriodes.key
  );

export const toRowsOfSource = ({
  rows,
  openDataByIndicateurId,
  sourceId,
}: {
  rows: readonly SousIndicateurTableRow[];
  openDataByIndicateurId: ReadonlyMap<number, SousIndicateurOpenData>;
  sourceId: string;
}): SousIndicateurTableRow[] =>
  rows.map((row) => ({
    ...row,
    cells: toCellsOfSource({
      openData: openDataByIndicateurId.get(row.indicateurId),
      sourceId,
    }),
  }));

export const toGroupedTreeRows = ({
  groups,
  rowsOfGroup,
}: {
  groups: readonly SourceGroup[];
  rowsOfGroup: (group: SourceGroup) => readonly SousIndicateurTableRow[];
}): {
  rows: SousIndicateurTableRow[];
  groupKeyByRowKey: ReadonlyMap<string, string>;
} => {
  const entries = groups.flatMap((group) => {
    const groupRowKey = toGroupRowKey(group.key);
    const groupRow: SousIndicateurTableRow = {
      rowKey: groupRowKey,
      parentRowKey: null,
      isExpandable: true,
      indicateurId: 0,
      label: group.label,
      color: '',
      depth: 0,
      cells: [],
    };
    const childRows = rowsOfGroup(group).map(
      (row): SousIndicateurTableRow => ({
        ...row,
        rowKey: toGroupedRowKey({ groupKey: group.key, rowKey: row.rowKey }),
        parentRowKey:
          row.parentRowKey === null
            ? groupRowKey
            : toGroupedRowKey({
                groupKey: group.key,
                rowKey: row.parentRowKey,
              }),
        depth: row.depth + 1,
      })
    );
    return [groupRow, ...childRows].map((row) => [row, group.key] as const);
  });

  return {
    rows: entries.map(([row]) => row),
    groupKeyByRowKey: new Map(
      entries.map(([{ rowKey }, groupKey]) => [rowKey, groupKey])
    ),
  };
};

const FIELDS: readonly IndicateurValeurField[] = ['resultat', 'objectif'];

const toValeurOnPeriode = ({
  row,
  field,
  periode,
  periodicite,
}: {
  row: SousIndicateurTableRow;
  field: IndicateurValeurField;
  periode: IndicateurPeriode;
  periodicite: IndicateurPeriodicite;
}): number | null => {
  const cell = row.cells
    .filter(
      ({ dateValeur }) =>
        IndicateurPeriodes.key(
          IndicateurPeriodes.containing(periodicite, dateValeur)
        ) === IndicateurPeriodes.key(periode)
    )
    .map((rowCell) => rowCell[field])
    .find(hasValeur);
  return cell?.valeur ?? null;
};

export const listIncoherentDetailSums = ({
  parentValeurs,
  childRows,
  periode,
  periodicite,
}: {
  parentValeurs: Readonly<Record<IndicateurValeurField, number | null>>;
  childRows: readonly SousIndicateurTableRow[];
  periode: IndicateurPeriode;
  periodicite: IndicateurPeriodicite;
}): Partial<Record<IndicateurValeurField, IncoherentDetail>> =>
  Object.fromEntries(
    FIELDS.flatMap((field) => {
      const valeur = parentValeurs[field];
      if (valeur === null) {
        return [];
      }
      const childrenValeurs = childRows.map((row) =>
        toValeurOnPeriode({ row, field, periode, periodicite })
      );
      const detailSum = toIncoherentDetailSum({ valeur, childrenValeurs });
      return detailSum === null ? [] : [[field, { sum: detailSum }] as const];
    })
  );
