import { TrpcErrorHandlerConfig } from '@tet/backend/utils/trpc/trpc-error-handler';
import { RestructurePlanError } from './restructure-plan.errors';

type SpecificError = Exclude<RestructurePlanError, 'DATABASE_ERROR'>;

export const restructurePlanErrorConfig: TrpcErrorHandlerConfig<SpecificError> =
  {
    specificErrors: {
      PLAN_NOT_FOUND: {
        code: 'NOT_FOUND',
        message: "Ce plan n'a pas de restructuration",
      },
      NOT_A_PLAN_REPRIS: {
        code: 'BAD_REQUEST',
        message: "Ce plan n'est pas un plan repris de Territoires & Climat",
      },
      NOT_PROPOSED: {
        code: 'BAD_REQUEST',
        message: "Aucune proposition n'attend d'être appliquée sur ce plan",
      },
      INVALID_PROPOSITION: {
        code: 'INTERNAL_SERVER_ERROR',
        message: 'La proposition enregistrée pour ce plan est illisible',
      },
      NOT_APPLIED: {
        code: 'BAD_REQUEST',
        message: "Cette restructuration n'est pas appliquée : rien à annuler",
      },
      PLAN_TOUCHED_SINCE_APPLY: {
        code: 'CONFLICT',
        message:
          'Le plan a été modifié depuis l’application : annulation refusée',
      },
    },
  };
