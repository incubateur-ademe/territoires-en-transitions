import {
  type IndicateurDetaille,
  type IndicateurTotal,
  type IndicateurTotalAtDate,
  type IndicateurValeur,
  type Segmentation,
} from '@tet/domain/indicateurs';
import { uniq } from 'es-toolkit';
import type { IndicateurValeurField } from '../valeurs/grid/types';
import { toSousIndicateurColorOf } from './sous-indicateurs-colors';
import {
  resolveRootSegmentation,
  scopeNodesToSegmentation,
  toNodesById,
} from './sous-indicateurs-segmentation.rules';

export type SousIndicateurNode = Readonly<{
  id: number;
  label: string;
  enfantIds: readonly number[];
  sansValeurUtilisateur?: boolean;
  categoryNames?: readonly string[];
}>;

export type SousIndicateurDatedValeur = Readonly<
  Pick<IndicateurValeur, 'dateValeur' | 'resultat' | 'objectif'> & {
    calculAuto?: boolean;
  }
>;

const isManualValeur = ({ calculAuto }: SousIndicateurDatedValeur): boolean =>
  !calculAuto;

export type IncoherentDetail = Readonly<{ sum: number }>;

export type SousIndicateurCell =
  | Readonly<{ status: 'empty' }>
  | Extract<IndicateurTotal, { status: 'hidden' }>
  | (Extract<IndicateurTotal, { status: 'incomplete' }> &
      Readonly<{ missingLabels: readonly string[] }>)
  | Readonly<{
      status: 'value';
      valeur: Extract<IndicateurTotal, { status: 'complete' }>['valeur'];
    }>
  | Readonly<{
      status: 'entered';
      valeur: number;
      incoherentDetail: IncoherentDetail | null;
    }>;

export type SousIndicateurPeriodCells = Readonly<
  Record<IndicateurValeurField, SousIndicateurCell>
>;

export type SousIndicateurColumn = Readonly<{ dateValeur: string }>;

export type SousIndicateurRowCell = Readonly<
  { dateValeur: string } & SousIndicateurPeriodCells
>;

export type SousIndicateurTableRow = Readonly<{
  rowKey: string;
  parentRowKey: string | null;
  isExpandable: boolean;
  acceptsOwnValeurs?: boolean;
  categoryNames?: readonly string[];
  indicateurId: number;
  label: string;
  color: string;
  depth: number;
  cells: readonly SousIndicateurRowCell[];
}>;

export type SousIndicateursTableData = Readonly<{
  rootId: number;
  segmentation: Segmentation | undefined;
  columns: readonly SousIndicateurColumn[];
  rows: readonly SousIndicateurTableRow[];
  totalCells: readonly SousIndicateurRowCell[];
}>;

type TableNode = Readonly<{
  rowKey: string;
  parentRowKey: string | null;
  node: SousIndicateurNode;
  depth: number;
}>;

type CellsByDate = ReadonlyMap<string, SousIndicateurPeriodCells>;

export type SousIndicateursSource = Readonly<{
  rootSegmentation?: Segmentation;
  nodesById: ReadonlyMap<number, SousIndicateurNode>;
  valeursByIndicateurId: ReadonlyMap<
    number,
    readonly SousIndicateurDatedValeur[]
  >;
  totalsByIndicateurId: ReadonlyMap<number, readonly IndicateurTotalAtDate[]>;
}>;

const EMPTY_CELL: SousIndicateurCell = { status: 'empty' };
const SUM_TOLERANCE = 1e-6;

export const toSousIndicateurLabel = ({
  titre,
  titreCourt,
}: Pick<IndicateurDetaille, 'titre' | 'titreCourt'>): string =>
  titreCourt || titre;

export const toSousIndicateurNode = ({
  id,
  titre,
  titreCourt,
  enfants,
  sansValeurUtilisateur,
  categories,
}: Pick<IndicateurDetaille, 'id' | 'titre' | 'titreCourt'> &
  Partial<Pick<IndicateurDetaille, 'sansValeurUtilisateur' | 'categories'>> &
  Readonly<{
    enfants: readonly Pick<IndicateurDetaille['enfants'][number], 'id'>[];
  }>): SousIndicateurNode => ({
  id,
  label: toSousIndicateurLabel({ titre, titreCourt }),
  enfantIds: enfants.map((enfant) => enfant.id),
  sansValeurUtilisateur,
  categoryNames: categories?.map(({ nom }) => nom),
});

