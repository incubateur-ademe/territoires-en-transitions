'use client';

import { appLabels } from '@/app/labels/catalog';
import { cn, Input } from '@tet/ui';
import { capitalize } from '@tet/ui/labels/plural';
import {
  ComponentProps,
  FocusEventHandler,
  ReactNode,
  useEffect,
  useRef,
} from 'react';
import {
  GridTabDirection,
  toGridTabDirection,
} from './grid-keyboard-navigation';
import { IndicateurValeurTypeBadge } from './indicateur-valeur-type.badge';
import { stepCellNumber } from './parse-cell-number';
import type { IndicateurValeurField } from './types';
import type { CellEdit } from './use-cell-edit';

export const getIndicateurValeurFieldLabel = (
  type: IndicateurValeurField,
  periodeLabel?: string
): string => {
  const label = capitalize(
    type === 'resultat'
      ? appLabels.indicateurResultat()
      : appLabels.indicateurObjectif()
  );
  return periodeLabel === undefined
    ? label
    : appLabels.indicateurChampValeur(label, periodeLabel);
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
  /** Sans lui, Tab garde son comportement natif. */
  onTab?: (direction: GridTabDirection) => void;
  onBlur?: FocusEventHandler<HTMLInputElement>;
};

/**
 * L'`autoFocus` ne déclenche pas `onFocus` : sans cette sélection, le curseur
 * restait au début et la saisie s'ajoutait devant l'ancienne valeur. Elle
 * attend que `react-number-format` ait placé son curseur, sans quoi il
 * l'écraserait.
 */
const useSelectOnAutoFocus = (shouldFocus: boolean) => {
  const inputRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!shouldFocus) return;
    const frame = requestAnimationFrame(() => {
      const input = inputRef.current;
      if (input !== null && document.activeElement === input) input.select();
    });
    return () => cancelAnimationFrame(frame);
  }, [shouldFocus]);
  return inputRef;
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
  onTab,
  onBlur,
}: InputProps) => {
  const inputRef = useSelectOnAutoFocus(shouldFocus);
  return (
    <Input
      ref={inputRef}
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
        const tabDirection = toGridTabDirection(event);
        if (tabDirection !== null && onTab !== undefined) {
          event.preventDefault();
          onTab(tabDirection);
        } else if (event.key === 'Enter') {
          if (event.nativeEvent.isComposing) return;
          event.preventDefault();
          onCommit();
        } else if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
          event.preventDefault();
          edit.onChange(
            stepCellNumber(edit.text, event.key === 'ArrowUp' ? 1 : -1)
          );
        } else if (event.key === 'Escape') {
          event.preventDefault();
          event.stopPropagation();
          edit.cancel();
          onCancel();
        }
      }}
    />
  );
};
