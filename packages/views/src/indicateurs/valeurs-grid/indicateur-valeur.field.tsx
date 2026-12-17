'use client';

import { viewsLabels } from '../../labels/catalog';
import { cn, Input } from '@tet/ui';
import { capitalize } from '@tet/ui/labels/plural';
import { ComponentProps, FocusEventHandler, ReactNode } from 'react';
import { IndicateurValeurTypeBadge } from './indicateur-valeur-type.badge';
import type { IndicateurValeurField } from './types';
import type { CellEdit } from './use-cell-edit';

export const getIndicateurValeurFieldLabel = (
  type: IndicateurValeurField,
  periodeLabel?: string
): string => {
  const label = capitalize(
    type === 'resultat'
      ? viewsLabels.indicateurResultat()
      : viewsLabels.indicateurObjectif()
  );
  return periodeLabel === undefined
    ? label
    : viewsLabels.indicateurChampValeur(label, periodeLabel);
};

export const IndicateurValeurContent = ({
  type,
  children,
  className,
}: {
  type: IndicateurValeurField;
  children: ReactNode;
  className?: string;
}) => (
  <span className={cn('inline-flex items-center gap-2', className)}>
    <IndicateurValeurTypeBadge indicateurValeurType={type} />
    {children}
  </span>
);

type InputProps = {
  type: IndicateurValeurField;
  edit: CellEdit;
  periodeLabel?: string;
  isRequired?: boolean;
  shouldFocus?: boolean;
  onFocus?: () => void;
  /** PCAET keeps its formatted numeric input; text preserves annual input precision. */
  inputType?: 'number' | 'text';
  displaySize?: Extract<
    ComponentProps<typeof Input>,
    { type: 'number' }
  >['displaySize'];
  containerClassname?: string;
  className?: string;
  onCommit: () => void;
  onCancel: () => void;
  onBlur?: FocusEventHandler<HTMLInputElement>;
};

/** Keyboard and numeric draft UI shared by floating and inline editors. */
export const IndicateurValeurInput = ({
  type,
  edit,
  periodeLabel,
  isRequired,
  shouldFocus = true,
  onFocus,
  inputType = 'number',
  displaySize,
  containerClassname = 'grow border-none',
  className,
  onCommit,
  onCancel,
  onBlur,
}: InputProps) => (
  <Input
    {...(inputType === 'number'
      ? ({ type: 'number', numType: 'float' } as const)
      : ({ type: 'text' } as const))}
    inputMode="decimal"
    autoFocus={shouldFocus}
    displaySize={displaySize}
    containerClassname={containerClassname}
    className={className}
    aria-label={getIndicateurValeurFieldLabel(type, periodeLabel)}
    aria-invalid={edit.status === 'error'}
    aria-busy={edit.status === 'saving'}
    aria-required={isRequired}
    value={edit.text}
    onFocus={(event) => {
      event.currentTarget.select();
      onFocus?.();
    }}
    onChange={(event) => edit.onChange(event.currentTarget.value)}
    onBlur={onBlur}
    onKeyDown={(event) => {
      if (event.key === 'Enter') {
        if (event.nativeEvent.isComposing) return;
        event.preventDefault();
        onCommit();
      } else if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        edit.cancel();
        onCancel();
      }
    }}
  />
);
