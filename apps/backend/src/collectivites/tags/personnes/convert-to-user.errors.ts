import { referentielNotWritableTrpcErrorEntry } from '../../collectivite-referentiel-mode/referentiel-mode-guard.errors';
import {
  createErrorsEnum,
  TrpcErrorHandlerConfig,
} from '@tet/backend/utils/trpc/trpc-error-handler';

const specificErrors = [
  'USER_NOT_MEMBER',
  'TAG_COLLECTIVITE_MISMATCH',
  'RATTACHEMENTS_CHANGED',
  'RATTACHEMENTS_INACCESSIBLES',
  'INVITATION_PENDING',
  'SAME_PERSONNE',
  'REFERENTIEL_NOT_WRITABLE',
] as const;
type SpecificError = (typeof specificErrors)[number];

export const convertToUserErrorConfig: TrpcErrorHandlerConfig<SpecificError> = {
  specificErrors: {
    ...referentielNotWritableTrpcErrorEntry,
    USER_NOT_MEMBER: {
      code: 'BAD_REQUEST',
      messageFromCause: true,
    },
    TAG_COLLECTIVITE_MISMATCH: {
      code: 'BAD_REQUEST',
      message: 'Un tag est introuvable dans cette collectivité.',
    },
    RATTACHEMENTS_CHANGED: { code: 'CONFLICT' },
    RATTACHEMENTS_INACCESSIBLES: { code: 'CONFLICT' },
    INVITATION_PENDING: {
      code: 'CONFLICT',
      message: 'Un tag est déjà associé à une invitation en attente.',
    },
    SAME_PERSONNE: {
      code: 'BAD_REQUEST',
      message: 'Choisissez un autre tag ou un autre compte.',
    },
  },
};

export const ConvertToUserErrorEnum = createErrorsEnum(specificErrors);
export type ConvertToUserError = keyof typeof ConvertToUserErrorEnum;
