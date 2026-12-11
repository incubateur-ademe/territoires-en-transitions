import {
  createErrorsEnum,
  TrpcErrorHandlerConfig,
} from '@tet/backend/utils/trpc/trpc-error-handler';
import { EXPORT_DOSSIERS_MAX_DEPOTS } from './export-dossiers.rules';

const specificErrors = ['TOO_MANY_DEPOTS', 'EXPORT_DOSSIERS_ERROR'] as const;
type SpecificError = (typeof specificErrors)[number];

export const exportDossiersErrorConfig: TrpcErrorHandlerConfig<SpecificError> =
  {
    commonErrors: {
      UNAUTHORIZED: {
        code: 'FORBIDDEN',
        message:
          "Vous n'avez pas les permissions nécessaires pour exporter les dossiers de ce service.",
      },
    },
    specificErrors: {
      TOO_MANY_DEPOTS: {
        code: 'PAYLOAD_TOO_LARGE',
        message: `L'export est limité à ${EXPORT_DOSSIERS_MAX_DEPOTS} dépôts : resserrez les filtres de la liste.`,
      },
      EXPORT_DOSSIERS_ERROR: {
        code: 'INTERNAL_SERVER_ERROR',
        message: "L'export des dossiers n'a pas pu être généré, réessayez.",
      },
    },
  };

export const ExportDossiersErrorEnum = createErrorsEnum(specificErrors);
export type ExportDossiersError = keyof typeof ExportDossiersErrorEnum;
