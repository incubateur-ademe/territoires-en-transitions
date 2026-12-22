'use client';

import { RiAwardLine } from '@remixicon/react';
import type {
  DemarchePcaet,
  DemarchePcaetUpdatePatch,
} from '@/app/demarches/types';
import { appLabels } from '@/app/labels/catalog';
import {
  MetadataItem,
  MetadataLine,
  MetadataSeparator,
} from '@/app/ui/metadata-line';
import { getTextFormattedDate } from '@/app/utils/formatUtils';
import { isPublieDemarchePcaetStatus } from '@tet/domain/demarches';
import { PageHeader } from '@tet/ui';
import { useCurrentCollectivite } from '@tet/api/collectivites';
import { JSX, ReactNode } from 'react';
import { PcaetContactsButton } from '../contacts.button';
import { CollectivitesCouvertesItem } from './collectivites-couvertes-item';
import { DateLancementField } from './date-lancement-field';
import { DateModificationItem } from './date-modification-item';
import { DepotDateItem } from './depot-date-item';
import { ObligationField } from './obligation-field';
import { PilotesField } from './pilotes-field';
import { ScotAecField } from './scot-aec-field';
import { StatutBadges } from './statut-badges';

type Props = {
  demarche: DemarchePcaet;
  compact?: boolean;
  shadow?: boolean;
  sidePanelAction?: ReactNode;
  onUpdate: (patch: DemarchePcaetUpdatePatch) => void;
};

export const DemarchePcaetHeader = ({
  demarche,
  compact,
  shadow,
  sidePanelAction,
  onUpdate,
}: Props): JSX.Element => {
  const isPublished = isPublieDemarchePcaetStatus(demarche.statut);
  const { hasCollectivitePermission } = useCurrentCollectivite();
  const pilotesModifiables =
    demarche.amontModifiable ||
    hasCollectivitePermission('demarches.pcaet.mutate_pilotes_any_status');

  return (
    <div
      className={[
        'transition-shadow duration-200',
        shadow ? 'shadow-md' : 'shadow-none',
      ].join(' ')}
    >
      <PageHeader compact={compact}>
        <PageHeader.Title>{demarche.titre}</PageHeader.Title>
        <PageHeader.Actions>
          <div className="flex flex-row items-center gap-2">
            {hasCollectivitePermission('collectivites.read_confidentiel') && (
              <PcaetContactsButton collectiviteId={demarche.collectiviteId} />
            )}
            {sidePanelAction}
          </div>
        </PageHeader.Actions>
        <PageHeader.Metadata>
          <MetadataLine>
            <DateLancementField
              dateLancement={demarche.dateLancement}
              disabled={isPublished || demarche.lectureSeule}
              onChange={(dateLancement) => onUpdate({ dateLancement })}
            />
            <DepotDateItem dateCreation={demarche.dateCreation} />
            <DateModificationItem
              dateModification={demarche.dateModification}
            />
            {demarche.dateAdoption && (
              <MetadataItem
                icon={<RiAwardLine />}
                label={appLabels.demarcheConsultationAdopteLe}
                value={getTextFormattedDate({ date: demarche.dateAdoption })}
              />
            )}
            <PilotesField
              pilotes={demarche.pilotes}
              readOnly={!pilotesModifiables}
              onChange={(pilotes) => onUpdate({ pilotes })}
            />
            {demarche.collectivitesCouvertes.length > 0 ? (
              <CollectivitesCouvertesItem
                collectivitesCouvertes={demarche.collectivitesCouvertes}
              />
            ) : null}
            <MetadataSeparator />
            <ObligationField
              obligation={demarche.obligation}
              readOnly={isPublished || demarche.lectureSeule}
              onChange={(obligation) => onUpdate({ obligation })}
            />
            <MetadataSeparator />
            <ScotAecField
              isScotAec={demarche.isScotAec}
              readOnly={!demarche.amontModifiable || demarche.lectureSeule}
              onChange={(isScotAec) => onUpdate({ isScotAec })}
            />
            <MetadataSeparator />
            <StatutBadges isPublished={isPublished} />
          </MetadataLine>
        </PageHeader.Metadata>
      </PageHeader>
    </div>
  );
};
