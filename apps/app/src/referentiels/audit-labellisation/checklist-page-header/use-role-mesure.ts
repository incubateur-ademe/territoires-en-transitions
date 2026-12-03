import {
  isActionStatutEditDisabled,
  useActionStatutEditContext,
} from '@/app/referentiels/actions/action-statut/use-action-statut';
import { useGetAction } from '@/app/referentiels/actions/use-get-action';
import { useListMesurePilotes } from '@/app/referentiels/actions/use-mesure-pilotes';
import { captureException } from '@/app/utils/error-tracking/capture-exception';
import { useCollectiviteId } from '@tet/api/collectivites';
import { PersonneTagOrUser } from '@tet/domain/collectivites';
import { ActionId } from '@tet/domain/referentiels';
import { useUpdateRoleMesure } from './use-update-role-mesure';

export const useRoleMesure = (actionId: ActionId) => {
  const collectiviteId = useCollectiviteId();
  const editContext = useActionStatutEditContext();
  const action = useGetAction({ actionId });
  const isReadOnly =
    !action || isActionStatutEditDisabled(editContext, action.score.desactive);
  const { data: pilotes, isLoading } = useListMesurePilotes(actionId);
  const { updateRoleMesure, isPending: isMutating } = useUpdateRoleMesure();

  const saveRoleMesure = async (
    personnes: PersonneTagOrUser[]
  ): Promise<void> => {
    if (isReadOnly || isMutating) return;
    try {
      await updateRoleMesure({
        collectiviteId,
        mesureId: actionId,
        pilotes: personnes.map(({ userId, tagId }) => ({ userId, tagId })),
      });
    } catch (error) {
      captureException({ error });
    }
  };

  return { pilotes, isLoading, isReadOnly, isMutating, saveRoleMesure };
};
