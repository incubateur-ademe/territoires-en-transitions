import {
  resolveSegmentation,
  SEGMENTATIONS,
  type Segmentation,
} from '@tet/domain/indicateurs';

export type SegmentationChoice = Readonly<{
  options: readonly Segmentation[];
  canChoose: boolean;
  segmentation: Segmentation | undefined;
}>;

export const listSegmentationOptions = (
  typesSegmentation: readonly Segmentation[]
): Segmentation[] =>
  SEGMENTATIONS.filter((type) => typesSegmentation.includes(type));

export const resolveSegmentationChoice = ({
  typesSegmentation,
  segmentation,
}: {
  typesSegmentation: readonly Segmentation[];
  segmentation: Segmentation | undefined;
}): SegmentationChoice => {
  const options = listSegmentationOptions(typesSegmentation);
  return {
    options,
    canChoose: options.length > 1,
    segmentation: resolveSegmentation({
      availableSegmentations: options,
      requestedSegmentation: segmentation,
    }),
  };
};
