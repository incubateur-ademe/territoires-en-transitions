'use client';

import { appLabels } from '@/app/labels/catalog';
import type { IndicateurValeurWarning } from './types';

type Props = {
  warning: IndicateurValeurWarning;
  onUse: () => void;
};

export const IndicateurValeurSommeHint = ({ warning, onUse }: Props) => (
  <p className="m-0 flex w-0 min-w-full flex-wrap items-center justify-center gap-x-2 text-center text-sm text-grey-8">
    <span>{warning.sumLabel}</span>
    {warning.revertLabel !== undefined && (
      <button
        type="button"
        className="font-bold text-primary-9 underline"
        aria-label={warning.revertLabel}
        onMouseDown={(event) => event.preventDefault()}
        onClick={onUse}
      >
        {appLabels.indicateurTotalSaisiAppliquer}
      </button>
    )}
  </p>
);
