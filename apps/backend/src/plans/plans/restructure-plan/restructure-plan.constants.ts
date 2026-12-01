import { CONSOLIDATION_SCORE_THRESHOLD } from '../../ai-plan-import/pipeline/consolidate-actions/select-low-score-actions';

/** Compte système au nom duquel la restructuration écrit. */
export const RESTRUCTURE_PLAN_ACTOR_ID = '00000000-0000-0000-0000-000000000001';

/** Part minimale de fiches rapprochées pour proposer sans relecture. */
export const RESTRUCTURATION_MIN_COVERAGE = 0.6;

export const ENRICHMENT_MIN_CONFIDENCE = CONSOLIDATION_SCORE_THRESHOLD;
