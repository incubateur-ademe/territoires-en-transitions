import PersonneTagDropdown from '@/app/collectivites/tags/personne-tag.dropdown';
import { getPersonneStringId } from '@/app/collectivites/tags/personnes.utils';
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
  useDeleteMesurePilotes,
  useUpsertMesurePilotes,
} from '../actions/use-mesure-pilotes';
import { EmptyCell } from './empty-cell';
import { getTableMeta, ReferentielTableFeatures } from './utils';

type Props = {
  info: CellContext<
    ReferentielTableFeatures,
    ActionListItem,
    ActionListItem['pilotes']
  >;
};

export const ReferentielTablePersonnesPilotesCell = ({ info }: Props) => {
  const { actionId, actionType, pilotes } = info.row.original;
  const cellId = info.cell.id;
  const {
    collectiviteId,
    permissions: { canMutateReferentiel },
  } = getTableMeta(info.table);

  if (actionType !== ActionTypeEnum.ACTION) {
    return <EmptyCell cellId={cellId} />;
  }

  return (
    <TableCell
      tabIndex={-1}
      data-cell-id={cellId}
      canEdit={canMutateReferentiel}
      placeholder={appLabels.personnePiloteAjouter}
      edit={{
        renderOnEdit: ({ openState }) => (
          <PersonnesPilotesEditor
            collectiviteId={collectiviteId}
            actionId={actionId}
            pilotes={pilotes}
            openState={openState}
          />
        ),
      }}
    >
      {pilotes.length > 0 && (
        <ListWithTooltip
          title={pilotes[0].nom}
          list={pilotes.map((p) => p.nom)}
          className="text-grey-8"
          renderFirstItem={(item) => (
            <span className="max-w-48 line-clamp-1 text-primary-9">{item}</span>
          )}
        />
      )}
    </TableCell>
  );
};

function PersonnesPilotesEditor({
  collectiviteId,
  actionId,
  pilotes,
  openState,
}: {
  collectiviteId: number;
  actionId: string;
  pilotes: ActionListItem['pilotes'];
  openState: OpenState;
}) {
  const scope = { id: `referentiel-pilotes:${collectiviteId}:${actionId}` };
  const { mutate: upsert } = useUpsertMesurePilotes(scope);
  const { mutate: remove } = useDeleteMesurePilotes(scope);
  const queryClient = useQueryClient();
  // Retrouve aussi une mutation lancée avant la fermeture du sélecteur.
  const pendingMutations: MutationFilters = {
    predicate: (mutation) => mutation.options.scope?.id === scope.id,
  };
  const isPending = useIsMutating(pendingMutations) > 0;

  return (
    <PersonneTagDropdown
      inlineEdit
      openState={openState}
      values={pilotes.map(getPersonneStringId)}
      isLoading={isPending}
      disableEdition={isPending}
      onChange={({ personnes }) => {
        if (queryClient.isMutating(pendingMutations)) return;
        if (personnes.length === 0) {
          remove({ collectiviteId, mesureId: actionId });
        } else {
          upsert({ collectiviteId, mesureId: actionId, pilotes: personnes });
        }
      }}
    />
  );
}
