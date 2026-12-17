import {
  createErrorsEnum,
  TrpcErrorHandlerConfig,
} from '@tet/backend/utils/trpc/trpc-error-handler';
import {
  demarchePcaetTransitionErrorConfig,
  demarchePcaetTransitionErrors,
} from '../shared/demarche-pcaet-transition.errors';

const specificErrors = [...demarchePcaetTransitionErrors] as const;
type SpecificError = (typeof specificErrors)[number];

export const declarerInstruitHorsPlateformeErrorConfig: TrpcErrorHandlerConfig<SpecificError> =
  { specificErrors: demarchePcaetTransitionErrorConfig };

export const DeclarerInstruitHorsPlateformeErrorEnum =
  createErrorsEnum(specificErrors);
export type DeclarerInstruitHorsPlateformeError =
  keyof typeof DeclarerInstruitHorsPlateformeErrorEnum;
