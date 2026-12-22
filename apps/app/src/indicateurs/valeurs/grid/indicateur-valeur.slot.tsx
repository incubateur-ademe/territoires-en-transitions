'use client';

import { RiAddLine, RiAlertFill, RiInformationFill } from '@remixicon/react';
import { appLabels } from '@/app/labels/catalog';
import { Button, cn, Field, FieldMessage, Icon, Tooltip } from '@tet/ui';
import { type ReactNode, useEffect, useRef } from 'react';
import type { IndicateurValeurField, IndicateurValeurWarning } from './types';
import {
  getIndicateurValeurFieldLabel,
  IndicateurValeurContent,
  IndicateurValeurInput,
} from './indicateur-valeur.field';
import { IndicateurValeurTypeBadge } from './indicateur-valeur-type.badge';
import type { CellEdit } from './use-cell-edit';

const numberFormat = new Intl.NumberFormat('fr', { maximumFractionDigits: 20 });

const StatusIndicator = ({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) => (
  <Tooltip label={label}>
    <span>
      {children}
      <span className="sr-only">{label}</span>
    </span>
  </Tooltip>
);

const IncompleteIndicator = ({ label }: { label: string }) => (
  <StatusIndicator label={label}>
    <Icon
      icon={<RiInformationFill />}
      size="sm"
      className="text-info-1"
      aria-hidden
    />
  </StatusIndicator>
);

const WarningIndicator = ({ label }: { label: string }) => (
  <StatusIndicator label={label}>
    <Icon
      icon={<RiAlertFill />}
      size="sm"
      className="text-warning-1"
      aria-hidden
    />
  </StatusIndicator>
);

type Props = {
  type: IndicateurValeurField;
  periodeLabel: string;
  value: number | null;
  readonly?: boolean;
  warning?: IndicateurValeurWarning;
  incompleteLabel?: string;
  shouldFocus: boolean;
  onInputFocus: () => void;
  onInputBlur: (nextFocused: EventTarget | null) => void;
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
  incompleteLabel,
  shouldFocus,
  onInputFocus,
  onInputBlur,
  isEditing,
  onEditingChange,
  edit,
}: Props) => {
  const canceled = useRef(false);
  const editingSession = useRef(0);
  useEffect(() => {
    // The empty-cell button can reopen this mounted slot without clicking its button.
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
    <IncompleteIndicator label={incompleteLabel} />
  ) : null;
  const hasOnlyIncompleteIndicator =
    value === null && incompleteIndicator !== null;
  const content =
    value === null ? null : (
      <IndicateurValeurContent type={type} className="gap-1 text-base">
        {numberFormat.format(value)}
        {warning && <WarningIndicator label={warning.message} />}
      </IndicateurValeurContent>
    );
  if (readonly) {
    const readonlyContent = hasOnlyIncompleteIndicator ? (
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
            'h-8 min-w-full justify-center font-normal !border-transparent whitespace-nowrap',
            isEditing && 'invisible'
          )}
          title={fieldLabel}
          aria-label={fieldLabel}
          onClick={() => onEditingChange(true)}
        >
          {value === null ? (
            <IndicateurValeurContent type={type} className="gap-1 text-base">
              {incompleteIndicator ?? <Icon icon={<RiAddLine />} size="xs" />}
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
            <div className="flex h-full items-center gap-1">
              <IndicateurValeurTypeBadge indicateurValeurType={type} />
              <IndicateurValeurInput
                type={type}
                shouldFocus={shouldFocus}
                onFocus={onInputFocus}
                periodeLabel={periodeLabel}
                edit={edit}
                inputType="text"
                containerClassname="h-8 min-w-0 flex-1"
                className="min-w-0 w-full text-center"
                displaySize="sm"
                onBlur={(event) => {
                  onInputBlur(event.relatedTarget);
                  void save();
                }}
                onCommit={() => void save()}
                onCancel={close}
              />
            </div>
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
