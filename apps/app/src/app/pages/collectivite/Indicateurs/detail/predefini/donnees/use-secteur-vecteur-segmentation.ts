import { useEffect } from 'react';
import type { IndicateurChartInfo } from '../../../data/use-indicateur-chart';
import {
  listSegmentationOptions,
  type SegmentationType,
} from '../../content/donnees/type-segmentation.rules';

export const SECTEUR_ET_VECTEUR = ['secteur', 'vecteur'] as const;

type SecteurVecteurSegmentation = Readonly<{
  canChoose: boolean;
  segmentation: SegmentationType | undefined;
}>;

export const useSecteurVecteurSegmentation = (
  chartInfo: Pick<
    IndicateurChartInfo,
    'typesSegmentation' | 'segmentation' | 'setSegmentation'
  >
): SecteurVecteurSegmentation => {
  const { typesSegmentation, segmentation, setSegmentation } = chartInfo;
  const options = listSegmentationOptions({
    typesSegmentation,
    allowedTypes: SECTEUR_ET_VECTEUR,
  });
  const canChoose = options.length > 1;
  const selected = options.find((option) => option === segmentation);
  const effective = canChoose ? selected ?? options[0] : undefined;

  useEffect(() => {
    if (effective !== undefined && effective !== segmentation) {
      setSegmentation(effective);
    }
  }, [effective, segmentation, setSegmentation]);

  return { canChoose, segmentation: effective };
};
