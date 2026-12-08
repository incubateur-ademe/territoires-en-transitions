'use client';

import { appLabels } from '@/app/labels/catalog';
import { Button, cn, Icon } from '@tet/ui';
import { useRef, useState } from 'react';
import { IndicateurValeurSlot } from './indicateur-valeur.slot';
import { IndicateurValeurSommeHint } from './indicateur-valeur-somme.hint';
import {
  INDICATEUR_VALEUR_FIELDS,
  type IndicateurValeurField,
  type IndicateurValeurIncompleteLabels,
  type IndicateurValeurWarnings,
} from './types';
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
  emptyLabel = appLabels.indicateurValeurAbsente,
  warnings,
  incompleteLabels,
  onSave,
}: {
  periodeLabel: string;
  resultat: number | null;
  objectif: number | null;
  readonly?: boolean;
  isFuture: boolean;
  emptyLabel?: string;
  warnings?: IndicateurValeurWarnings;
  incompleteLabels?: IndicateurValeurIncompleteLabels;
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
  const editOf = (type: IndicateurValeurField) =>
    type === 'resultat' ? resultatEdit : objectifEdit;
  const hasSommeHint = (type: IndicateurValeurField) =>
    editingFields[type] &&
    warnings?.[type] !== undefined &&
    editOf(type).status === 'idle';
  const fieldWithSommeHint = INDICATEUR_VALEUR_FIELDS.find(hasSommeHint);
  const revertToDetailSum = (type: IndicateurValeurField) => {
    editOf(type).cancel();
    closeField(type);
    void onSave(type, null);
  };
  const hasIncompleteLabel =
    incompleteLabels?.resultat !== undefined ||
    incompleteLabels?.objectif !== undefined;
  const empty = resultat === null && objectif === null && !hasIncompleteLabel;
  if (empty && readonly)
    return <div className="text-center text-sm text-grey-7">{emptyLabel}</div>;
  const showAddButton = empty && !isEditing;
  const addDonneeLabel = appLabels.indicateurChampValeur(
    appLabels.indicateurAjouterDonnee,
    periodeLabel
  );
  const addButton = showAddButton ? (
    <div className="absolute inset-0 flex items-center justify-center gap-1">
      {isFuture ? (
        <Button
          className="whitespace-nowrap"
          size="xs"
          variant="white"
          title={appLabels.indicateurChampValeur(
            appLabels.indicateurAjouterObjectif,
            periodeLabel
          )}
          aria-label={appLabels.indicateurChampValeur(
            appLabels.indicateurAjouterObjectif,
            periodeLabel
          )}
          onClick={() => openField('objectif')}
        >
          {appLabels.indicateurAjouterObjectif}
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
  const visibleTypes = INDICATEUR_VALEUR_FIELDS.filter((type) => {
    const value = type === 'resultat' ? resultat : objectif;
    const isReadonly = readonly || (isFuture && type === 'resultat');
    return !(
      isReadonly &&
      value === null &&
      incompleteLabels?.[type] === undefined
    );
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
                warning={warnings?.[type]}
                incompleteLabel={incompleteLabels?.[type]}
                shouldFocus={fieldStates[type] === 'focused'}
                onInputFocus={() => markFocused(type)}
                onInputBlur={(nextFocused) =>
                  settleSiblingOnBlur(type, nextFocused)
                }
                isEditing={editingFields[type]}
                onEditingChange={(isEditing) =>
                  isEditing ? openField(type) : closeField(type)
                }
                edit={editOf(type)}
              />
            </div>
          );
        })}
      </div>
      {fieldWithSommeHint && warnings?.[fieldWithSommeHint] && (
        <IndicateurValeurSommeHint
          warning={warnings[fieldWithSommeHint]}
          onUse={() => revertToDetailSum(fieldWithSommeHint)}
        />
      )}
    </div>
  );
};
