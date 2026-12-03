import { useEffect } from 'react';
import type { IndicateurChartInfo } from '../../../data/use-indicateur-chart';
import {
  resolveSegmentationChoice,
  type SegmentationChoice,
} from '../../content/donnees/type-segmentation.rules';

export const useSegmentationChoice = (
  chartInfo: Pick<
    IndicateurChartInfo,
    'typesSegmentation' | 'segmentation' | 'setSegmentation'
  >
): Pick<SegmentationChoice, 'canChoose' | 'segmentation'> => {
  const { typesSegmentation, segmentation, setSegmentation } = chartInfo;
  const { canChoose, segmentation: chosenSegmentation } =
    resolveSegmentationChoice({ typesSegmentation, segmentation });
  const isChartOutOfSync =
    chosenSegmentation !== undefined && chosenSegmentation !== segmentation;

  useEffect(() => {
    if (isChartOutOfSync) {
      setSegmentation(chosenSegmentation);
    }
  }, [isChartOutOfSync, chosenSegmentation, setSegmentation]);

  return { canChoose, segmentation: chosenSegmentation };
};
