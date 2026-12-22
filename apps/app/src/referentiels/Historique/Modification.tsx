import {
  RiArrowDownSLine,
  RiArrowRightLine,
  RiInformationFill,
} from '@remixicon/react';
import { appLabels } from '@/app/labels/catalog';
import classNames from 'classnames';
import { format } from 'date-fns';
import { fr } from 'date-fns/locale';
import { useSearchParams } from 'next/navigation';
import { JSX, useState } from 'react';

import { referentielToName } from '@/app/app/labels';
import {
  getReferentielIdFromActionId,
  HistoriqueItem,
} from '@tet/domain/referentiels';
import { Badge, Button, Icon, IconValue, Spacer } from '@tet/ui';
import { capitalize } from '@tet/ui/labels/plural';

type Props = {
  historique: HistoriqueItem;
  nom: string;
  descriptions: {
    titre: string;
    description: string;
  }[];
  icon?: IconValue;
  detail?: JSX.Element;
  pageLink?: string;
};

const Modification = ({
  historique,
  icon = <RiInformationFill />,
  nom,
  descriptions,
  detail,
  pageLink,
}: Props) => {
  const [isDetailsOpen, setIsDetailsOpen] = useState(false);
  const searchParams = useSearchParams();
  const { modifiedAt: modifiedAtIso, modifiedByNom } = historique;
  const referentielId =
    historique.type !== 'action_statut' &&
    historique.type !== 'action_precision'
      ? null
      : getReferentielIdFromActionId(historique.actionId);

  const referentielNom = referentielId
    ? referentielToName[referentielId]
    : null;
  const modifiedAt = new Date(modifiedAtIso);

  const pageLinkLabel = (() => {
    if (historique.type === 'reponse' || historique.type === 'justification') {
      return appLabels.voirLaQuestion;
    }
    if (historique.actionType === 'sous-action')
      return appLabels.voirLaSousMesure;
    if (historique.actionType === 'tache') return appLabels.voirLaTache;
    return appLabels.voirLaMesure;
  })();

  const pageLinkWithPanel = (() => {
    if (!pageLink) return undefined;
    // On ne propage le panneau ouvert que pour la navigation interne au
    // référentiel (mesure / sous-mesure), où il a un sens. Les liens
    // "Voir la question" quittent le référentiel : `panel=historique`
    // n'y serait qu'un paramètre mort.
    const isReferentielNavigation =
      historique.type === 'action_statut' ||
      historique.type === 'action_precision';
    const panel = isReferentielNavigation ? searchParams.get('panel') : null;
    if (!panel) return pageLink;
    // `pageLink` peut déjà porter une query (`?actionId=…` pour TE) et/ou un
    // hash : on fusionne `panel` dans la query existante plutôt que de tout
    // écraser.
    const [beforeHash, hash] = pageLink.split('#');
    const [pathname, search] = beforeHash.split('?');
    const query = new URLSearchParams(search);
    query.set('panel', panel);
    return { pathname, query: Object.fromEntries(query), hash };
  })();

  return (
    <div data-test="item">
      <Badge
        variant="standard"
        type="outlined"
        size="sm"
        title={format(modifiedAt, 'dd MMMM yyyy', { locale: fr })}
      />
      <Spacer height={1} />
      <div className="">
        <div className="flex items-center justify-between">
          <div className="flex items-baseline justify-start gap-2">
            <Icon size="lg" icon={icon} className="text-primary-9" />
            <p className="mb-2 font-bold text-primary-9">{nom}</p>
          </div>

          {!!pageLinkWithPanel && (
            <Button
              icon={<RiArrowRightLine />}
              size="xs"
              iconPosition="right"
              variant="underlined"
              className="text-primary-9 text-sm border-b-transparent"
              href={pageLinkWithPanel}
            >
              {pageLinkLabel}
            </Button>
          )}
        </div>

        <div className="flex flex-col grow overflow-hidden">
          <div className="mb-4" data-test="desc">
            <p className="mb-2 text-sm">
              <span className="text-gray-500">{`${appLabels.par} : `}</span>
              {modifiedByNom}
            </p>
            {referentielNom ? (
              <p className="mb-2 text-sm">
                <span className="text-gray-500">
                  {`${capitalize(appLabels.referentiel())} : `}
                </span>
                {referentielNom}
              </p>
            ) : null}
            {descriptions.map((desc) => (
              <p key={desc.titre} className="mb-2 last:mb-0 text-sm">
                <span className="text-gray-500">{`${desc.titre} : `}</span>
                {desc.description}
              </p>
            ))}
          </div>
          {detail && (
            <div
              className="mb-4 border-t border-b border-grey-3 text-sm"
              data-test={`detail-${isDetailsOpen ? 'on' : 'off'}`}
            >
              <button
                onClick={() => setIsDetailsOpen(!isDetailsOpen)}
                className="flex items-center w-full py-4 px-2"
              >
                <div className="font-bold text-primary-9">
                  {isDetailsOpen
                    ? appLabels.masquerDetail
                    : appLabels.afficherDetail}
                </div>
                <Icon
                  size="lg"
                  icon={<RiArrowDownSLine />}
                  className={classNames('ml-auto duration-100', {
                    'rotate-180': isDetailsOpen,
                  })}
                />
              </button>
              {isDetailsOpen && (
                <div className="max-w-full p-2 mb-4">{detail}</div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default Modification;
