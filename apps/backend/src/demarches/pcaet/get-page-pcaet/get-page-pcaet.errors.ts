import {
  createErrorsEnum,
  TrpcErrorHandlerConfig,
} from '@tet/backend/utils/trpc/trpc-error-handler';

const specificErrors = ['PCAET_NOT_FOUND'] as const;
type SpecificError = (typeof specificErrors)[number];

export const getPagePcaetErrorConfig: TrpcErrorHandlerConfig<SpecificError> = {
  specificErrors: {
    PCAET_NOT_FOUND: {
      code: 'NOT_FOUND',
      message: "Le PCAET demandé n'a pas été trouvé",
    },
  },
};

export const GetPagePcaetErrorEnum = createErrorsEnum(specificErrors);
export type GetPagePcaetError = keyof typeof GetPagePcaetErrorEnum;
