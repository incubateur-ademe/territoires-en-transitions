import { appLabels } from '@/app/labels/catalog';
import {
  resolveSegmentation,
  SEGMENTATIONS,
  type Segmentation,
} from '@tet/domain/indicateurs';
import { match } from 'ts-pattern';

export const toSegmentationLabel = (segmentation: Segmentation): string =>
  match(segmentation)
    .with('secteur', () => appLabels.indicateurSegmentationSecteur)
    .with('vecteur', () => appLabels.indicateurSegmentationVecteur)
    .with(
      'vecteur_filiere',
      () => appLabels.indicateurSegmentationVecteurFiliere
    )
    .with('filiere', () => appLabels.indicateurSegmentationFiliere)
    .with('autre', () => appLabels.indicateurSegmentationAutre)
    .exhaustive();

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
