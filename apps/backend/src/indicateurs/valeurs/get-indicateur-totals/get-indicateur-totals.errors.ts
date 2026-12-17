import { type CommonError } from '@tet/backend/utils/trpc/common-errors';
import { TrpcErrorHandlerConfig } from '@tet/backend/utils/trpc/trpc-error-handler';

type SpecificError = 'SEGMENTATION_UNAVAILABLE';

export const getIndicateurTotalsErrorConfig: TrpcErrorHandlerConfig<SpecificError> =
  {
    specificErrors: {
      SEGMENTATION_UNAVAILABLE: {
        code: 'NOT_FOUND',
        message:
          "Cette segmentation n'existe pas parmi les sous-indicateurs de l'indicateur",
      },
    },
  };

export type GetIndicateurTotalsError =
  | SpecificError
  | Extract<CommonError, 'UNAUTHORIZED' | 'NOT_FOUND' | 'DATABASE_ERROR'>;
