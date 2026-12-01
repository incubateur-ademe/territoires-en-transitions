'use client';

import { appLabels } from '@/app/labels/catalog';
import { Button, cn } from '@tet/ui';
import { useRef, useState } from 'react';
import { IndicateurValeurSlot } from './indicateur-valeur.slot';
import { IndicateurValeurSommeHint } from './indicateur-valeur-somme.hint';
import type { IndicateurValeurField, IndicateurValeurWarning } from './types';
import { useCellEdit } from './use-cell-edit';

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
  warnings?: Readonly<
    Partial<Record<IndicateurValeurField, IndicateurValeurWarning>>
  >;
  incompleteLabels?: Readonly<Partial<Record<IndicateurValeurField, string>>>;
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
  const [editingFields, setEditingFields] = useState<
    Record<IndicateurValeurField, boolean>
  >({ resultat: false, objectif: false });
  const rootRef = useRef<HTMLDivElement>(null);
  const setEditing = (type: IndicateurValeurField, isEditing: boolean) => {
    setEditingFields((fields) => ({ ...fields, [type]: isEditing }));
    if (!isEditing) {
      setTimeout(() => {
        if (!rootRef.current?.contains(document.activeElement)) {
          setEditingFields({ resultat: false, objectif: false });
        }
      }, 0);
    }
  };
  const isEditing = editingFields.resultat || editingFields.objectif;
  const fieldWithSommeHint = (['resultat', 'objectif'] as const).find(
    (type) =>
      editingFields[type] &&
      warnings?.[type] !== undefined &&
      (type === 'resultat' ? resultatEdit : objectifEdit).status === 'idle'
  );
  const hasIncompleteLabel =
    incompleteLabels?.resultat !== undefined ||
    incompleteLabels?.objectif !== undefined;
  const empty = resultat === null && objectif === null && !hasIncompleteLabel;
  if (empty && readonly)
    return <div className="text-center text-sm text-grey-7">{emptyLabel}</div>;
  const showAddButton = empty && !isEditing;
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
          data-test="indicateurs.valeurs.objectif.add"
          onClick={() => setEditing('objectif', true)}
        >
          {appLabels.indicateurAjouterObjectif}
        </Button>
      ) : (
        <Button
          className="whitespace-nowrap"
          size="xs"
          variant="white"
          title={appLabels.indicateurChampValeur(
            appLabels.indicateurAjouterDonnee,
            periodeLabel
          )}
          aria-label={appLabels.indicateurChampValeur(
            appLabels.indicateurAjouterDonnee,
            periodeLabel
          )}
          data-test="indicateurs.valeurs.add"
          onClick={() => {
            setEditing('resultat', true);
            setEditing('objectif', true);
          }}
        >
          {appLabels.indicateurAjouterDonnee}
        </Button>
      )}
    </div>
  ) : null;
  const visibleTypes = (['resultat', 'objectif'] as const).filter((type) => {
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
        data-test="indicateurs.valeurs.slots"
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
                shouldFocus={type === 'resultat' || !editingFields.resultat}
                incompleteLabel={incompleteLabels?.[type]}
                isEditing={editingFields[type]}
                onEditingChange={(isEditing) => setEditing(type, isEditing)}
                edit={type === 'resultat' ? resultatEdit : objectifEdit}
              />
            </div>
          );
        })}
      </div>
      {fieldWithSommeHint && warnings?.[fieldWithSommeHint] && (
        <IndicateurValeurSommeHint
          warning={warnings[fieldWithSommeHint]}
          onUse={() => {
            (fieldWithSommeHint === 'resultat'
              ? resultatEdit
              : objectifEdit
            ).cancel();
            setEditing(fieldWithSommeHint, false);
            void onSave(fieldWithSommeHint, null);
          }}
        />
      )}
    </div>
  );
};
