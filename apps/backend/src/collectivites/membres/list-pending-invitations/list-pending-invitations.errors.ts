import {
  createErrorsEnum,
  TrpcErrorHandlerConfig,
} from '@tet/backend/utils/trpc/trpc-error-handler';

export const listPendingInvitationsErrorConfig:
  TrpcErrorHandlerConfig<never> = {
  commonErrors: {
    UNAUTHORIZED: {
      code: 'FORBIDDEN',
      messageFromCause: true,
    },
  },
};

export const ListPendingInvitationsErrorEnum = createErrorsEnum();
export type ListPendingInvitationsError =
  keyof typeof ListPendingInvitationsErrorEnum;
