import { CONSOLIDATION_SCORE_THRESHOLD } from '../../ai-plan-import/pipeline/consolidate-actions/select-low-score-actions';

/** Compte système au nom duquel la restructuration écrit. */
export const RESTRUCTURE_PLAN_ACTOR_ID = '00000000-0000-0000-0000-000000000001';

/** Les fiches reprises sont écrites dans le quart d'heure qui suit leur plan. */
const PLAN_REPRIS_IMPORT_WINDOW_MS = 15 * 60 * 1000;

/** Référence de la règle « plan touché » tant que rien n'est appliqué. */
export const planRepriseReference = (planCreatedAt: string): Date =>
  new Date(new Date(planCreatedAt).getTime() + PLAN_REPRIS_IMPORT_WINDOW_MS);

/** Une ligne `en_file` plus ancienne a perdu son job : `enqueue` la reprend. */
export const RESTRUCTURATION_EN_FILE_STALE_MS = 60 * 60 * 1000;

/** Part minimale de fiches rapprochées pour proposer sans relecture. */
export const RESTRUCTURATION_MIN_COVERAGE = 0.6;

export const ENRICHMENT_MIN_CONFIDENCE = CONSOLIDATION_SCORE_THRESHOLD;
