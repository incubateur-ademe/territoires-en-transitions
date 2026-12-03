import { SousIndicateurExpandToggle } from '../../content/sous-indicateurs/sous-indicateur-expand.toggle';
import { SousIndicateurRowHeaderCell } from '../../content/sous-indicateurs/sous-indicateur-row-header.cell';
import { SAVE_UNAVAILABLE } from '../../content/sous-indicateurs/to-sous-indicateur-table-rows';
import { CellSourceName } from '../../../table/cell-source-name';
import type {
  IncoherentDetail,
  SousIndicateurTableRow,
} from '@/app/indicateurs/sous-indicateurs/sous-indicateurs-table.rules';
import { toIncoherentDetailWarning } from '@/app/indicateurs/sous-indicateurs/to-incoherent-detail-warning';
import type {
  IndicateurValeurField,
  IndicateurValeurWarnings,
} from '@/app/indicateurs/valeurs/grid/types';
import type { PeriodeTableRow } from '@/app/indicateurs/valeurs/periodes-table/periodes-table.types';
import {
  COLLECTIVITE_SOURCE_ID,
  type IndicateurPeriodicite,
} from '@tet/domain/indicateurs';
import type { SourceType } from '../../../types';
import type { ValeursPropresSource } from './to-valeurs-propres-table';
import {
  listIncoherentDetailSums,
  toGroupRowKey,
  type SourceGroup,
} from './to-predefini-par-source-table.rules';

const toWarnings = (
  detailSums: Partial<Record<IndicateurValeurField, IncoherentDetail>>
): IndicateurValeurWarnings =>
  Object.fromEntries(
    Object.entries(detailSums).map(([field, { sum }]) => [
      field,
      toIncoherentDetailWarning({ detailSum: sum, canRevert: true }),
    ])
  );

const BLANK_CELL: ReturnType<PeriodeTableRow['cellOf']> = {
  kind: 'contenu',
  content: null,
  isBold: false,
};

export const toSourceGroupRow = ({
  group,
  parentSource,
  childRows,
  totalRow,
  periodicite,
  isExpanded,
  onToggle,
  getColor,
}: {
  group: SourceGroup;
  parentSource: ValeursPropresSource | undefined;
  childRows: readonly SousIndicateurTableRow[];
  totalRow: Pick<PeriodeTableRow, 'cellOf' | 'onSave'> | undefined;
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
  const hasExternalSourceName =
    parentSource !== undefined && group.sourceId !== COLLECTIVITE_SOURCE_ID;
  return {
    key: toGroupRowKey(group.key),
    title: hasExternalSourceName ? (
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
      if (totalRow) {
        return totalRow.cellOf(periode);
      }
      const cell = parentSource?.row.cellOf(periode) ?? BLANK_CELL;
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
      return { ...cell, warnings };
    },
    onSave: totalRow?.onSave ?? parentSource?.row.onSave ?? SAVE_UNAVAILABLE,
  };
};
