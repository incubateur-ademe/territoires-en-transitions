import {
  createErrorsEnum,
  TrpcErrorHandlerConfig,
} from '@tet/backend/utils/trpc/trpc-error-handler';

const specificErrors = ['USER_NOT_FOUND', 'SUPPORT_ACCOUNT_PROTECTED'] as const;
type DeleteUserSpecificError = (typeof specificErrors)[number];

export const deleteUserErrorConfig: TrpcErrorHandlerConfig<DeleteUserSpecificError> =
  {
    specificErrors: {
      USER_NOT_FOUND: {
        code: 'NOT_FOUND',
        message: "Le compte à supprimer n'existe pas",
      },
      SUPPORT_ACCOUNT_PROTECTED: {
        code: 'FORBIDDEN',
        message: 'Un compte support ne peut pas être supprimé par le support',
      },
    },
  };

export const DeleteUserErrorEnum = createErrorsEnum(specificErrors);
export type DeleteUserError = keyof typeof DeleteUserErrorEnum;
