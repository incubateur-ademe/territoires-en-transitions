import { Processor, WorkerHost } from '@nestjs/bullmq';
import { AI_PLAN_IMPORT_LOCK_DURATION_MS } from '@tet/backend/plans/ai-plan-import/ai-plan-import.queue';
import { DelayedError, Job, UnrecoverableError } from 'bullmq';
import {
  PLAN_RESTRUCTURATION_QUEUE_NAME,
  PLAN_RESTRUCTURATION_RETRY_DELAY_MS,
  type PlanRestructurationJobData,
} from '../restructure-plan.queue';
import { ProposeRestructurationRepository } from './propose-restructuration.repository';
import { ProposeRestructurationService } from './propose-restructuration.service';

@Processor(PLAN_RESTRUCTURATION_QUEUE_NAME, {
  concurrency: 1,
  lockDuration: AI_PLAN_IMPORT_LOCK_DURATION_MS,
})
export class ProposeRestructurationWorker extends WorkerHost {
  constructor(
    private readonly service: ProposeRestructurationService,
    private readonly repository: ProposeRestructurationRepository
  ) {
    super();
  }

  async process(
    job: Job<PlanRestructurationJobData>,
    token?: string
  ): Promise<void> {
    // Les imports des utilisateurs passent avant : le modèle est partagé.
    if ((await this.repository.countImportsInFlight()) > 0) {
      await job.moveToDelayed(
        Date.now() + PLAN_RESTRUCTURATION_RETRY_DELAY_MS,
        token
      );
      throw new DelayedError();
    }

    const result = await this.service.propose(job.data.planId);
    if (!result.success) {
      throw new UnrecoverableError(result.error);
    }
  }
}
