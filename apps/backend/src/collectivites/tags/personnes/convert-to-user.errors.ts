import {
  createErrorsEnum,
  TrpcErrorHandlerConfig,
} from '@tet/backend/utils/trpc/trpc-error-handler';

const specificErrors = ['USER_NOT_MEMBER', 'TAG_COLLECTIVITE_MISMATCH'] as const;
type SpecificError = (typeof specificErrors)[number];

export const convertToUserErrorConfig: TrpcErrorHandlerConfig<SpecificError> = {
  commonErrors: {
    UNAUTHORIZED: { code: 'FORBIDDEN', messageFromCause: true },
  },
  specificErrors: {
    USER_NOT_MEMBER: {
      code: 'BAD_REQUEST',
      messageFromCause: true,
    },
    TAG_COLLECTIVITE_MISMATCH: {
      code: 'BAD_REQUEST',
      messageFromCause: true,
    },
  },
};

export const ConvertToUserErrorEnum = createErrorsEnum(specificErrors);
export type ConvertToUserError = keyof typeof ConvertToUserErrorEnum;
