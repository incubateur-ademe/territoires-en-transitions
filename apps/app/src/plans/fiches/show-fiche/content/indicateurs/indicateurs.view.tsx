import { RiLinkUnlink } from '@remixicon/react';
import IndicateurCard from '@/app/app/pages/collectivite/Indicateurs/lists/IndicateurCard/IndicateurCard';
import { getIndicateurGroup } from '@/app/app/pages/collectivite/Indicateurs/lists/IndicateurCard/utils';
import { makeCollectiviteIndicateursUrl } from '@/app/app/paths';
import { appLabels } from '@/app/labels/catalog';
import { useCurrentCollectivite } from '@tet/api/collectivites';
import { Button, useEventTracker } from '@tet/ui';
import { Event } from '@tet/ui/components/tracking/posthog-events';
import { useState } from 'react';
import { useFicheContext } from '../../context/fiche-context';
import { SharedFicheLinkedResourcesAlert } from '../../share-fiche/shared-fiche-linked-resources.alert';
import { ContentLayout } from '../content-layout';
import { useFicheSidePanel } from '../use-fiche-side-panel';
import { CreateIndicateurModal } from './create-indicateur.modal';
import { DatavizPicto } from './empty-view/dataviz-picto';
import {
  createIndicateurButtonProps,
  linkIndicateursButtonProps,
} from './indcateur-actions.button-props';

export const IndicateursView = () => {
  const { indicateurs, isReadonly, fiche } = useFicheContext();
  const collectivite = useCurrentCollectivite();
  const [isCreateIndicateurModalOpen, setIsCreateIndicateurModalOpen] =
    useState(false);
  const { openPanel } = useFicheSidePanel();
  const tracker = useEventTracker();

  const toggleCreateIndicateurModal = () => {
    tracker(Event.indicateurs.createIndicateurPerso);
    setIsCreateIndicateurModalOpen((prev) => !prev);
  };

  return (
    <>
      <SharedFicheLinkedResourcesAlert
        fiche={fiche}
        currentCollectiviteId={collectivite.collectiviteId}
        sharedDataTitle={appLabels.indicateursAssocies}
        sharedDataDescription={appLabels.indicateursAssociesDescription}
      />
      <CreateIndicateurModal
        isOpen={isCreateIndicateurModalOpen}
        setIsOpen={setIsCreateIndicateurModalOpen}
        fiche={fiche}
      />

      <ContentLayout.Root>
        <ContentLayout.SharedAlert
          fiche={fiche}
          collectiviteId={collectivite.collectiviteId}
          title={appLabels.indicateursAssocies}
          description={appLabels.indicateursAssociesDescription}
        />
        <ContentLayout.Empty
          isReadonly={isReadonly}
          picto={(props) => <DatavizPicto {...props} />}
          title={appLabels.aucunIndicateurAssocie}
          subTitle={appLabels.ficheIndicateursAssociesEmptyDescription}
          actions={[
            {
              ...createIndicateurButtonProps,
              onClick: toggleCreateIndicateurModal,
              isVisible: indicateurs.canCreate,
            },
            {
              ...linkIndicateursButtonProps,
              onClick: () => openPanel('indicateurs', fiche),
            },
          ]}
        />
        <ContentLayout.Content
          data={indicateurs.list}
          isLoading={indicateurs.isLoading}
          actions={
            <>
              {indicateurs.canCreate && (
                <Button
                  {...createIndicateurButtonProps}
                  onClick={toggleCreateIndicateurModal}
                />
              )}

              {!isReadonly && (
                <Button
                  {...linkIndicateursButtonProps}
                  onClick={() => openPanel('indicateurs', fiche)}
                />
              )}
            </>
          }
        >
          {(indicateur) => (
            <IndicateurCard
              key={`${indicateur.id}-${indicateur.titre}`}
              readonly={isReadonly}
              indicateur={indicateur}
              externalCollectiviteId={fiche.collectiviteId}
              isEditable={indicateurs.canUpdate(indicateur)}
              href={makeCollectiviteIndicateursUrl({
                collectiviteId: fiche.collectiviteId,
                indicateurView: getIndicateurGroup(
                  indicateur.identifiantReferentiel
                ),
                indicateurId: indicateur.id,
                identifiantReferentiel: indicateur.identifiantReferentiel,
              })}
              selectState={{
                selected: true,
                setSelected: (i) => indicateurs.update(i),
              }}
              otherMenuActions={(indicateur) => [
                <Button
                  key={indicateur.id}
                  onClick={() => indicateurs.update(indicateur)}
                  icon={<RiLinkUnlink />}
                  title={appLabels.dissocierIndicateur}
                  size="xs"
                  variant="grey"
                />,
              ]}
            />
          )}
        </ContentLayout.Content>
      </ContentLayout.Root>
    </>
  );
};
