import {
  CollectivitePcaetObligationEnum,
  getMentionCouverture,
  getMentionPrecedent,
  getPhrasePcaet,
  pcaetObligationPublicLabels,
  PcaetStatutPublicEnum,
  VueNationaleModeEnum,
  type VueNationaleMode,
  type VueNationalePcaetLigne,
} from '@tet/domain/demarches';
import { Badge, Button, Card } from '@tet/ui';
import classNames from 'classnames';
import { VueNationaleLabelsEtoiles } from './vue-nationale-labels.etoiles';
import {
  getFicheUrl,
  getLienPcaet,
  getNatureLabel,
} from './vue-nationale-ligne.utils';
import { VueNationaleStatutBadge } from './vue-nationale-statut.badge';

const formatPopulation = Intl.NumberFormat('fr', { maximumFractionDigits: 0 });

const ETIQUETTE = 'px-2 py-px rounded';
const ETIQUETTE_HABITANTS = 'bg-[#FEF1D8] border-[#F4C447] text-[#8F5D00]';
const ETIQUETTE_TYPE = 'bg-[#EEF2FF] border-[#A5B8F5] text-[#3C57C7]';

type Props = {
  ligne: VueNationalePcaetLigne;
  mode?: VueNationaleMode;
  isSelected?: boolean;
  onLocate?: () => void;
};

export const VueNationalePcaetCard = ({
  ligne,
  mode = VueNationaleModeEnum.PCAET,
  isSelected = false,
  onLocate,
}: Props) => {
  const ficheUrl = getFicheUrl(ligne);
  const lienPcaet = getLienPcaet(ligne);
  const mentionCouverture = getMentionCouverture(ligne.epciCouvertes);
  const mentionPrecedent = getMentionPrecedent(ligne.precedent);
  const estModePcaet = mode === VueNationaleModeEnum.PCAET;
  const nonObligeeSansPcaet =
    estModePcaet &&
    ligne.statut === PcaetStatutPublicEnum.AUCUN_PCAET_ADOPTE &&
    ligne.obligation === CollectivitePcaetObligationEnum.NON_OBLIGE;

  return (
    <Card
      role="article"
      isSelected={isSelected || undefined}
      className={classNames(
        'relative gap-3 p-4 font-normal rounded-xl shadow',
        {
          'border-transparent': !isSelected,
          'hover:border-primary-7': onLocate && !isSelected,
          'bg-grey-1': nonObligeeSansPcaet,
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
        {(ligne.region || ligne.departement) && (
          <span className="text-sm text-grey-8">
            {[ligne.region, ligne.departement].filter(Boolean).join(' / ')}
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
          {ligne.nature && (
            <Badge
              title={getNatureLabel(ligne.nature)}
              variant="custom"
              size="sm"
              className={classNames(ETIQUETTE, ETIQUETTE_TYPE)}
            />
          )}
        </div>
      </div>
      <div className="h-px bg-grey-3" />
      {!estModePcaet && <VueNationaleLabelsEtoiles labels={ligne.labels} />}
      {estModePcaet && (
        <div className="flex flex-col items-start gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <VueNationaleStatutBadge ligne={ligne} />
            {ligne.obligation && (
              <span className="text-[13px] leading-5 text-grey-8">
                {pcaetObligationPublicLabels[ligne.obligation]}
              </span>
            )}
          </div>
          <p className="text-sm text-grey-9 mb-0">{getPhrasePcaet(ligne)}</p>
          {mentionPrecedent && (
            <p className="text-sm text-grey-8 mb-0">{mentionPrecedent}</p>
          )}
          {mentionCouverture && (
            <p className="text-sm font-semibold text-grey-9 mb-0">
              {mentionCouverture}
            </p>
          )}
        </div>
      )}
      <div className="relative z-[1] flex flex-wrap gap-2">
        {estModePcaet && lienPcaet && (
          <Button size="xs" icon="eye-line" href={lienPcaet.href}>
            {lienPcaet.estPrecedent ? lienPcaet.libelle : 'Consulter le PCAET'}
          </Button>
        )}
        <Button
          variant="outlined"
          size="xs"
          icon="file-list-3-line"
          href={ficheUrl}
        >
          Voir la fiche
        </Button>
      </div>
    </Card>
  );
};
