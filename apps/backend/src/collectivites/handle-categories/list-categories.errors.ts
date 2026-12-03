import {
  createErrorsEnum,
  TrpcErrorHandlerConfig,
} from '@tet/backend/utils/trpc/trpc-error-handler';

export const listCategoriesErrorConfig: TrpcErrorHandlerConfig<never> = {
  commonErrors: {
    UNAUTHORIZED: {
      code: 'FORBIDDEN',
      messageFromCause: true,
    },
  },
};

export const ListCategoriesErrorEnum = createErrorsEnum();
export type ListCategoriesError = keyof typeof ListCategoriesErrorEnum;
