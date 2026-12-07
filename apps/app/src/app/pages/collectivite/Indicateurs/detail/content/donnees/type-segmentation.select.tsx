import { Select } from '@tet/ui';
import { IndicateurChartInfo } from '../../../data/use-indicateur-chart';
import type { Segmentation } from '@tet/domain/indicateurs';
import {
  listSegmentationOptions,
  toSegmentationLabel,
} from './type-segmentation.rules';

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
        label: toSegmentationLabel(type),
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