export const hasValeur = (
  cell: SousIndicateurCell | undefined
): cell is Extract<SousIndicateurCell, { status: 'value' | 'entered' }> =>
  cell?.status === 'value' || cell?.status === 'entered';

const toCellFromValeur = (valeur: number | null): SousIndicateurCell =>
  valeur === null ? EMPTY_CELL : { status: 'value', valeur };

const toCellFromTotal = (
  total: IndicateurTotal,
  listMissingLabels: () => readonly string[]
): SousIndicateurCell => {
  switch (total.status) {
    case 'complete':
      return { status: 'value', valeur: total.valeur };
    case 'incomplete':
      if (total.filledCount === 0) {
        return EMPTY_CELL;
      }
      return {
        status: 'incomplete',
        filledCount: total.filledCount,
        expectedCount: total.expectedCount,
        missingLabels: listMissingLabels(),
      };
    case 'hidden':
      return { status: 'hidden' };
    case 'not-additive':
    case 'no-sous-indicateur':
      return EMPTY_CELL;
  }
};

const compareNodes = (
  left: SousIndicateurNode,
  right: SousIndicateurNode
): number => left.id - right.id;

const toCellsByDateFromValeurs = (
  valeurs: readonly SousIndicateurDatedValeur[]
): CellsByDate =>
  new Map(
    valeurs.map(({ dateValeur, resultat, objectif }) => [
      dateValeur,
      {
        resultat: toCellFromValeur(resultat),
        objectif: toCellFromValeur(objectif),
      },
    ])
  );

type ListMissingLabels = (
  params: Readonly<{ dateValeur: string; field: IndicateurValeurField }>
) => readonly string[];

const toCellsByDateFromTotals = ({
  totals,
  listMissingLabels,
}: {
  totals: readonly IndicateurTotalAtDate[];
  listMissingLabels: ListMissingLabels;
}): CellsByDate =>
  new Map(
    totals.map(({ dateValeur, resultat, objectif }) => [
      dateValeur,
      {
        resultat: toCellFromTotal(resultat, () =>
          listMissingLabels({ dateValeur, field: 'resultat' })
        ),
        objectif: toCellFromTotal(objectif, () =>
          listMissingLabels({ dateValeur, field: 'objectif' })
        ),
      },
    ])
  );

export const listChildNodes = ({
  enfantIds,
  visitedIds,
  nodesById,
}: {
  enfantIds: readonly number[];
  visitedIds: ReadonlySet<number>;
  nodesById: ReadonlyMap<number, SousIndicateurNode>;
}): SousIndicateurNode[] =>
  uniq(enfantIds)
    .flatMap((enfantId) => {
      const node = nodesById.get(enfantId);
      return node === undefined || visitedIds.has(enfantId) ? [] : [node];
    })
    .sort(compareNodes);

const listTableNodes = ({
  nodes,
  depth,
  parentRowKey,
  visitedIds,
  nodesById,
}: {
  nodes: readonly SousIndicateurNode[];
  depth: number;
  parentRowKey: string;
  visitedIds: ReadonlySet<number>;
  nodesById: ReadonlyMap<number, SousIndicateurNode>;
}): TableNode[] =>
  nodes.flatMap((node) => {
    const rowKey = `${parentRowKey}/${node.id}`;
    const descendantVisitedIds = new Set([...visitedIds, node.id]);
    return [
      {
        rowKey,
        parentRowKey: depth === 0 ? null : parentRowKey,
        node,
        depth,
      },
      ...listTableNodes({
        nodes: listChildNodes({
          enfantIds: node.enfantIds,
          visitedIds: descendantVisitedIds,
          nodesById,
        }),
        depth: depth + 1,
        parentRowKey: rowKey,
        visitedIds: descendantVisitedIds,
        nodesById,
      }),
    ];
  });

const listRootTableNodes = ({
  rootId,
  nodesById,
}: {
  rootId: number;
  nodesById: ReadonlyMap<number, SousIndicateurNode>;
}): TableNode[] => {
  const visitedIds = new Set([rootId]);
  return listTableNodes({
    nodes: listChildNodes({
      enfantIds: nodesById.get(rootId)?.enfantIds ?? [],
      visitedIds,
      nodesById,
    }),
    depth: 0,
    parentRowKey: String(rootId),
    visitedIds,
    nodesById,
  });
};

