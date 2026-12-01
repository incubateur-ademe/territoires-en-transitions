import {
  createErrorsEnum,
  TrpcErrorHandlerConfig,
} from '@tet/backend/utils/trpc/trpc-error-handler';

export const listMembresErrorConfig: TrpcErrorHandlerConfig<never> = {
  commonErrors: {
    UNAUTHORIZED: {
      code: 'FORBIDDEN',
      messageFromCause: true,
    },
    NOT_FOUND: {
      code: 'NOT_FOUND',
      messageFromCause: true,
    },
  },
};

export const ListMembresErrorEnum = createErrorsEnum();
export type ListMembresError = keyof typeof ListMembresErrorEnum;
