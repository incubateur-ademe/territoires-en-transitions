import { SousIndicateurExpandToggle } from '../../content/sous-indicateurs/sous-indicateur-expand.toggle';
import { SousIndicateurRowHeaderCell } from '../../content/sous-indicateurs/sous-indicateur-row-header.cell';
import { CellSourceName } from '../../../table/cell-source-name';
import {
  hasValeur,
  type IncoherentDetail,
  type SousIndicateurCell,
  type SousIndicateurTableRow,
} from '@/app/indicateurs/sous-indicateurs/sous-indicateurs-table.rules';
import { toIncoherentDetailWarning } from '@/app/indicateurs/sous-indicateurs/to-incoherent-detail-warning';
import type {
  IndicateurValeurField,
  IndicateurValeurWarnings,
} from '@/app/indicateurs/valeurs/grid/types';
import type {
  PeriodeTableRow,
  PeriodeTableValeursCell,
} from '@/app/indicateurs/valeurs/periodes-table/periodes-table.types';
import { appLabels } from '@/app/labels/catalog';
import {
  COLLECTIVITE_SOURCE_ID,
  type IndicateurPeriodicite,
} from '@tet/domain/indicateurs';
import { toIncompleteLabels } from '../../content/sous-indicateurs/to-sous-indicateur-table-rows';
import type { SourceType } from '../../../types';
import type { ValeursPropresSource } from './to-valeurs-propres-table';
import {
  listIncoherentDetailSums,
  toGroupRowKey,
  toGroupTotalCells,
  type SourceGroup,
} from './to-predefini-par-source-table.rules';

const toWarnings = (
  detailSums: Partial<Record<IndicateurValeurField, IncoherentDetail>>
): IndicateurValeurWarnings =>
  Object.fromEntries(
    Object.entries(detailSums).map(([field, { sum, isComplete }]) => [
      field,
      toIncoherentDetailWarning({ detailSum: sum, canRevert: isComplete }),
    ])
  );

const toComputedValeur = (cell: SousIndicateurCell): number | null =>
  cell.status === 'value' ? cell.valeur : null;

const toCellWithComputedTotals = ({
  cell,
  totals,
}: {
  cell: PeriodeTableValeursCell;
  totals: Record<IndicateurValeurField, SousIndicateurCell>;
}): PeriodeTableValeursCell => {
  const resultatTotal = cell.resultat === null ? totals.resultat : EMPTY_CELL;
  const objectifTotal = cell.objectif === null ? totals.objectif : EMPTY_CELL;
  return {
    ...cell,
    resultat: cell.resultat ?? toComputedValeur(totals.resultat),
    objectif: cell.objectif ?? toComputedValeur(totals.objectif),
    incompleteLabels: toIncompleteLabels({
      resultat: resultatTotal,
      objectif: objectifTotal,
    }),
  };
};

const hasComputedTotal = (
  totals: Record<IndicateurValeurField, SousIndicateurCell>
): boolean => hasValeur(totals.resultat) || hasValeur(totals.objectif);

const toReadonlyCellOfTotals = ({
  dataSource,
}: {
  dataSource: string;
}): PeriodeTableValeursCell => ({
  kind: 'valeurs',
  resultat: null,
  objectif: null,
  isReadonly: true,
  emptyLabel: appLabels.indicateurValeurAbsente,
  dataSource,
});

const EMPTY_CELL: SousIndicateurCell = { status: 'empty' };

const BLANK_CELL: ReturnType<PeriodeTableRow['cellOf']> = {
  kind: 'contenu',
  content: null,
  isBold: false,
};

export const toSourceGroupRow = ({
  group,
  parentSource,
  childRows,
  periodicite,
  isExpanded,
  onToggle,
  getColor,
}: {
  group: SourceGroup;
  parentSource: ValeursPropresSource | undefined;
  childRows: readonly SousIndicateurTableRow[];
  periodicite: IndicateurPeriodicite;
  isExpanded: boolean;
  onToggle: () => void;
  getColor: (sourceId: string, type: SourceType) => string;
}): PeriodeTableRow => {
  const toggle = (
    <SousIndicateurExpandToggle
      label={group.label}
      isExpanded={isExpanded}
      onToggle={onToggle}
    />
  );
  return {
    key: toGroupRowKey(group.key),
    title: parentSource ? (
      <CellSourceName
        source={parentSource.source.source}
        type={parentSource.source.resultats ? 'resultat' : 'objectif'}
        toggle={toggle}
      />
    ) : (
      <SousIndicateurRowHeaderCell
        color={getColor(group.sourceId, 'resultat')}
        toggle={toggle}
        isBold
      >
        {group.label}
      </SousIndicateurRowHeaderCell>
    ),
    cellOf: (periode) => {
      const isCollectivite = group.sourceId === COLLECTIVITE_SOURCE_ID;
      const totals = isCollectivite
        ? toGroupTotalCells({ childRows, periode, periodicite })
        : undefined;
      const cell =
        parentSource?.row.cellOf(periode) ??
        (totals && hasComputedTotal(totals)
          ? toReadonlyCellOfTotals({ dataSource: group.key })
          : BLANK_CELL);
      if (cell.kind !== 'valeurs') {
        return cell;
      }
      const warnings = toWarnings(
        listIncoherentDetailSums({
          parentValeurs: { resultat: cell.resultat, objectif: cell.objectif },
          childRows,
          periode,
          periodicite,
        })
      );
      const displayedCell = totals
        ? toCellWithComputedTotals({ cell, totals })
        : cell;
      return { ...displayedCell, warnings };
    },
    onSave: parentSource?.row.onSave ?? (() => Promise.resolve(false)),
  };
};
