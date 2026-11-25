import { SousIndicateurExpandToggle } from '../../content/sous-indicateurs/sous-indicateur-expand.toggle';
import { SousIndicateurRowHeaderCell } from '../../content/sous-indicateurs/sous-indicateur-row-header.cell';
import { CellSourceName } from '../../../table/cell-source-name';
import type { PeriodeTableRow } from '@/app/indicateurs/valeurs/periodes-table/periodes-table.types';
import type { SourceType } from '../../../types';
import type { ValeursPropresSource } from './to-valeurs-propres-table';
import {
  toGroupRowKey,
  type SourceGroup,
} from './to-predefini-par-source-table.rules';

const BLANK_CELL: ReturnType<PeriodeTableRow['cellOf']> = {
  kind: 'contenu',
  content: null,
  isBold: false,
};

export const toSourceGroupRow = ({
  group,
  parentSource,
  isExpanded,
  onToggle,
  getColor,
}: {
  group: SourceGroup;
  parentSource: ValeursPropresSource | undefined;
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
    cellOf: parentSource?.row.cellOf ?? (() => BLANK_CELL),
    onSave: parentSource?.row.onSave ?? (() => Promise.resolve(false)),
  };
};
