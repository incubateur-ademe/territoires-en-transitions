import {
  createErrorsEnum,
  TrpcErrorHandlerConfig,
} from '@tet/backend/utils/trpc/trpc-error-handler';

const specificErrors = ['USER_DELETED', 'CANNOT_DEACTIVATE_SELF'] as const;
type SpecificError = (typeof specificErrors)[number];

// Sans message : le code part au client dans `data.errorKey`, et l'app le
// traduit (`appLabels.erreursApi`).
export const setUserDeactivatedErrorConfig: TrpcErrorHandlerConfig<SpecificError> =
  {
    specificErrors: {
      USER_DELETED: { code: 'BAD_REQUEST' },
      CANNOT_DEACTIVATE_SELF: { code: 'BAD_REQUEST' },
    },
  };

export const SetUserDeactivatedErrorEnum = createErrorsEnum(specificErrors);
export type SetUserDeactivatedError = keyof typeof SetUserDeactivatedErrorEnum;
