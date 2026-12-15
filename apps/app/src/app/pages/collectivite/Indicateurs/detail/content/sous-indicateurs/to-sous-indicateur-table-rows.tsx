import { makeCollectiviteIndicateursUrl } from '@/app/app/paths';
import type { RenameSousIndicateur } from '@/app/indicateurs/sous-indicateurs/data/use-rename-sous-indicateur';
import { SOUS_INDICATEURS_TOTAL_COLOR } from '@/app/indicateurs/sous-indicateurs/sous-indicateurs-colors';
import {
  countDescendantRows,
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
import { toIncoherentDetailWarning } from '@/app/indicateurs/sous-indicateurs/to-incoherent-detail-warning';
import {
  INDICATEUR_VALEUR_FIELDS,
  type IndicateurValeurField,
  type IndicateurValeurIncompleteLabels,
  type IndicateurValeurWarnings,
} from '@/app/indicateurs/valeurs/grid/types';
import { appLabels } from '@/app/labels/catalog';
import {
  IndicateurPeriodes,
  type IndicateurPeriode,
  type IndicateurPeriodicite,
} from '@tet/domain/indicateurs';
import { uniqBy } from 'es-toolkit';
import { SousIndicateurDeleteButton } from './sous-indicateur-delete.button';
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

export type DeleteTarget = DetachTarget & Readonly<{ enfantsCount: number }>;

const INDENTATION_REM_PER_DEPTH = 1.5;

const EMPTY_PERIOD_CELLS: SousIndicateurPeriodCells = {
  resultat: { status: 'empty' },
  objectif: { status: 'empty' },
};

const TOTAL_ROW_KEY = 'total';

export const SAVE_UNAVAILABLE = (): Promise<boolean> => Promise.resolve(false);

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
): IndicateurValeurIncompleteLabels =>
  Object.fromEntries(
    INDICATEUR_VALEUR_FIELDS.flatMap((field) => {
      const cell = cells[field];
      if (cell.status !== 'incomplete') return [];
      return [
        [
          field,
          appLabels.indicateurTotalManquant({
            champ: toFieldLabel(field),
            sousIndicateurs: cell.missingLabels,
          }),
        ],
      ];
    })
  );

export type DetailWarning = 'none' | 'with-revert' | 'without-revert';

const toWarnings = ({
  cells,
  detailWarning,
}: {
  cells: SousIndicateurPeriodCells;
  detailWarning: DetailWarning;
}): IndicateurValeurWarnings =>
  Object.fromEntries(
    INDICATEUR_VALEUR_FIELDS.flatMap((field) => {
      const cell = cells[field];
      if (
        detailWarning === 'none' ||
        cell.status !== 'entered' ||
        cell.incoherentDetail === null
      ) {
        return [];
      }
      return [
        [
          field,
          toIncoherentDetailWarning({
            detailSum: cell.incoherentDetail.sum,
            canRevert: detailWarning === 'with-revert',
          }),
        ],
      ];
    })
  );

const isFilled = (cell: SousIndicateurCell): boolean => cell.status !== 'empty';

const isEntered = (cell: SousIndicateurCell): boolean =>
  cell.status === 'entered';

const pickCellOfPeriode = ({
  cells,
  fallback,
}: {
  cells: readonly SousIndicateurCell[];
  fallback: SousIndicateurCell;
}): SousIndicateurCell =>
  cells.find(isEntered) ?? cells.find(isFilled) ?? fallback;

const mergeCells = (
  cellsOfPeriode: readonly SousIndicateurRowCell[]
): SousIndicateurPeriodCells => ({
  resultat: pickCellOfPeriode({
    cells: cellsOfPeriode.map(({ resultat }) => resultat),
    fallback: EMPTY_PERIOD_CELLS.resultat,
  }),
  objectif: pickCellOfPeriode({
    cells: cellsOfPeriode.map(({ objectif }) => objectif),
    fallback: EMPTY_PERIOD_CELLS.objectif,
  }),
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
}): string | undefined => {
  const cellsOfPeriode = cells.filter(
    ({ dateValeur }) =>
      IndicateurPeriodes.key(toPeriode({ periodicite, dateValeur })) ===
      IndicateurPeriodes.key(periode)
  );
  const enteredCell = cellsOfPeriode.find(
    (cell) => cell[field].status === 'entered'
  );
  const filledCell = cellsOfPeriode.find((cell) => hasValeur(cell[field]));
  return (enteredCell ?? filledCell)?.dateValeur;
};

