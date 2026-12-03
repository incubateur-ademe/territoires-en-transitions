import { Select } from '@tet/ui';
import { IndicateurChartInfo } from '../../../data/use-indicateur-chart';
import type { Segmentation } from '@tet/domain/indicateurs';
import { listSegmentationOptions } from './type-segmentation.rules';

const SegmentationNames: Record<Segmentation, string> = {
  secteur: 'Indicateurs sectoriels',
  vecteur: 'Indicateurs vectoriels',
  vecteur_filiere: 'Indicateurs vecteur par filière',
  filiere: 'Indicateurs par filière',
  autre: 'Autres indicateurs',
};

export const TypeSegmentationSelect = ({
  chartInfo,
  selected,
}: {
  chartInfo: IndicateurChartInfo;
  selected?: Segmentation;
}) => {
  const { typesSegmentation, segmentation, setSegmentation } = chartInfo;
  const options = listSegmentationOptions(typesSegmentation);

  return (
    <Select
      values={selected ?? segmentation}
      options={options.map((type) => ({
        label: SegmentationNames[type],
        value: type,
      }))}
      onChange={(value) => {
        const chosenSegmentation = options.find((type) => type === value);
        if (chosenSegmentation !== undefined) {
          setSegmentation(chosenSegmentation);
        }
      }}
    />
  );
};
