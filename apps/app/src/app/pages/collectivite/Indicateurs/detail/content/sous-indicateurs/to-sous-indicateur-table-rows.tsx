import { makeCollectiviteIndicateursUrl } from '@/app/app/paths';
import type { RenameSousIndicateur } from '@/app/indicateurs/sous-indicateurs/data/use-rename-sous-indicateur';
import { SOUS_INDICATEURS_TOTAL_COLOR } from '@/app/indicateurs/sous-indicateurs/sous-indicateurs-colors';
import {
  hasValeur,
  type SousIndicateurCell,
  type SousIndicateurPeriodCells,
  type SousIndicateurRowCell,
  type SousIndicateursTableData,
  type SousIndicateurTableRow,
} from '@/app/indicateurs/sous-indicateurs/sous-indicateurs-table.rules';
import type {
  PeriodeTableCell,
  PeriodeTableRow,
} from '@/app/indicateurs/valeurs/periodes-table/periodes-table.types';
import type { SaveSousIndicateurValeur } from '@/app/indicateurs/sous-indicateurs/data/use-save-sous-indicateur-valeur';
import type {
  IndicateurValeurField,
  IndicateurValeurWarning,
} from '@/app/indicateurs/valeurs/grid/types';
import { appLabels } from '@/app/labels/catalog';
import {
  IndicateurPeriodes,
  type IndicateurPeriode,
  type IndicateurPeriodicite,
} from '@tet/domain/indicateurs';
import { uniqBy } from 'es-toolkit';
import { SousIndicateurDetachButton } from './sous-indicateur-detach.button';
import { SousIndicateurOpenLink } from './sous-indicateur-open.link';
import { SousIndicateurNameEditor } from './sous-indicateur-name.editor';
import { SousIndicateurExpandToggle } from './sous-indicateur-expand.toggle';
import {
  SousIndicateurPeriodCell,
  toFieldLabel,
} from './sous-indicateur-period.cell';
import { SousIndicateurRowHeaderCell } from './sous-indicateur-row-header.cell';

export type DetachTarget = Readonly<{ indicateurId: number; label: string }>;

const INDENTATION_REM_PER_DEPTH = 1.5;

const EMPTY_PERIOD_CELLS: SousIndicateurPeriodCells = {
  resultat: { status: 'empty' },
  objectif: { status: 'empty' },
};

const TOTAL_ROW_KEY = 'total';

const SAVE_UNAVAILABLE = (): Promise<boolean> => Promise.resolve(false);

const toPeriode = ({
  periodicite,
  dateValeur,
}: {
  periodicite: IndicateurPeriodicite;
  dateValeur: string;
}): IndicateurPeriode => IndicateurPeriodes.containing(periodicite, dateValeur);

const toValeurOrUndefined = (
  cell: SousIndicateurCell
): number | null | undefined => {
  switch (cell.status) {
    case 'value':
    case 'entered':
      return cell.valeur;
    case 'empty':
    case 'incomplete':
      return null;
    case 'hidden':
      return undefined;
  }
};

const toIncompleteLabels = (
  cells: SousIndicateurPeriodCells
): Readonly<Partial<Record<IndicateurValeurField, string>>> =>
  Object.fromEntries(
    (['resultat', 'objectif'] as const).flatMap((field) => {
      const cell = cells[field];
      return cell.status === 'incomplete'
        ? [
            [
              field,
              appLabels.indicateurTotalManquant({
                champ: toFieldLabel(field),
                sousIndicateurs: cell.missingLabels,
              }),
            ],
          ]
        : [];
    })
  );

const toWarnings = (
  cells: SousIndicateurPeriodCells
): Readonly<Partial<Record<IndicateurValeurField, IndicateurValeurWarning>>> =>
  Object.fromEntries(
    (['resultat', 'objectif'] as const).flatMap((field) => {
      const cell = cells[field];
      return cell.status === 'entered' && cell.incoherentDetail !== null
        ? [
            [
              field,
              {
                message: appLabels.indicateurTotalSaisiIncoherent({
                  detailSum: cell.incoherentDetail,
                }),
                sumLabel: appLabels.indicateurTotalSaisiSomme({
                  detailSum: cell.incoherentDetail,
                }),
                revertLabel: appLabels.indicateurTotalSaisiRevenirSomme({
                  detailSum: cell.incoherentDetail,
                }),
              },
            ],
          ]
        : [];
    })
  );

const isFilled = (cell: SousIndicateurCell): boolean => cell.status !== 'empty';

