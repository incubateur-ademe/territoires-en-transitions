'use client';

import { appLabels } from '@/app/labels/catalog';
import SpinnerLoader from '@/app/ui/shared/SpinnerLoader';
import {
  getDateAvancement,
  pcaetAvancementStatusLabels,
} from '@tet/domain/demarches';
import { Modal } from '@tet/ui';
import { OpenState } from '@tet/ui/utils/types';
import { JSX } from 'react';
import { formatJour } from './cartographie.utils';
import { useListHistoriqueAvancementPublic } from './data/use-list-historique-avancement-public';

type Props = {
  collectiviteId: number;
  collectiviteCibleId: number;
  collectiviteNom: string;
  openState: OpenState;
};

export const HistoriqueAvancementPublicModal = ({
  collectiviteId,
  collectiviteCibleId,
  collectiviteNom,
  openState,
}: Props): JSX.Element => {
  const { historique, isLoading } = useListHistoriqueAvancementPublic({
    collectiviteId,
    collectiviteCibleId,
    enabled: openState.isOpen,
  });

  return (
    <Modal
      size="md"
      title={appLabels.cartographiePcaetHistoriqueTitre}
      subTitle={collectiviteNom}
      openState={openState}
      render={() => {
        if (isLoading) return <SpinnerLoader className="m-auto" />;
        if (historique.length === 0) {
          return (
            <p className="mb-0 text-grey-7">
              {appLabels.cartographiePcaetHistoriqueVide}
            </p>
          );
        }
        return (
          <ul className="mb-0 flex flex-col gap-3 p-0">
            {historique.map((entree) => {
              const date = entree.status
                ? getDateAvancement({
                    status: entree.status,
                    transmittedAt: entree.transmittedAt,
                    adoptedAt: entree.adoptedAt,
                  })
                : null;
              return (
                <li
                  key={entree.id}
                  className="flex flex-col gap-1 border-b border-grey-3 pb-3 last:border-b-0"
                >
                  <span className="font-medium text-primary-9">
                    {entree.status
                      ? `${pcaetAvancementStatusLabels[entree.status]}${
                          date ? `, ${formatJour(date)}` : ''
                        }`
                      : appLabels.cartographiePcaetHistoriqueEfface}
                  </span>
                  <span className="text-sm text-grey-7">
                    {[
                      appLabels.cartographiePcaetModifiePar({
                        nom: entree.createdByNom,
                        date: formatJour(entree.createdAt),
                      }),
                      entree.serviceNom,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </span>
                </li>
              );
            })}
          </ul>
        );
      }}
    />
  );
};
