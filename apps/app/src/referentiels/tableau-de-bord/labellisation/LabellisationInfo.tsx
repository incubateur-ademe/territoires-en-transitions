import { RiCalendarLine } from '@remixicon/react';
import { appLabels } from '@/app/labels/catalog';
import { toLocaleFixed } from '@/app/utils/to-locale-fixed';
import { ParcoursLabellisation } from '@tet/domain/referentiels';
import { divisionOrZero } from '@tet/domain/utils';
import { Tooltip } from '@tet/ui';
import { JSX } from 'react';
import ScoreShow from '../../scores/score.show';
import { GreyStar, RedStar } from './Star';

export const NIVEAUX = [1, 2, 3, 4, 5];

type LabellisationInfoProps = {
  parcours: ParcoursLabellisation | null;
  score: {
    realises: number;
    programmes: number;
    max_personnalise: number;
  };
};

const LabellisationInfo = ({
  parcours,
  score,
}: LabellisationInfoProps): JSX.Element => {
  const etoiles = parcours?.labellisation?.etoiles ?? 0;
  const scoreRealise = parcours?.labellisation?.scoreRealise ?? 0;
  const dateLabel = parcours?.labellisation?.obtenueLe;

  return (
    <div className="flex flex-col gap-3 md:items-start items-center mb-4">
      {/** Étoiles */}
      <Tooltip
        label={
          etoiles === 1 ? (
            <p>
              {appLabels.reconnaissanceObtenue}
              {!!dateLabel &&
                ` le ${new Date(dateLabel).toLocaleDateString('fr')}`}
            </p>
          ) : (
            <>
              <p>
                {appLabels.scoreRealiseLabel}{' '}
                <b>{toLocaleFixed(scoreRealise ?? 0, 2)} %</b>
              </p>
              {!!dateLabel && (
                <p>
                  {appLabels.dateDerniereLabellisation}{' '}
                  {new Date(dateLabel).toLocaleDateString('fr')}
                </p>
              )}
            </>
          )
        }
      >
        <div className="flex m-0 md:first:-mx-1">
          {NIVEAUX.map((niveau) => {
            const obtenue = etoiles >= niveau;
            const Star = obtenue ? RedStar : GreyStar;
            return (
              <div className="scale-75" key={niveau}>
                <Star key={`n${niveau}`} />
              </div>
            );
          })}
        </div>
      </Tooltip>

      {/** Score */}
      <div className="flex flex-col 2xl:flex-row gap-4">
        <ScoreShow
          score={divisionOrZero(score.realises, score.max_personnalise)}
          percent
          legend={appLabels.scoreRealise}
          size="sm"
          bold="value"
        />
        <ScoreShow
          score={divisionOrZero(score.programmes, score.max_personnalise)}
          percent
          icon={<RiCalendarLine />}
          legend={appLabels.scoreProgramme}
          size="sm"
          bold="value"
        />
      </div>
    </div>
  );
};

export default LabellisationInfo;
