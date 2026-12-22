import {
  createErrorsEnum,
  TrpcErrorHandlerConfig,
} from '@tet/backend/utils/trpc/trpc-error-handler';

const specificErrors = [
  'IMPERSONATION_SESSION_ID_MISSING',
  'IMPERSONATION_TARGET_NOT_FOUND',
  'IMPERSONATION_TARGET_IS_SELF',
  'IMPERSONATION_TARGET_IS_SUPPORT',
] as const;
type SpecificError = (typeof specificErrors)[number];

export const impersonationErrorConfig: TrpcErrorHandlerConfig<SpecificError> = {
  specificErrors: {
    IMPERSONATION_SESSION_ID_MISSING: {
      code: 'FORBIDDEN',
      message:
        "Seule une session de connexion à l'application peut se connecter en tant qu'un autre utilisateur",
    },
    IMPERSONATION_TARGET_NOT_FOUND: {
      code: 'NOT_FOUND',
      message: "Aucun compte actif n'a cette adresse e-mail",
    },
    IMPERSONATION_TARGET_IS_SELF: {
      code: 'BAD_REQUEST',
      message: 'Impossible de se connecter en tant que soi-même',
    },
    IMPERSONATION_TARGET_IS_SUPPORT: {
      code: 'FORBIDDEN',
      message: "Impossible de se connecter en tant qu'un compte support",
    },
  },
};

export const ImpersonationErrorEnum = createErrorsEnum(specificErrors);
export type ImpersonationError = keyof typeof ImpersonationErrorEnum;
