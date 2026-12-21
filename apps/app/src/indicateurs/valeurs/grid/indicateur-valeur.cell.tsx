'use client';

import { appLabels } from '@/app/labels/catalog';
import { toLocaleFixed } from '@/app/utils/to-locale-fixed';
import { CellContext } from '@tanstack/react-table';
import { IndicateurPeriode, IndicateurPeriodes } from '@tet/domain/indicateurs';
import { cn, TableCell, VisibleWhen } from '@tet/ui';
import { memo, ReactNode, useCallback, useId } from 'react';
import {
  activateGridStop,
  findAdjacentGridStop,
} from './grid-keyboard-navigation';
import { IndicateurValeurRequiseMarker } from './indicateur-valeur-requise.marker';
import {
  IndicateurValeurContent,
  IndicateurValeurInput,
} from './indicateur-valeur.field';
import { parseCellNumber } from './parse-cell-number';
import { SaveAck } from './save-ack';
import { IndicateurTableRow, IndicateurValeurField } from './types';
import { useCellEdit } from './use-cell-edit';
import { getTableMeta, IndicateurValeursTableFeatures } from './utils';

type IndicateurValeurCellProps = {
  cell: CellContext<
    IndicateurValeursTableFeatures,
    IndicateurTableRow,
    unknown
  >;
  indicateurValeurType: IndicateurValeurField;
  periode: IndicateurPeriode | null;
  isReadonly?: boolean;
  isRequired: boolean;
};

export const IndicateurValeurCell = memo(
  ({
    cell,
    indicateurValeurType,
    periode,
    isReadonly = false,
    isRequired,
  }: IndicateurValeurCellProps): ReactNode => {
    const { indicateurId, indicateurValeurs, isApplicable } = cell.row.original;

    const periodeKey =
      periode === null ? null : IndicateurPeriodes.key(periode);
    const indicateurValeur =
      periode === null
        ? undefined
        : indicateurValeurs.find(
            (valeur) =>
              valeur.periodicite === periode.periodicite &&
              // Les dates historiques ne sont pas toutes au premier jour de la période.
              IndicateurPeriodes.key(
                IndicateurPeriodes.containing(
                  valeur.periodicite,
                  valeur.dateValeur
                )
              ) === periodeKey
          );

    const currentValue = indicateurValeur?.[indicateurValeurType] ?? null;
    const updateIndicateurValeurs = getTableMeta(
      cell.table
    ).updateIndicateurValeurs;

    const persist = useCallback(
      (value: number | null) => {
        if (isReadonly || periode === null) return Promise.resolve(false);
        return updateIndicateurValeurs({
          indicateurId,
          periode,
          field: indicateurValeurType,
          value,
        });
      },
      [
        updateIndicateurValeurs,
        indicateurId,
        periode,
        indicateurValeurType,
        isReadonly,
      ]
    );

    const edit = useCellEdit({
      currentValue,
      onSave: persist,
    });

    // L'éditeur est rendu en portail : il retrouve sa cellule par cette clé.
    const cellKey = useId();

    // Chaque sous-colonne se referme à droite : sans quoi le résultat et
    // l'objectif d'une même période, comme la référence qui n'a qu'un
    // résultat, se touchaient sans séparateur.
    const cellClassName =
      'relative border-b border-r border-grey-3 whitespace-nowrap';
    const displayedValue = parseCellNumber(edit.text);
    const { displayFractionDigits } = getTableMeta(cell.table);
    const displayedText =
      displayFractionDigits === undefined || displayedValue === null
        ? edit.text
        : toLocaleFixed(displayedValue, displayFractionDigits);

    if (!isApplicable) {
      return (
        <TableCell
          data-field={indicateurValeurType}
          tabIndex={-1}
          className={cn(cellClassName, 'bg-grey-1 text-grey-6')}
          canEdit={false}
        >
          <IndicateurValeurContent
            type={indicateurValeurType}
            className="text-sm"
          >
            {appLabels.pcaetDiagnosticValeurNonApplicable}
          </IndicateurValeurContent>
        </TableCell>
      );
    }

    return (
      <TableCell
        data-field={indicateurValeurType}
        data-cell-key={cellKey}
        tabIndex={-1}
        className={cellClassName}
        aria-invalid={edit.status === 'error'}
        canEdit={!isReadonly && periode !== null}
        edit={{
          onClose: edit.save,
          renderOnEdit: ({ openState }) => (
            <IndicateurValeurInput
              type={indicateurValeurType}
              edit={edit}
              isRequired={isRequired}
              onCommit={() => openState.setIsOpen(false)}
              onCancel={() => openState.setIsOpen(false)}
              onTab={async (direction) => {
                // Une saisie invalide ou refusée garde l'éditeur ouvert.
                if (!(await edit.save())) return;
                await openState.setIsOpen(false);
                // Le focus revient d'abord à la cellule, au démontage de
                // l'éditeur : on ne part qu'ensuite.
                requestAnimationFrame(() => {
                  const td = document.querySelector<HTMLElement>(
                    `td[data-cell-key="${cellKey}"]`
                  );
                  const stop = td && findAdjacentGridStop(td, direction);
                  if (stop) activateGridStop(stop);
                });
              }}
            />
          ),
        }}
      >
        {edit.status === 'saved' ? <SaveAck /> : null}
        <div className="flex flex-col ">
          <IndicateurValeurContent type={indicateurValeurType}>
            {displayedText}
            <VisibleWhen condition={isRequired && displayedValue === null}>
              <IndicateurValeurRequiseMarker />
            </VisibleWhen>
          </IndicateurValeurContent>
        </div>
      </TableCell>
    );
  }
);

IndicateurValeurCell.displayName = 'IndicateurValeurCell';
