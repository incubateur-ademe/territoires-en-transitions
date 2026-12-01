import { SousIndicateurExpandToggle } from '../../content/sous-indicateurs/sous-indicateur-expand.toggle';
import { SousIndicateurRowHeaderCell } from '../../content/sous-indicateurs/sous-indicateur-row-header.cell';
import { CellSourceName } from '../../../table/cell-source-name';
import type { SousIndicateurTableRow } from '@/app/indicateurs/sous-indicateurs/sous-indicateurs-table.rules';
import { toIncoherentDetailWarning } from '@/app/indicateurs/sous-indicateurs/to-incoherent-detail-warning';
import type {
  IndicateurValeurField,
  IndicateurValeurWarnings,
} from '@/app/indicateurs/valeurs/grid/types';
import type { PeriodeTableRow } from '@/app/indicateurs/valeurs/periodes-table/periodes-table.types';
import type { IndicateurPeriodicite } from '@tet/domain/indicateurs';
import type { SourceType } from '../../../types';
import type { ValeursPropresSource } from './to-valeurs-propres-table';
import {
  listIncoherentDetailSums,
  toGroupRowKey,
  type SourceGroup,
} from './to-predefini-par-source-table.rules';

const toWarnings = (
  detailSums: Partial<Record<IndicateurValeurField, number>>
): IndicateurValeurWarnings =>
  Object.fromEntries(
    Object.entries(detailSums).map(([field, detailSum]) => [
      field,
      toIncoherentDetailWarning({ detailSum, canRevert: false }),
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
    onSave: parentSource?.row.onSave ?? (() => Promise.resolve(false)),
  };
};
