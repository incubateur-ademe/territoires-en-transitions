'use client';

import { viewsLabels } from '../../labels/catalog';
import { Button, cn, Icon } from '@tet/ui';
import { useRef, useState } from 'react';
import { IndicateurValeurSlot } from './indicateur-valeur.slot';
import type { IndicateurValeurField } from './types';
import { useCellEdit } from './use-cell-edit';

type FieldState = 'closed' | 'focused' | 'awaiting-focus';

const ALL_CLOSED: Record<IndicateurValeurField, FieldState> = {
  resultat: 'closed',
  objectif: 'closed',
};

export const IndicateurValeursCombinedCell = ({
  periodeLabel,
  resultat,
  objectif,
  readonly,
  isFuture,
  emptyLabel = viewsLabels.indicateurValeurAbsente,
  onSave,
}: {
  periodeLabel: string;
  resultat: number | null;
  objectif: number | null;
  readonly?: boolean;
  isFuture: boolean;
  emptyLabel?: string;
  onSave: (
    type: IndicateurValeurField,
    value: number | null
  ) => Promise<boolean>;
}) => {
  const resultatEdit = useCellEdit({
    currentValue: resultat,
    onSave: (value) => onSave('resultat', value),
  });
  const objectifEdit = useCellEdit({
    currentValue: objectif,
    onSave: (value) => onSave('objectif', value),
  });
  const [fieldStates, setFieldStates] =
    useState<Record<IndicateurValeurField, FieldState>>(ALL_CLOSED);
  const editingFields = {
    resultat: fieldStates.resultat !== 'closed',
    objectif: fieldStates.objectif !== 'closed',
  };
  const openField = (type: IndicateurValeurField) =>
    setFieldStates((states) => ({ ...states, [type]: 'focused' }));
  const openBoth = () =>
    setFieldStates({ resultat: 'focused', objectif: 'awaiting-focus' });
  const markFocused = (type: IndicateurValeurField) =>
    setFieldStates((states) =>
      states[type] === 'awaiting-focus'
        ? { ...states, [type]: 'focused' }
        : states
    );
  const closeField = (type: IndicateurValeurField) =>
    setFieldStates((states) => ({
      resultat:
        type === 'resultat' || states.resultat === 'awaiting-focus'
          ? 'closed'
          : states.resultat,
      objectif:
        type === 'objectif' || states.objectif === 'awaiting-focus'
          ? 'closed'
          : states.objectif,
    }));
  const rootRef = useRef<HTMLDivElement>(null);
  const settleSiblingOnBlur = (
    type: IndicateurValeurField,
    nextFocused: EventTarget | null
  ) => {
    const isFocusStayingInCell =
      nextFocused instanceof Node && rootRef.current?.contains(nextFocused);
    const sibling = type === 'resultat' ? 'objectif' : 'resultat';
    setFieldStates((states) =>
      states[sibling] === 'awaiting-focus'
        ? { ...states, [sibling]: isFocusStayingInCell ? 'focused' : 'closed' }
        : states
    );
  };
  const isEditing = editingFields.resultat || editingFields.objectif;
  const empty = resultat === null && objectif === null;
  if (empty && readonly)
    return <div className="text-center text-sm text-grey-7">{emptyLabel}</div>;
  const showAddButton = empty && !isEditing;
  const addDonneeLabel = viewsLabels.indicateurChampValeur(
    viewsLabels.indicateurAjouterDonnee,
    periodeLabel
  );
  const addButton = showAddButton ? (
    <div className="absolute inset-0 flex items-center justify-center gap-1">
      {isFuture ? (
        <Button
          className="whitespace-nowrap"
          size="xs"
          variant="white"
          title={viewsLabels.indicateurChampValeur(
            viewsLabels.indicateurAjouterObjectif,
            periodeLabel
          )}
          aria-label={viewsLabels.indicateurChampValeur(
            viewsLabels.indicateurAjouterObjectif,
            periodeLabel
          )}
          onClick={() => openField('objectif')}
        >
          {viewsLabels.indicateurAjouterObjectif}
        </Button>
      ) : (
        <Button
          className="h-10 w-full justify-center whitespace-nowrap border-transparent"
          size="xs"
          variant="white"
          title={addDonneeLabel}
          onClick={openBoth}
        >
          <Icon icon="add-line" size="xs" aria-hidden />
          <span className="sr-only">{addDonneeLabel}</span>
        </Button>
      )}
    </div>
  ) : null;
  const visibleTypes = (['resultat', 'objectif'] as const).filter((type) => {
    const value = type === 'resultat' ? resultat : objectif;
    const isReadonly = readonly || (isFuture && type === 'resultat');
    return !(isReadonly && value === null);
  });
  return (
    <div ref={rootRef} className="relative">
      {addButton}
      {/* Reserve the slots' dimensions even when only the add button is shown. */}
      <div
        className={cn(
          'grid min-w-max grid-cols-2 items-center divide-x divide-grey-3',
          showAddButton && 'invisible'
        )}
      >
        {visibleTypes.map((type) => {
          const value = type === 'resultat' ? resultat : objectif;
          const isReadonly = readonly || (isFuture && type === 'resultat');
          return (
            <div
              key={type}
              className={cn(
                'flex min-w-0 items-center justify-center gap-1 px-1',
                // Reserve the same half for each type, even with unequal values.
                visibleTypes.length === 1
                  ? 'col-span-2'
                  : type === 'objectif' && 'col-start-2'
              )}
            >
              <IndicateurValeurSlot
                type={type}
                periodeLabel={periodeLabel}
                value={value}
                readonly={isReadonly}
                shouldFocus={fieldStates[type] === 'focused'}
                onInputFocus={() => markFocused(type)}
                onInputBlur={(nextFocused) =>
                  settleSiblingOnBlur(type, nextFocused)
                }
                isEditing={editingFields[type]}
                onEditingChange={(isEditing) =>
                  isEditing ? openField(type) : closeField(type)
                }
                edit={type === 'resultat' ? resultatEdit : objectifEdit}
              />
            </div>
          );
        })}
      </div>
    </div>
  );
};