export const listSousIndicateurIdsInTableOrder = (
  params: Readonly<{
    rootId: number;
    nodesById: ReadonlyMap<number, SousIndicateurNode>;
  }>
): number[] => uniq(listRootTableNodes(params).map(({ node }) => node.id));

const toMissingLabelsLister =
  ({
    parent,
    context,
  }: {
    parent: Pick<SousIndicateurNode, 'id' | 'enfantIds'>;
    context: SousIndicateursSource;
  }): ListMissingLabels =>
  ({ dateValeur, field }) =>
    listChildNodes({
      enfantIds: parent.enfantIds,
      visitedIds: new Set([parent.id]),
      nodesById: context.nodesById,
    })
      .filter(
        (child) =>
          !hasValeur(
            toCellsByDateOfNode({ node: child, context }).get(dateValeur)?.[
              field
            ]
          )
      )
      .map(({ label }) => label);

export const toIncoherentDetailSum = ({
  valeur,
  childrenValeurs,
}: {
  valeur: number;
  childrenValeurs: readonly (number | null)[];
}): number | null => {
  const filledValeurs = childrenValeurs.filter(
    (childValeur): childValeur is number => childValeur !== null
  );
  const detailSum = filledValeurs.reduce(
    (sum, childValeur) => sum + childValeur,
    0
  );
  const isDetailComplete = filledValeurs.length === childrenValeurs.length;
  const isIncoherent =
    filledValeurs.length > 0 &&
    isDetailComplete &&
    Math.abs(valeur - detailSum) > SUM_TOLERANCE;
  return isIncoherent ? detailSum : null;
};

const toEnteredCell = ({
  valeur,
  childrenCells,
}: {
  valeur: number;
  childrenCells: readonly (SousIndicateurCell | undefined)[];
}): SousIndicateurCell => {
  const childrenValeurs = childrenCells.map((cell) =>
    hasValeur(cell) ? cell.valeur : null
  );
  const detailSum = toIncoherentDetailSum({ valeur, childrenValeurs });
  return {
    status: 'entered',
    valeur,
    incoherentDetail: detailSum === null ? null : { sum: detailSum },
  };
};

const toCellsByDateOfNode = ({
  node,
  context,
  visitedIds = new Set([node.id]),
}: {
  node: SousIndicateurNode;
  context: SousIndicateursSource;
  visitedIds?: ReadonlySet<number>;
}): CellsByDate => {
  if (node.enfantIds.length === 0) {
    return toCellsByDateFromValeurs(
      context.valeursByIndicateurId.get(node.id) ?? []
    );
  }
  const computedCellsByDate = toCellsByDateFromTotals({
    totals: context.totalsByIndicateurId.get(node.id) ?? [],
    listMissingLabels: toMissingLabelsLister({ parent: node, context }),
  });
  const enteredCellsByDate = toCellsByDateFromValeurs(
    (context.valeursByIndicateurId.get(node.id) ?? []).filter(isManualValeur)
  );
  const childrenCellsByDate = listChildNodes({
    enfantIds: node.enfantIds,
    visitedIds,
    nodesById: context.nodesById,
  }).map((child) =>
    toCellsByDateOfNode({
      node: child,
      context,
      visitedIds: new Set([...visitedIds, child.id]),
    })
  );

  const toFieldCell = ({
    dateValeur,
    field,
  }: {
    dateValeur: string;
    field: IndicateurValeurField;
  }): SousIndicateurCell => {
    const entered = enteredCellsByDate.get(dateValeur)?.[field];
    return entered?.status === 'value'
      ? toEnteredCell({
          valeur: entered.valeur,
          childrenCells: childrenCellsByDate.map(
            (cellsByDate) => cellsByDate.get(dateValeur)?.[field]
          ),
        })
      : computedCellsByDate.get(dateValeur)?.[field] ?? EMPTY_CELL;
  };

  return new Map(
    listDates([computedCellsByDate, enteredCellsByDate]).map((dateValeur) => [
      dateValeur,
      {
        resultat: toFieldCell({ dateValeur, field: 'resultat' }),
        objectif: toFieldCell({ dateValeur, field: 'objectif' }),
      },
    ])
  );
};

