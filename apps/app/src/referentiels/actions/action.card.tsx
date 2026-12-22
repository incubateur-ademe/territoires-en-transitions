import { RiBriefcaseLine, RiEditLine, RiUserLine } from '@remixicon/react';
import { useState } from 'react';

import { makeReferentielActionUrl } from '@/app/app/paths';
import { appLabels } from '@/app/labels/catalog';
import ActionEditModal from '@/app/referentiels/actions/action-edit.modal';
import Markdown from '@/app/ui/Markdown';
import ListWithTooltip from '@/app/ui/lists/ListWithTooltip';
import { useCurrentCollectivite } from '@tet/api/collectivites';
import { Action, getReferentielIdFromActionId } from '@tet/domain/referentiels';
import { Button, Card } from '@tet/ui';
import { getActionInfoPanelSearchParams } from '../../../app/(authed)/collectivite/[collectiviteId]/(acces-restreint)/referentiel/[referentielId]/action/[actionId]/_components/side-panel/informations.config';
import { ScoreProgressBar } from '../scores/score.progress-bar';
import { ScoreRatioBadge } from '../scores/score.ratio-badge';
type ActionCardProps = {
  action: Action;
  showDescription?: boolean;
};

export const ActionCard = ({ action, showDescription }: ActionCardProps) => {
  const { actionId: id, identifiant, nom: title, description } = action;
  const { collectiviteId, hasReferentielPermission } = useCurrentCollectivite();

  const referentielId = getReferentielIdFromActionId(id);

  const [isEditOpen, setIsEditOpen] = useState(false);

  return (
    <div className="relative group h-full">
      <div className="invisible group-hover:visible absolute top-4 right-4 flex gap-2">
        {isEditOpen && (
          <ActionEditModal
            actionId={id}
            actionTitle={`${identifiant} ${title}`}
            pilotes={action.pilotes}
            services={action.services}
            openState={{
              isOpen: isEditOpen,
              setIsOpen: setIsEditOpen,
            }}
          />
        )}
        {hasReferentielPermission('referentiels.mutate', referentielId) && (
          <Button
            icon={<RiEditLine />}
            title={appLabels.modifier}
            variant="grey"
            size="xs"
            onClick={() => setIsEditOpen(!isEditOpen)}
          />
        )}
      </div>
      <Card
        href={makeReferentielActionUrl({
          collectiviteId,
          referentielId,
          actionId: id,
          searchParams: getActionInfoPanelSearchParams(action),
        })}
        className="font-normal h-full !gap-2 !p-4 !bg-grey-1 hover:!border-grey-3 hover:!bg-grey-2 !shadow-none"
      >
        <span className="text-base leading-5 font-bold text-primary-9">
          {identifiant} {title}
        </span>

        {showDescription && description && (
          <Markdown
            className="htmlContent [&_*]:text-sm [&_*]:leading-6 text-grey-8 [&>*]:font-normal"
            content={description}
          />
        )}

        <div className="w-full flex max-sm:flex-col gap-3 sm:items-center justify-between">
          <ScoreProgressBar
            action={action}
            className="grow shrink max-sm:w-full"
          />
          <div className="shrink-0 flex">
            <ScoreRatioBadge action={action} size="sm" />
          </div>
        </div>

        {(action.pilotes.length > 0 || action.services.length > 0) && (
          <div className="mt-auto flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-primary-10">
            {action.pilotes.length > 0 && (
              <ListWithTooltip
                icon={<RiUserLine />}
                title={appLabels.pilotes}
                list={action.pilotes.map((p) => p.nom ?? '')}
              />
            )}
            {action.pilotes.length > 0 && action.services.length > 0 && (
              <div className="w-[0.5px] h-4 bg-grey-5" />
            )}
            {action.services.length > 0 && (
              <ListWithTooltip
                icon={<RiBriefcaseLine />}
                title={appLabels.directionOuServicePilote()}
                list={action.services.map((s) => s.nom ?? '')}
              />
            )}
          </div>
        )}
      </Card>
    </div>
  );
};
