'use client';

import { appLabels } from '@/app/labels/catalog';
import { Button, cn, Field, FieldMessage, Icon, Tooltip } from '@tet/ui';
import { useEffect, useRef } from 'react';
import type { IndicateurValeurField, IndicateurValeurWarning } from './types';
import {
  getIndicateurValeurFieldLabel,
  IndicateurValeurContent,
  IndicateurValeurInput,
} from './indicateur-valeur.field';
import type { CellEdit } from './use-cell-edit';

const numberFormat = new Intl.NumberFormat('fr', { maximumFractionDigits: 20 });

type Props = {
  type: IndicateurValeurField;
  periodeLabel: string;
  value: number | null;
  readonly?: boolean;
  warning?: IndicateurValeurWarning;
  shouldFocus?: boolean;
  incompleteLabel?: string;
  isEditing: boolean;
  onEditingChange: (isEditing: boolean) => void;
  edit: CellEdit;
};

/** One result/objective slot; failed writes keep the draft open. */
export const IndicateurValeurSlot = ({
  type,
  periodeLabel,
  value,
  readonly,
  warning,
  shouldFocus,
  incompleteLabel,
  isEditing,
  onEditingChange,
  edit,
}: Props) => {
  const canceled = useRef(false);
  const editingSession = useRef(0);
  useEffect(() => {
    // The empty-cell menu can reopen this mounted slot without clicking its button.
    if (isEditing) canceled.current = false;
  }, [isEditing]);
  const fieldLabel = getIndicateurValeurFieldLabel(type, periodeLabel);
  const close = () => {
    canceled.current = true;
    editingSession.current += 1;
    onEditingChange(false);
  };
  const save = async () => {
    const session = editingSession.current;
    if (
      !canceled.current &&
      (await edit.save()) &&
      session === editingSession.current
    ) {
      close();
    }
  };

  const incompleteIndicator = incompleteLabel ? (
    <Tooltip label={incompleteLabel}>
      <span>
        <Icon
          icon="information-fill"
          size="sm"
          className="text-info-1"
          aria-hidden
        />
        <span className="sr-only">{incompleteLabel}</span>
      </span>
    </Tooltip>
  ) : null;
  const content =
    value === null ? null : (
      <IndicateurValeurContent type={type} className="gap-1 text-base">
        {numberFormat.format(value)}
        {warning && (
          <Tooltip label={warning.message}>
            <span>
              <Icon
                icon="alert-fill"
                size="sm"
                className="text-warning-1"
                aria-hidden
              />
              <span className="sr-only">{warning.message}</span>
            </span>
          </Tooltip>
        )}
      </IndicateurValeurContent>
    );
  if (readonly) {
    const readonlyContent =
      value === null && incompleteIndicator ? (
        <IndicateurValeurContent type={type} className="gap-1 text-base">
          {incompleteIndicator}
        </IndicateurValeurContent>
      ) : (
        content
      );
    return readonlyContent === null ? null : (
      <span className="inline-flex items-center gap-1" aria-label={fieldLabel}>
        {readonlyContent}
      </span>
    );
  }
  return (
    <div className="min-w-24">
      <div className="relative">
        {/* Keep the displayed value's dimensions while the input overlays it. */}
        <Button
          size="xs"
          variant="white"
          className={cn(
            'h-10 min-w-full justify-center font-normal !border-transparent whitespace-nowrap',
            isEditing && 'invisible'
          )}
          title={fieldLabel}
          aria-label={fieldLabel}
          data-test={`indicateurs.valeurs.${type}.edit`}
          onClick={() => onEditingChange(true)}
        >
          {value === null ? (
            <IndicateurValeurContent type={type} className="gap-1 text-base">
              {incompleteIndicator ? (
                incompleteIndicator
              ) : (
                <Icon icon="add-line" size="xs" />
              )}
              <span className="sr-only">
                {type === 'resultat'
                  ? appLabels.indicateurAjouterResultat
                  : appLabels.indicateurAjouterObjectif}
              </span>
            </IndicateurValeurContent>
          ) : (
            content
          )}
        </Button>
        {isEditing && (
          <Field className="absolute inset-0">
            <IndicateurValeurInput
              type={type}
              shouldFocus={shouldFocus}
              periodeLabel={periodeLabel}
              edit={edit}
              inputType="text"
              containerClassname="h-10"
              className="min-w-0 w-full text-center"
              displaySize="sm"
              onBlur={() => void save()}
              onCommit={() => void save()}
              onCancel={close}
              data-test={`indicateurs.valeurs.${type}.input`}
            />
          </Field>
        )}
      </div>
      {isEditing && edit.error && (
        <FieldMessage
          state="error"
          message={
            edit.error === 'invalid'
              ? appLabels.champValeurInvalideErreur
              : appLabels.mutationError
          }
        />
      )}
    </div>
  );
};
