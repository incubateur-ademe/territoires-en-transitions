import {
  createErrorsEnum,
  TrpcErrorHandlerConfig,
} from '@tet/backend/utils/trpc/trpc-error-handler';

const specificErrors = [
  'DATE_REQUISE',
  'HORS_PERIMETRE',
  'AVANCEMENT_NOT_FOUND',
] as const;
type SpecificError = (typeof specificErrors)[number];

export const cartographieErrorConfig: TrpcErrorHandlerConfig<SpecificError> = {
  specificErrors: {
    DATE_REQUISE: {
      code: 'BAD_REQUEST',
      message: 'La date est obligatoire pour ce statut',
    },
    HORS_PERIMETRE: {
      code: 'FORBIDDEN',
      message: "Cette collectivité n'est pas dans votre périmètre",
    },
    AVANCEMENT_NOT_FOUND: {
      code: 'NOT_FOUND',
      message: 'Aucun statut déclaré pour cette collectivité',
    },
  },
};

export const CartographieErrorEnum = createErrorsEnum(specificErrors);
export type CartographieError = keyof typeof CartographieErrorEnum;