const mergeCells = (
  cellsOfPeriode: readonly SousIndicateurRowCell[]
): SousIndicateurPeriodCells => ({
  resultat:
    cellsOfPeriode.map(({ resultat }) => resultat).find(isFilled) ??
    EMPTY_PERIOD_CELLS.resultat,
  objectif:
    cellsOfPeriode.map(({ objectif }) => objectif).find(isFilled) ??
    EMPTY_PERIOD_CELLS.objectif,
});

const toCellsOfPeriode = ({
  cells,
  periode,
  periodicite,
}: {
  cells: readonly SousIndicateurRowCell[];
  periode: IndicateurPeriode;
  periodicite: IndicateurPeriodicite;
}): SousIndicateurPeriodCells =>
  mergeCells(
    cells.filter(
      ({ dateValeur }) =>
        IndicateurPeriodes.key(toPeriode({ periodicite, dateValeur })) ===
        IndicateurPeriodes.key(periode)
    )
  );

const findDateOfFilledValeur = ({
  cells,
  periode,
  periodicite,
  field,
}: {
  cells: readonly SousIndicateurRowCell[];
  periode: IndicateurPeriode;
  periodicite: IndicateurPeriodicite;
  field: IndicateurValeurField;
}): string | undefined =>
  cells.find(
    (cell) =>
      hasValeur(cell[field]) &&
      IndicateurPeriodes.key(
        toPeriode({ periodicite, dateValeur: cell.dateValeur })
      ) === IndicateurPeriodes.key(periode)
  )?.dateValeur;

const toLeafCell = ({
  cells,
  indicateurId,
  isReadonly,
  emptyLabel = appLabels.indicateurValeurAbsente,
}: {
  cells: SousIndicateurPeriodCells;
  indicateurId: number;
  isReadonly: boolean;
  emptyLabel?: string;
}): PeriodeTableCell | null => {
  const resultat = toValeurOrUndefined(cells.resultat);
  const objectif = toValeurOrUndefined(cells.objectif);
  if (resultat === undefined || objectif === undefined) {
    return null;
  }
  return {
    kind: 'valeurs',
    resultat,
    objectif,
    isReadonly,
    emptyLabel,
    dataSource: String(indicateurId),
    warnings: toWarnings(cells),
    incompleteLabels: toIncompleteLabels(cells),
  };
};

const toContentCell = ({
  cells,
  isBold,
}: {
  cells: SousIndicateurPeriodCells;
  isBold: boolean;
}): PeriodeTableCell => ({
  kind: 'contenu',
  content: <SousIndicateurPeriodCell {...cells} />,
  isBold,
});

const toTotalRow = ({
  data,
  periodicite,
  isReadonly,
  saveValeur,
}: {
  data: SousIndicateursTableData;
  periodicite: IndicateurPeriodicite;
  isReadonly: boolean;
  saveValeur: SaveSousIndicateurValeur;
}): PeriodeTableRow => ({
  key: TOTAL_ROW_KEY,
  isHighlighted: true,
  title: (
    <SousIndicateurRowHeaderCell color={SOUS_INDICATEURS_TOTAL_COLOR} isBold>
      <span className="text-primary-9">
        {appLabels.indicateurSousIndicateursTotalSomme}
      </span>
    </SousIndicateurRowHeaderCell>
  ),
  cellOf: (periode) => {
    const cells = toCellsOfPeriode({
      cells: data.totalCells,
      periode,
      periodicite,
    });
    return (
      toLeafCell({ cells, indicateurId: data.rootId, isReadonly }) ??
      toContentCell({ cells, isBold: true })
    );
  },
  onSave: (periode, field, value) =>
    saveValeur({
      indicateurId: data.rootId,
      periode,
      dateValeur: findDateOfFilledValeur({
        cells: data.totalCells,
        periode,
        periodicite,
        field,
      }),
      field,
      value,
    }),
});

