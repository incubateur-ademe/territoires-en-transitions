import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { AI_PLAN_IMPORT_LOCK_DURATION_MS } from '@tet/backend/plans/ai-plan-import/ai-plan-import.queue';
import { DelayedError, Job, UnrecoverableError } from 'bullmq';
import {
  PLAN_RESTRUCTURATION_QUEUE_NAME,
  PLAN_RESTRUCTURATION_RETRY_DELAY_MS,
  type PlanRestructurationJobData,
} from '../restructure-plan.queue';
import { ApplyRestructurationService } from '../apply-restructuration/apply-restructuration.service';
import { ProposeRestructurationRepository } from './propose-restructuration.repository';
import { ProposeRestructurationService } from './propose-restructuration.service';

@Processor(PLAN_RESTRUCTURATION_QUEUE_NAME, {
  concurrency: 1,
  lockDuration: AI_PLAN_IMPORT_LOCK_DURATION_MS,
})
export class ProposeRestructurationWorker extends WorkerHost {
  private readonly logger = new Logger(ProposeRestructurationWorker.name);

  constructor(
    private readonly service: ProposeRestructurationService,
    private readonly repository: ProposeRestructurationRepository,
    private readonly applyService: ApplyRestructurationService
  ) {
    super();
  }

  async process(
    job: Job<PlanRestructurationJobData>,
    token?: string
  ): Promise<void> {
    // Les imports des utilisateurs passent avant : le modèle est partagé.
    const importsInFlight = await this.repository.countImportsInFlight();
    if (importsInFlight > 0) {
      // Un import bloqué retarderait la file sans fin : le dire à chaque report.
      this.logger.warn(
        `Plan ${job.data.planId}: proposition reportée de ${
          PLAN_RESTRUCTURATION_RETRY_DELAY_MS / 1000
        } s, ${importsInFlight} import(s) IA en cours`
      );
      await job.moveToDelayed(
        Date.now() + PLAN_RESTRUCTURATION_RETRY_DELAY_MS,
        token
      );
      throw new DelayedError();
    }

    await this.run(job.data);
  }

  async run({ planId, autoApply }: PlanRestructurationJobData): Promise<void> {
    const proposed = await this.service.propose(planId);
    if (!proposed.success) {
      throw new UnrecoverableError(proposed.error);
    }
    if (!autoApply || proposed.data.status !== 'proposee') return;

    const applied = await this.applyService.apply(planId);
    if (!applied.success) {
      throw new UnrecoverableError(applied.error);
    }
  }
}
