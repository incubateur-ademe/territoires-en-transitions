import type { IndicateurValeurWarning } from '@/app/indicateurs/valeurs/grid/types';
import { appLabels } from '@/app/labels/catalog';

const SUM_DECIMALS_FACTOR = 100;

export const toIncoherentDetailWarning = ({
  detailSum,
  canRevert,
}: {
  detailSum: number;
  canRevert: boolean;
}): IndicateurValeurWarning => {
  const roundedSum =
    Math.round(detailSum * SUM_DECIMALS_FACTOR) / SUM_DECIMALS_FACTOR;
  const warning = {
    message: appLabels.indicateurTotalSaisiIncoherent,
    sumLabel: appLabels.indicateurTotalSaisiSomme({ detailSum: roundedSum }),
  };
  return canRevert
    ? {
        ...warning,
        revertLabel: appLabels.indicateurTotalSaisiRevenirSomme({
          detailSum: roundedSum,
        }),
      }
    : warning;
};
