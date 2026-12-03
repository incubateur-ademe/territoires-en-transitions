import ServiceTagDropdown from '@/app/collectivites/tags/service-tag.dropdown';
import { appLabels } from '@/app/labels/catalog';
import ListWithTooltip from '@/app/ui/lists/ListWithTooltip';
import {
  MutationFilters,
  useIsMutating,
  useQueryClient,
} from '@tanstack/react-query';
import { CellContext } from '@tanstack/react-table';
import { ActionTypeEnum } from '@tet/domain/referentiels';
import { TableCell } from '@tet/ui';
import { OpenState } from '@tet/ui/utils/types';
import { ActionListItem } from '../actions/use-list-actions';
import {
  useDeleteMesureServicesPilotes,
  useUpsertMesureServicesPilotes,
} from '../actions/use-mesure-services-pilotes';
import { EmptyCell } from './empty-cell';
import { getTableMeta, ReferentielTableFeatures } from './utils';

type Props = {
  info: CellContext<
    ReferentielTableFeatures,
    ActionListItem,
    ActionListItem['services']
  >;
};

export const ReferentielTableServicesPilotesCell = ({ info }: Props) => {
  const { actionId, actionType, services } = info.row.original;
  const cellId = info.cell.id;

  if (actionType !== ActionTypeEnum.ACTION) {
    return <EmptyCell cellId={cellId} />;
  }

  const {
    collectiviteId,
    permissions: { canMutateReferentiel },
  } = getTableMeta(info.table);

  return (
    <TableCell
      tabIndex={-1}
      data-cell-id={cellId}
      canEdit={canMutateReferentiel}
      placeholder={appLabels.directionOuServicePiloteAjouter}
      edit={{
        renderOnEdit: ({ openState }) => (
          <ServicesPilotesEditor
            collectiviteId={collectiviteId}
            actionId={actionId}
            services={services}
            openState={openState}
          />
        ),
      }}
    >
      {services.length > 0 && (
        <ListWithTooltip
          title={services[0].nom}
          list={services.map((s) => s.nom)}
          className="text-grey-8"
          renderFirstItem={(item) => (
            <span className="max-w-48 line-clamp-1 text-primary-9">{item}</span>
          )}
        />
      )}
    </TableCell>
  );
};

function ServicesPilotesEditor({
  collectiviteId,
  actionId,
  services,
  openState,
}: {
  collectiviteId: number;
  actionId: string;
  services: ActionListItem['services'];
  openState: OpenState;
}) {
  const scope = { id: `referentiel-services:${collectiviteId}:${actionId}` };
  const { mutate: upsert } = useUpsertMesureServicesPilotes(scope);
  const { mutate: remove } = useDeleteMesureServicesPilotes(scope);
  const queryClient = useQueryClient();
  // Retrouve aussi une mutation lancée avant la fermeture du sélecteur.
  const pendingMutations: MutationFilters = {
    predicate: (mutation) => mutation.options.scope?.id === scope.id,
  };
  const isPending = useIsMutating(pendingMutations) > 0;

  return (
    <ServiceTagDropdown
      inlineEdit
      openState={openState}
      values={services.map((service) => service.id)}
      isLoading={isPending}
      disableEdition={isPending}
      onChange={({ values }) => {
        if (queryClient.isMutating(pendingMutations)) return;
        if (values.length === 0) {
          remove({ collectiviteId, mesureId: actionId });
        } else {
          upsert({
            collectiviteId,
            mesureId: actionId,
            services: values.map((service) => ({ serviceTagId: service.id })),
          });
        }
      }}
    />
  );
}
