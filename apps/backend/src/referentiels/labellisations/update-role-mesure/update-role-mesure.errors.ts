import {
  handleMesurePilotesErrorConfig,
  HandleMesurePilotesError,
} from '../../handle-mesure-pilotes/handle-mesure-pilotes.errors';
import {
  updateActionStatutTrpcErrorEntries,
  UpdateActionStatutError,
} from '../../update-action-statut/update-action-statut.errors';

export type UpdateRoleMesureError =
  | HandleMesurePilotesError
  | UpdateActionStatutError;

export const updateRoleMesureErrorConfig = {
  specificErrors: {
    ...handleMesurePilotesErrorConfig.specificErrors,
    ...updateActionStatutTrpcErrorEntries,
  },
};