const toSousIndicateurRow = ({
  row,
  periodicite,
  collectiviteId,
  isReadonly,
  saveValeur,
  onRequestDetach,
  renameSousIndicateur,
  isNameFocused,
  onNameEditingEnd,
  isExpanded,
  onToggle,
  emptyLabel,
}: {
  row: SousIndicateurTableRow;
  periodicite: IndicateurPeriodicite;
  collectiviteId: number;
  isReadonly: boolean;
  saveValeur: SaveSousIndicateurValeur;
  onRequestDetach: ((target: DetachTarget) => void) | undefined;
  renameSousIndicateur: RenameSousIndicateur | undefined;
  isNameFocused: boolean;
  onNameEditingEnd: () => void;
  isExpanded: boolean;
  onToggle: () => void;
  emptyLabel: string | undefined;
}): PeriodeTableRow => {
  const hasReadonlyValeurs =
    row.isExpandable && row.acceptsOwnValeurs === false;
  return {
    key: row.rowKey,
    title: (
      <SousIndicateurRowHeaderCell
        color={row.color}
        indentationRem={row.depth * INDENTATION_REM_PER_DEPTH}
        toggle={
          row.isExpandable ? (
            <SousIndicateurExpandToggle
              label={row.label}
              isExpanded={isExpanded}
              onToggle={onToggle}
            />
          ) : (
            <span aria-hidden />
          )
        }
        actions={
          <>
            {onRequestDetach && (
              <SousIndicateurDetachButton
                label={row.label}
                onDetach={() =>
                  onRequestDetach({
                    indicateurId: row.indicateurId,
                    label: row.label,
                  })
                }
              />
            )}
            {row.isExpandable && (
              <SousIndicateurOpenLink
                label={row.label}
                href={makeCollectiviteIndicateursUrl({
                  collectiviteId,
                  indicateurView: 'perso',
                  indicateurId: row.indicateurId,
                })}
              />
            )}
          </>
        }
      >
        <SousIndicateurNameEditor
          label={row.label}
          shouldEdit={isNameFocused}
          onRename={
            renameSousIndicateur
              ? (titre) =>
                  renameSousIndicateur({
                    indicateurId: row.indicateurId,
                    titre,
                  })
              : undefined
          }
          onEditingEnd={onNameEditingEnd}
        />{' '}
        <span className="sr-only">
          {appLabels.indicateurSousIndicateurNiveau({ niveau: row.depth + 1 })}
        </span>
      </SousIndicateurRowHeaderCell>
    ),
    cellOf: (periode) => {
      const cells = toCellsOfPeriode({
        cells: row.cells,
        periode,
        periodicite,
      });
      const leafCell = hasReadonlyValeurs
        ? null
        : toLeafCell({
            cells,
            indicateurId: row.indicateurId,
            isReadonly,
            emptyLabel,
          });
      return leafCell ?? toContentCell({ cells, isBold: false });
    },
    onSave: hasReadonlyValeurs
      ? SAVE_UNAVAILABLE
      : (periode, field, value) =>
          saveValeur({
            indicateurId: row.indicateurId,
            periode,
            dateValeur: findDateOfFilledValeur({
              cells: row.cells,
              periode,
              periodicite,
              field,
            }),
            field,
            value,
          }),
  };
};

export const toSousIndicateurTable = ({
  data,
  hasTotalRow,
  visibleRows,
  periodicite,
  collectiviteId,
  isReadonly,
  saveValeur,
  requestDetachSousIndicateur,
  renameSousIndicateur,
  focusedNameIndicateurId,
  onNameEditingEnd,
  isExpanded,
  onToggle,
  emptyLabel,
}: {
  data: SousIndicateursTableData;
  hasTotalRow: boolean;
  visibleRows: readonly SousIndicateurTableRow[];
  periodicite: IndicateurPeriodicite;
  collectiviteId: number;
  isReadonly: boolean;
  saveValeur: SaveSousIndicateurValeur;
  requestDetachSousIndicateur: ((target: DetachTarget) => void) | undefined;
  renameSousIndicateur: RenameSousIndicateur | undefined;
  focusedNameIndicateurId: number | null;
  onNameEditingEnd: () => void;
  isExpanded: (rowKey: string) => boolean;
  onToggle: (rowKey: string) => void;
  emptyLabel?: string;
}): { periodes: IndicateurPeriode[]; rows: PeriodeTableRow[] } => ({
  periodes: uniqBy(
    data.columns.map(({ dateValeur }) =>
      toPeriode({ periodicite, dateValeur })
    ),
    (periode) => IndicateurPeriodes.key(periode)
  ),
  rows: [
    ...(hasTotalRow
      ? [toTotalRow({ data, periodicite, isReadonly, saveValeur })]
      : []),
    ...visibleRows.map((row) =>
      toSousIndicateurRow({
        row,
        periodicite,
        collectiviteId,
        isReadonly,
        saveValeur,
        onRequestDetach: requestDetachSousIndicateur,
        renameSousIndicateur,
        isNameFocused: row.indicateurId === focusedNameIndicateurId,
        onNameEditingEnd,
        isExpanded: isExpanded(row.rowKey),
        onToggle: () => onToggle(row.rowKey),
        emptyLabel,
      })
    ),
  ],
});

export const hasValeursOnPeriode = ({
  data,
  periode,
  periodicite,
}: {
  data: SousIndicateursTableData;
  periode: IndicateurPeriode;
  periodicite: IndicateurPeriodicite;
}): boolean =>
  data.rows.some((row) => {
    const { resultat, objectif } = toCellsOfPeriode({
      cells: row.cells,
      periode,
      periodicite,
    });
    return hasValeur(resultat) || hasValeur(objectif);
  });
