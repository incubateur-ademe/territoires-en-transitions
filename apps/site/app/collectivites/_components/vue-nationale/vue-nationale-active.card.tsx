import {
  collectiviteNature,
  collectiviteTypeEnum,
  type CollectiviteNatureType,
} from '@tet/domain/collectivites';
import {
  typeCollectiviteActiveLabels,
  type TypeCollectiviteActive,
  type VueNationaleActiveLigne,
} from '@tet/domain/demarches';
import { Badge, Button, Card } from '@tet/ui';
import classNames from 'classnames';
import { getFicheUrl, getNatureLabel } from './vue-nationale-ligne.utils';

const formatPopulation = Intl.NumberFormat('fr', { maximumFractionDigits: 0 });

const ETIQUETTE = 'px-2 py-px rounded';
const ETIQUETTE_HABITANTS = 'bg-[#FEF1D8] border-[#F4C447] text-[#8F5D00]';
const ETIQUETTE_TYPE = 'bg-[#EEF2FF] border-[#A5B8F5] text-[#3C57C7]';

const estNature = (
  type: TypeCollectiviteActive
): type is CollectiviteNatureType =>
  (collectiviteNature as readonly string[]).includes(type);

export const getTypeActiveLabel = (type: TypeCollectiviteActive): string =>
  typeCollectiviteActiveLabels[type] ??
  (estNature(type) ? getNatureLabel(type) : type);

type Props = {
  ligne: VueNationaleActiveLigne;
  isSelected?: boolean;
  onLocate?: () => void;
};

export const VueNationaleActiveCard = ({
  ligne,
  isSelected = false,
  onLocate,
}: Props) => {
  const localisation = [
    ligne.type === collectiviteTypeEnum.REGION ? null : ligne.region,
    ligne.type === collectiviteTypeEnum.REGION ||
    ligne.type === collectiviteTypeEnum.DEPARTEMENT
      ? null
      : ligne.departement,
  ].filter(Boolean);

  return (
    <Card
      role="article"
      isSelected={isSelected || undefined}
      className={classNames(
        'relative gap-3 p-4 font-normal rounded-xl shadow',
        {
          'border-transparent': !isSelected,
          'hover:border-primary-7': onLocate && !isSelected,
        }
      )}
    >
      <div className="flex flex-col gap-1">
        {onLocate ? (
          <button
            type="button"
            aria-label={`Afficher ${ligne.nom} sur la carte`}
            aria-pressed={isSelected}
            onClick={onLocate}
            className="self-start text-left text-lg leading-6 font-bold text-primary-9 after:absolute after:inset-0 after:rounded-xl after:content-['']"
          >
            {ligne.nom}
          </button>
        ) : (
          <span className="text-lg leading-6 font-bold text-primary-9">
            {ligne.nom}
          </span>
        )}
        {localisation.length > 0 && (
          <span className="text-sm text-grey-8">
            {localisation.join(' / ')}
          </span>
        )}
        <div className="flex flex-wrap gap-1.5 mt-1">
          {ligne.population !== null && (
            <Badge
              title={`${formatPopulation.format(ligne.population)} habitants`}
              variant="custom"
              size="sm"
              className={classNames(ETIQUETTE, ETIQUETTE_HABITANTS)}
            />
          )}
          <Badge
            title={getTypeActiveLabel(ligne.type)}
            variant="custom"
            size="sm"
            className={classNames(ETIQUETTE, ETIQUETTE_TYPE)}
          />
        </div>
      </div>
      <div className="h-px bg-grey-3" />
      <Badge
        variant="success"
        size="sm"
        title="Active"
        iconPosition="left"
        icon={
          <span
            aria-hidden
            className="shrink-0 size-2 rounded-full bg-success-1"
          />
        }
        className="self-start gap-1.5 px-2 rounded"
      />
      <div className="relative z-[1] flex flex-wrap gap-2">
        <Button
          variant="underlined"
          size="xs"
          icon="arrow-right-line"
          iconPosition="right"
          href={getFicheUrl(ligne)}
        >
          Voir la fiche
        </Button>
      </div>
    </Card>
  );
};