const listDates = (cellsByDateList: readonly CellsByDate[]): string[] =>
  uniq(
    cellsByDateList.flatMap((cellsByDate) => [...cellsByDate.keys()])
  ).toSorted();

const toRowCells = ({
  cellsByDate,
  columns,
}: {
  cellsByDate: CellsByDate;
  columns: readonly SousIndicateurColumn[];
}): SousIndicateurRowCell[] =>
  columns.map(({ dateValeur }) => ({
    dateValeur,
    resultat: cellsByDate.get(dateValeur)?.resultat ?? EMPTY_CELL,
    objectif: cellsByDate.get(dateValeur)?.objectif ?? EMPTY_CELL,
  }));

const toTotalContext = ({
  rootId,
  nodes,
  segmentation,
  context,
}: {
  rootId: number;
  nodes: readonly SousIndicateurNode[];
  segmentation: Segmentation | undefined;
  context: SousIndicateursSource;
}): SousIndicateursSource => ({
  ...context,
  nodesById: toNodesById(
    scopeNodesToSegmentation({
      rootId,
      nodes,
      rootSegmentation: segmentation,
    })
  ),
});

export const buildSousIndicateursTableData = ({
  rootId,
  ...context
}: SousIndicateursSource &
  Readonly<{ rootId: number }>): SousIndicateursTableData => {
  const tableNodes = listRootTableNodes({
    rootId,
    nodesById: context.nodesById,
  });
  const colorOf = toSousIndicateurColorOf(
    tableNodes.map(({ node }) => node.id)
  );
  const parentRowKeys = new Set(
    tableNodes.map(({ parentRowKey }) => parentRowKey)
  );
  const nodes = [...context.nodesById.values()];
  const segmentation = resolveRootSegmentation({
    rootId,
    nodes,
    rootSegmentation: context.rootSegmentation,
  });
  const totalContext = toTotalContext({
    rootId,
    nodes,
    segmentation,
    context,
  });
  const toCellsByDateOfTableNode = (node: SousIndicateurNode): CellsByDate => {
    const scopedNode = totalContext.nodesById.get(node.id);
    if (scopedNode === undefined) {
      return toCellsByDateOfNode({ node, context });
    }
    return toCellsByDateOfNode({ node: scopedNode, context: totalContext });
  };
  const rowsWithCellsByDate = tableNodes.map((tableNode) => ({
    tableNode,
    cellsByDate: toCellsByDateOfTableNode(tableNode.node),
  }));
  const rootNode = totalContext.nodesById.get(rootId);
  const totalCellsByDate: CellsByDate =
    rootNode === undefined
      ? new Map()
      : toCellsByDateOfNode({ node: rootNode, context: totalContext });
  const columns = listDates([
    totalCellsByDate,
    ...rowsWithCellsByDate.map(({ cellsByDate }) => cellsByDate),
  ]).map((dateValeur) => ({ dateValeur }));

  return {
    rootId,
    segmentation,
    columns,
    rows: rowsWithCellsByDate.map(
      ({ tableNode: { rowKey, parentRowKey, node, depth }, cellsByDate }) => ({
        rowKey,
        parentRowKey,
        isExpandable: parentRowKeys.has(rowKey),
        acceptsOwnValeurs: node.sansValeurUtilisateur !== true,
        categoryNames: node.categoryNames,
        indicateurId: node.id,
        label: node.label,
        color: colorOf(node.id),
        depth,
        cells: toRowCells({ cellsByDate, columns }),
      })
    ),
    totalCells: toRowCells({ cellsByDate: totalCellsByDate, columns }),
  };
};

export const findLatestResultatDate = ({
  rows,
  totalCells,
}: Pick<SousIndicateursTableData, 'rows' | 'totalCells'>): string | null => {
  const datesWithResultat = [
    ...rows.flatMap(({ cells }) => cells),
    ...totalCells,
  ]
    .filter(({ resultat }) => hasValeur(resultat))
    .map(({ dateValeur }) => dateValeur);

  return datesWithResultat.length === 0
    ? null
    : datesWithResultat.reduce((latest, date) =>
        date > latest ? date : latest
      );
};

export const countDescendantRows = ({
  rows,
  rowKey,
}: {
  rows: readonly Pick<SousIndicateurTableRow, 'rowKey'>[];
  rowKey: string;
}): number => rows.filter((row) => row.rowKey.startsWith(`${rowKey}/`)).length;