const toLeafCell = ({
  cells,
  indicateurId,
  isReadonly,
  detailWarning,
  emptyLabel = appLabels.indicateurValeurAbsente,
}: {
  cells: SousIndicateurPeriodCells;
  indicateurId: number;
  isReadonly: boolean;
  detailWarning: DetailWarning;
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
    warnings: toWarnings({ cells, detailWarning }),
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

export type TotalRowParams = Readonly<{
  data: SousIndicateursTableData;
  periodicite: IndicateurPeriodicite;
  isReadonly: boolean;
  detailWarning: DetailWarning;
  saveValeur: SaveSousIndicateurValeur;
}>;

export const toTotalRowAccessors = ({
  data,
  periodicite,
  isReadonly,
  detailWarning,
  saveValeur,
}: TotalRowParams): Pick<PeriodeTableRow, 'cellOf' | 'onSave'> => ({
  cellOf: (periode) => {
    const cells = toCellsOfPeriode({
      cells: data.totalCells,
      periode,
      periodicite,
    });
    return (
      toLeafCell({
        cells,
        indicateurId: data.rootId,
        isReadonly,
        detailWarning,
      }) ?? toContentCell({ cells, isBold: true })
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

const toTotalRow = (params: TotalRowParams): PeriodeTableRow => ({
  key: TOTAL_ROW_KEY,
  isHighlighted: true,
  title: (
    <SousIndicateurRowHeaderCell color={SOUS_INDICATEURS_TOTAL_COLOR} isBold>
      <span className="text-primary-9">
        {appLabels.indicateurSousIndicateursTotalDonneesCollectivite}
      </span>
    </SousIndicateurRowHeaderCell>
  ),
  ...toTotalRowAccessors(params),
});

const toSousIndicateurRow = ({
  row,
  periodicite,
  collectiviteId,
  isReadonly,
  detailWarning,
  saveValeur,
  onRequestDetach,
  onRequestDelete,
  enfantsCount,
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
  detailWarning: DetailWarning;
  saveValeur: SaveSousIndicateurValeur;
  onRequestDetach: ((target: DetachTarget) => void) | undefined;
  onRequestDelete: ((target: DeleteTarget) => void) | undefined;
  enfantsCount: number;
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
            <SousIndicateurOpenLink
              label={row.label}
              href={makeCollectiviteIndicateursUrl({
                collectiviteId,
                indicateurView: 'perso',
                indicateurId: row.indicateurId,
              })}
            />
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
            {onRequestDelete && (
              <SousIndicateurDeleteButton
                label={row.label}
                onDelete={() =>
                  onRequestDelete({
                    indicateurId: row.indicateurId,
                    label: row.label,
                    enfantsCount,
                  })
                }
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
            detailWarning,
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
  detailWarning,
  visibleRows,
  periodicite,
  collectiviteId,
  isReadonly,
  saveValeur,
  requestDetachSousIndicateur,
  requestDeleteSousIndicateur,
  renameSousIndicateur,
  focusedNameIndicateurId,
  onNameEditingEnd,
  isExpanded,
  onToggle,
  emptyLabel,
}: {
  data: SousIndicateursTableData;
  hasTotalRow: boolean;
  detailWarning: DetailWarning;
  visibleRows: readonly SousIndicateurTableRow[];
  periodicite: IndicateurPeriodicite;
  collectiviteId: number;
  isReadonly: boolean;
  saveValeur: SaveSousIndicateurValeur;
  requestDetachSousIndicateur: ((target: DetachTarget) => void) | undefined;
  requestDeleteSousIndicateur: ((target: DeleteTarget) => void) | undefined;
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
      ? [
          toTotalRow({
            data,
            periodicite,
            isReadonly,
            detailWarning,
            saveValeur,
          }),
        ]
      : []),
    ...visibleRows.map((row) =>
      toSousIndicateurRow({
        row,
        periodicite,
        collectiviteId,
        isReadonly,
        detailWarning,
        saveValeur,
        onRequestDetach: requestDetachSousIndicateur,
        onRequestDelete: requestDeleteSousIndicateur,
        enfantsCount: countDescendantRows({
          rows: data.rows,
          rowKey: row.rowKey,
        }),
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
}): boolean => {
  const total = toCellsOfPeriode({
    cells: data.totalCells,
    periode,
    periodicite,
  });
  const hasEnteredTotal =
    total.resultat.status === 'entered' || total.objectif.status === 'entered';
  return (
    hasEnteredTotal ||
    data.rows.some((row) => {
      const { resultat, objectif } = toCellsOfPeriode({
        cells: row.cells,
        periode,
        periodicite,
      });
      return hasValeur(resultat) || hasValeur(objectif);
    })
  );
};
