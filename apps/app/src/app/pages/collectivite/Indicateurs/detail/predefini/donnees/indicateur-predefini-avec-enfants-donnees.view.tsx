import { Divider } from '@tet/ui';
import { IndicateurCommentaireInput } from '../../content/donnees/indicateur-commentaire.input';
import { IndicateurDonneesCard } from '../../content/donnees/indicateur-donnees.card';
import { IndicateurSourcesSelect } from '../../content/donnees/indicateur-sources.select';
import { TypeSegmentationSelect } from '../../content/donnees/type-segmentation.select';
import { IndicateurPersonnalisationSection } from '../../content/donnees/indicateur-personnalisation.view';
import IndicateurDetailChart from '../../../Indicateur/detail/indicateur-detail.chart';
import { useIndicateurActions } from '../../context/indicateur-actions.context';
import { useIndicateurChart } from '../../context/indicateur-chart.context';
import { useIndicateurData } from '../../context/indicateur-data.context';
import { IndicateurPredefiniAvecEnfantsTable } from './indicateur-predefini-avec-enfants.table';
import { useSegmentationChoice } from './use-segmentation-choice';

export const IndicateurPredefiniAvecEnfantsDonnees = () => {
  const { indicateur, canMutateIndicateur, canMutateValeur } =
    useIndicateurData();
  const { updateCommentaire } = useIndicateurActions();
  const { chartInfo } = useIndicateurChart();
  const { canChoose, segmentation } = useSegmentationChoice(chartInfo);
  const { commentaire } = indicateur;
  const { sourceFilter } = chartInfo;
  const canFilterSources = sourceFilter.availableOptions.length > 1;

  return (
    <IndicateurDonneesCard>
      {(canFilterSources || canChoose) && (
        <div className="flex flex-row gap-4">
          {canFilterSources && (
            <IndicateurSourcesSelect sourceFilter={sourceFilter} />
          )}
          {canChoose && (
            <div className="w-fit">
              <TypeSegmentationSelect
                chartInfo={chartInfo}
                selected={segmentation}
              />
            </div>
          )}
        </div>
      )}

      <IndicateurPersonnalisationSection />

      <div className="mb-6">
        <IndicateurDetailChart chartInfo={chartInfo} indicateur={indicateur} />
      </div>

      <div className="flex flex-col gap-7">
        <Divider color="primary" className="mb-6" />

        <IndicateurPredefiniAvecEnfantsTable
          isReadonly={!canMutateValeur}
          segmentation={segmentation}
        />

        <Divider color="primary" className="my-6" />
      </div>

      <IndicateurCommentaireInput
        key={commentaire}
        commentaire={commentaire}
        disabled={!canMutateIndicateur}
        updateCommentaire={updateCommentaire}
      />
    </IndicateurDonneesCard>
  );
};
