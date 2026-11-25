import {
  SEGMENTATIONS,
  type IndicateurChartInfo,
} from '../../../data/use-indicateur-chart';

export type SegmentationType = (typeof SEGMENTATIONS)[number];

export const listSegmentationOptions = ({
  typesSegmentation,
  allowedTypes = SEGMENTATIONS,
}: {
  typesSegmentation: IndicateurChartInfo['typesSegmentation'];
  allowedTypes?: readonly SegmentationType[];
}): SegmentationType[] =>
  allowedTypes.filter((type) => typesSegmentation.includes(type));
