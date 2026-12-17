import {
  createErrorsEnum,
  TrpcErrorHandlerConfig,
} from '@tet/backend/utils/trpc/trpc-error-handler';

const specificErrors = [
  'PCAET_NOT_FOUND',
  'DOCUMENT_NOT_FOUND',
  'DOCUMENT_URL_ERROR',
] as const;
type SpecificError = (typeof specificErrors)[number];

export const getPagePcaetDocumentsErrorConfig: TrpcErrorHandlerConfig<SpecificError> =
  {
    specificErrors: {
      PCAET_NOT_FOUND: {
        code: 'NOT_FOUND',
        message: "Le PCAET demandé n'a pas été trouvé",
      },
      DOCUMENT_NOT_FOUND: {
        code: 'NOT_FOUND',
        message: "Le document n'a pas été trouvé dans ce PCAET",
      },
      DOCUMENT_URL_ERROR: {
        code: 'INTERNAL_SERVER_ERROR',
        message: "Le lien de téléchargement n'a pas pu être généré",
      },
    },
  };

export const GetPagePcaetDocumentsErrorEnum = createErrorsEnum(specificErrors);
export type GetPagePcaetDocumentsError =
  keyof typeof GetPagePcaetDocumentsErrorEnum;
