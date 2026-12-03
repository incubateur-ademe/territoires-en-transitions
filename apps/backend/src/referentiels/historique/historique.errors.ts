import {
  createErrorsEnum,
  TrpcErrorHandlerConfig,
} from '@tet/backend/utils/trpc/trpc-error-handler';

export const historiqueErrorConfig: TrpcErrorHandlerConfig<never> = {
  commonErrors: {
    UNAUTHORIZED: {
      code: 'FORBIDDEN',
      messageFromCause: true,
    },
  },
};

export const HistoriqueErrorEnum = createErrorsEnum();
export type HistoriqueError = keyof typeof HistoriqueErrorEnum;
