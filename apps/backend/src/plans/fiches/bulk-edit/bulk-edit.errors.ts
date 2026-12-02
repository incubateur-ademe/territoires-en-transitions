import {
  createErrorsEnum,
  TrpcErrorHandlerConfig,
} from '@tet/backend/utils/trpc/trpc-error-handler';

export const bulkEditErrorConfig: TrpcErrorHandlerConfig<never> = {
  commonErrors: {
    UNAUTHORIZED: {
      code: 'FORBIDDEN',
      message:
        'Droits insuffisants pour modifier toutes les fiches sélectionnées',
    },
  },
};

export const BulkEditErrorEnum = createErrorsEnum();
export type BulkEditError = keyof typeof BulkEditErrorEnum;
