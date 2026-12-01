import type { JobsOptions } from 'bullmq';

export const PLAN_RESTRUCTURATION_QUEUE_NAME = 'plan_restructuration_proposal';

export const PROPOSE_RESTRUCTURATION_JOB_NAME = 'propose-restructuration';

/** Délai avant de retenter quand un import IA d'utilisateur occupe le modèle. */
export const PLAN_RESTRUCTURATION_RETRY_DELAY_MS = 60_000;

export const PLAN_RESTRUCTURATION_JOB_OPTIONS: JobsOptions = {
  attempts: 1,
  removeOnComplete: { age: 3600 },
  removeOnFail: { age: 86400 },
};

export type PlanRestructurationJobData = { planId: number; autoApply: boolean };
