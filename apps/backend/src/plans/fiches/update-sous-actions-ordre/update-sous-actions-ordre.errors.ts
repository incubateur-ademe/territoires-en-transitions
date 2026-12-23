import {
  createErrorsEnum,
  TrpcErrorHandlerConfig,
} from '@tet/backend/utils/trpc/trpc-error-handler';

const specificErrors = ['SOUS_ACTION_NOT_FOUND'] as const;
type SpecificError = (typeof specificErrors)[number];

export const updateSousActionsOrdreErrorConfig: TrpcErrorHandlerConfig<SpecificError> =
  {
    specificErrors: {
      SOUS_ACTION_NOT_FOUND: {
        code: 'NOT_FOUND',
        message: "Une des sous-actions n'appartient pas à cette action",
      },
    },
  };

export const UpdateSousActionsOrdreErrorEnum = createErrorsEnum(specificErrors);
export type UpdateSousActionsOrdreError =
  keyof typeof UpdateSousActionsOrdreErrorEnum;
