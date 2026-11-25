import { Select } from '@tet/ui';
import { IndicateurChartInfo } from '../../../data/use-indicateur-chart';
import {
  listSegmentationOptions,
  type SegmentationType,
} from './type-segmentation.rules';

const SegmentationNames: Record<SegmentationType, string> = {
  secteur: 'Indicateurs sectoriels',
  vecteur: 'Indicateurs vectoriels',
  vecteur_filiere: 'Indicateurs vecteur par filière',
  filiere: 'Indicateurs par filière',
  autre: 'Autres indicateurs',
};

export const TypeSegmentationSelect = ({
  chartInfo,
  allowedTypes,
  selected,
}: {
  chartInfo: IndicateurChartInfo;
  allowedTypes?: readonly SegmentationType[];
  selected?: SegmentationType;
}) => {
  const { typesSegmentation, segmentation, setSegmentation } = chartInfo;

  return (
    <Select
      values={selected ?? segmentation}
      options={listSegmentationOptions({ typesSegmentation, allowedTypes }).map(
        (type) => ({
          label: SegmentationNames[type] || SegmentationNames.autre,
          value: type,
        })
      )}
      onChange={(v) => v && setSegmentation(v as string)}
    />
  );
};
