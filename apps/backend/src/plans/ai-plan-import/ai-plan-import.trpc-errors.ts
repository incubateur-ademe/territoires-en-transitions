import { TrpcErrorHandlerConfig } from '@tet/backend/utils/trpc/trpc-error-handler';
import { ElectrificationImportFormatRules } from '@tet/domain/plans';
import { AI_PLAN_IMPORT_MAX_JOBS_PER_COLLECTIVITE_PER_DAY } from './ai-plan-import.constants';
import {
  aiPlanImportErrorMessages,
  type AiPlanImportSpecificError,
} from './ai-plan-import.errors';

export const aiPlanImportErrorConfig: TrpcErrorHandlerConfig<AiPlanImportSpecificError> =
  {
    specificErrors: {
      ELECTRIFICATION_REQUIRES_DEDICATED_IMPORT: {
        code: 'BAD_REQUEST',
        message:
          "Utilisez le parcours d'import Électrification pour importer ce type de plan",
      },
      CREATE_JOB_ERROR: {
        code: 'INTERNAL_SERVER_ERROR',
        message: "La création du job d'import a échoué",
      },
      GET_JOB_ERROR: {
        code: 'INTERNAL_SERVER_ERROR',
        message: "La lecture du job d'import a échoué",
      },
      UPDATE_JOB_ERROR: {
        code: 'INTERNAL_SERVER_ERROR',
        message: "La mise à jour du job d'import a échoué",
      },
      JOB_NOT_FOUND: {
        code: 'NOT_FOUND',
        message: "Le job d'import demandé n'existe pas",
      },
      IN_FLIGHT_JOB_EXISTS: {
        code: 'CONFLICT',
        message: 'Un import est déjà en cours pour cette collectivité',
      },
      USER_IN_FLIGHT_JOB_EXISTS: {
        code: 'CONFLICT',
        message:
          'Vous avez déjà un import en cours ou qui attend votre réponse : terminez-le pour en lancer un autre',
      },
      IMPORT_NOT_AWAITING_ANSWER: {
        code: 'CONFLICT',
        message:
          "Cet import n'attend plus de réponse : elle a déjà été donnée ou le délai est passé",
      },
      ANSWER_MISMATCH: {
        code: 'BAD_REQUEST',
        message:
          'La réponse doit trancher chacune des précisions demandées, et elles seules',
      },
      DAILY_QUOTA_EXCEEDED: {
        code: 'TOO_MANY_REQUESTS',
        message: `La collectivité a atteint la limite de ${AI_PLAN_IMPORT_MAX_JOBS_PER_COLLECTIVITE_PER_DAY} imports sur 24 heures, veuillez réessayer plus tard`,
      },
      TOO_MANY_IN_FLIGHT_JOBS: {
        code: 'TOO_MANY_REQUESTS',
        message: "Trop d'imports en cours, veuillez réessayer plus tard",
      },
      UNSUPPORTED_FILE_TYPE: {
        code: 'BAD_REQUEST',
        message:
          'Type de fichier non supporté (PDF, DOCX, CSV ou Excel attendus)',
      },
      UNSUPPORTED_ELECTRIFICATION_FILE_TYPE: {
        code: 'BAD_REQUEST',
        message: `L'import Électrification nécessite un document ${ElectrificationImportFormatRules.label}`,
      },
      FILE_TOO_LARGE: {
        code: 'PAYLOAD_TOO_LARGE',
        message: 'Le fichier dépasse la taille maximale autorisée',
      },
      UNKNOWN_PLAN_TYPE: {
        code: 'BAD_REQUEST',
        message: 'Type de plan inconnu',
      },
      UNKNOWN_IMPORT_PROFILE: {
        code: 'BAD_REQUEST',
        message: "Profil d'import inconnu",
      },
      IMPORT_PROFILE_PLAN_TYPE_MISMATCH: {
        code: 'BAD_REQUEST',
        message:
          "Le type de plan ne correspond pas au profil d'import sélectionné",
      },
      IMPORT_PROFILE_UNAVAILABLE: {
        code: 'PRECONDITION_FAILED',
        message: "Ce profil d'import n'est pas encore disponible",
      },
      UNSUPPORTED_IMPORT_CONTRACT: {
        code: 'PRECONDITION_FAILED',
        message: aiPlanImportErrorMessages.UNSUPPORTED_IMPORT_CONTRACT,
      },
      INVALID_CHECKPOINT: {
        code: 'CONFLICT',
        message: aiPlanImportErrorMessages.INVALID_CHECKPOINT,
      },
      STORAGE_ERROR: {
        code: 'INTERNAL_SERVER_ERROR',
        message: "L'enregistrement du fichier source a échoué",
      },
      SOURCE_NOT_CONFIDENTIAL: {
        code: 'CONFLICT',
        message:
          "Ce fichier existe déjà dans la bibliothèque de la collectivité. Vérifiez son partage et passez-le en mode privé avant de relancer l'import.",
      },
      CREATE_PLAN_ERROR: {
        code: 'INTERNAL_SERVER_ERROR',
        message: 'La création du plan à importer a échoué',
      },
      ALREADY_IMPORTED: {
        code: 'CONFLICT',
        message:
          'Ce fichier a déjà été importé dans un plan de la collectivité',
      },
      JOB_NOT_RESUMABLE: {
        code: 'CONFLICT',
        message:
          'La reprise de cet import est indisponible. Consultez le compte rendu avant de réessayer.',
      },
      UNAUTHORIZED: {
        code: 'FORBIDDEN',
        message:
          "Vous n'avez pas le droit de lancer un import sur cette collectivité",
      },
    },
  };
