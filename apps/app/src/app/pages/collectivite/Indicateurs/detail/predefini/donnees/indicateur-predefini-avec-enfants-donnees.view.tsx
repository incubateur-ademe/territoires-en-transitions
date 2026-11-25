import { Divider } from '@tet/ui';
import { IndicateurCommentaireInput } from '../../content/donnees/indicateur-commentaire.input';
import { IndicateurDonneesCard } from '../../content/donnees/indicateur-donnees.card';
import { TypeSegmentationSelect } from '../../content/donnees/type-segmentation.select';
import { IndicateurPersonnalisationSection } from '../../content/donnees/indicateur-personnalisation.view';
import IndicateurDetailChart from '../../../Indicateur/detail/indicateur-detail.chart';
import { useIndicateurActions } from '../../context/indicateur-actions.context';
import { useIndicateurChart } from '../../context/indicateur-chart.context';
import { useIndicateurData } from '../../context/indicateur-data.context';
import { IndicateurPredefiniAvecEnfantsTable } from './indicateur-predefini-avec-enfants.table';
import {
  SECTEUR_ET_VECTEUR,
  useSecteurVecteurSegmentation,
} from './use-secteur-vecteur-segmentation';

export const IndicateurPredefiniAvecEnfantsDonnees = () => {
  const { indicateur, canMutateIndicateur, canMutateValeur } =
    useIndicateurData();
  const { updateCommentaire } = useIndicateurActions();
  const { chartInfo } = useIndicateurChart();
  const { canChoose, segmentation } = useSecteurVecteurSegmentation(chartInfo);
  const { commentaire } = indicateur;

  return (
    <IndicateurDonneesCard>
      <IndicateurPersonnalisationSection />

      <div className="mb-6">
        <IndicateurDetailChart chartInfo={chartInfo} indicateur={indicateur} />
      </div>

      <div className="flex flex-col gap-7">
        <Divider color="primary" className="mb-6" />

        {canChoose && (
          <div className="flex flex-row">
            <TypeSegmentationSelect
              chartInfo={chartInfo}
              allowedTypes={SECTEUR_ET_VECTEUR}
              selected={segmentation}
            />
          </div>
        )}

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
