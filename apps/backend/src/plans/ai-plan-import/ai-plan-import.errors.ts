import { createErrorsEnum } from '@tet/backend/utils/trpc/trpc-error-handler';

export const AiPlanImportSpecificErrors = [
  'ELECTRIFICATION_REQUIRES_DEDICATED_IMPORT',
  'CREATE_JOB_ERROR',
  'GET_JOB_ERROR',
  'UPDATE_JOB_ERROR',
  'JOB_NOT_FOUND',
  'IN_FLIGHT_JOB_EXISTS',
  'USER_IN_FLIGHT_JOB_EXISTS',
  'DAILY_QUOTA_EXCEEDED',
  'TOO_MANY_IN_FLIGHT_JOBS',
  'UNSUPPORTED_FILE_TYPE',
  'UNSUPPORTED_ELECTRIFICATION_FILE_TYPE',
  'FILE_TOO_LARGE',
  'UNKNOWN_PLAN_TYPE',
  'UNKNOWN_IMPORT_PROFILE',
  'IMPORT_PROFILE_PLAN_TYPE_MISMATCH',
  'IMPORT_PROFILE_UNAVAILABLE',
  'UNSUPPORTED_IMPORT_CONTRACT',
  'INVALID_CHECKPOINT',
  'STORAGE_ERROR',
  'SOURCE_NOT_CONFIDENTIAL',
  'CREATE_PLAN_ERROR',
  'ALREADY_IMPORTED',
  'JOB_NOT_RESUMABLE',
  'IMPORT_NOT_AWAITING_ANSWER',
  'ANSWER_MISMATCH',
  'UNAUTHORIZED',
] as const;

export type AiPlanImportSpecificError =
  (typeof AiPlanImportSpecificErrors)[number];

/** Messages partagés entre les réponses API et les échecs persistés des jobs. */
export const aiPlanImportErrorMessages = {
  UNSUPPORTED_IMPORT_CONTRACT:
    "Ce profil ou cette version d'import n'est pas pris en charge",
  INVALID_CHECKPOINT:
    'Le point de reprise de cet import est invalide ou incompatible',
} as const satisfies Partial<Record<AiPlanImportSpecificError, string>>;

/** Échecs des jobs affichés dans l'historique, distincts des erreurs de l'API. */
export const aiPlanImportJobErrorMessages = {
  IMPORT_NOT_ALLOWED:
    'Les conditions requises pour poursuivre cet import ne sont plus remplies',
  WORKER_ATTEMPT_UNRECORDED: 'Le passage du worker ne peut pas être enregistré',
  CHECKPOINT_UNREADABLE:
    "Lecture du point de reprise impossible : l'import n'a pas pu reprendre",
  CHECKPOINT_UNUSABLE:
    "Ce point de reprise ne correspond plus au modèle configuré : relancez l'import",
  SOURCE_UNREADABLE: 'Document source illisible depuis le stockage',
  PLAN_MARK_FAILED: 'Marquage du plan importé impossible',
  JOB_COMPLETION_FAILED: 'Enregistrement du job terminé impossible',
  IMPORT_FAILED: 'Import impossible',
  QUESTION_EXPIRED:
    "Sans réponse aux précisions demandées, l'import a été arrêté",
  QUESTION_UNRECORDED:
    "Les précisions demandées n'ont pas pu être enregistrées : relancez l'import",
} as const;

export const AiPlanImportErrorEnum = createErrorsEnum(
  AiPlanImportSpecificErrors
);

export type AiPlanImportError = keyof typeof AiPlanImportErrorEnum;
