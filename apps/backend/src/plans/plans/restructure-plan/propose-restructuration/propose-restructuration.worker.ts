import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { AI_PLAN_IMPORT_LOCK_DURATION_MS } from '@tet/backend/plans/ai-plan-import/ai-plan-import.queue';
import ConfigurationService from '@tet/backend/utils/config/configuration.service';
import { DelayedError, Job, UnrecoverableError } from 'bullmq';
import { ApplyRestructurationService } from '../apply-restructuration/apply-restructuration.service';
import { PlanRestructurationRepository } from '../plan-restructuration.repository';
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
  private readonly logger = new Logger(ProposeRestructurationWorker.name);

  constructor(
    private readonly service: ProposeRestructurationService,
    private readonly repository: ProposeRestructurationRepository,
    private readonly applyService: ApplyRestructurationService,
    private readonly restructurations: PlanRestructurationRepository,
    private readonly configuration: ConfigurationService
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

  async run({
    planId,
    autoApply,
    enqueuedAt,
  }: PlanRestructurationJobData): Promise<void> {
    if (!(await this.isCurrentJob(planId, enqueuedAt))) return;

    // Le job a pu être accepté sous Albert puis repris après un redémarrage sous un autre fournisseur.
    const provider = this.configuration.get('LLM_PROVIDER');
    if (provider !== 'albert') {
      this.logger.error(
        `Plan ${planId}: proposition refusée, fournisseur ${provider}`
      );
      await this.restructurations.markEchec(
        planId,
        'erreur_modele',
        `fournisseur de modèle non autorisé : ${provider}`,
        'en_file',
        enqueuedAt
      );
      return;
    }

    const proposed = await this.service.propose(planId, {
      generation: enqueuedAt,
    });
    if (!proposed.success) {
      throw new UnrecoverableError(proposed.error);
    }
    if (!autoApply || proposed.data.status !== 'proposee') return;
    if (!(await this.isCurrentJob(planId, enqueuedAt))) return;

    const applied = await this.applyService.apply(planId, {
      generation: enqueuedAt,
    });
    // Ligne remise en file ou appliquée entre-temps : rien n'a été écrit.
    if (!applied.success && applied.error === 'NOT_PROPOSED') {
      this.logger.warn(`Plan ${planId}: proposition plus applicable, ignorée`);
      return;
    }
    if (!applied.success) {
      throw new UnrecoverableError(applied.error);
    }
  }

  /** Une remise en file postérieure a son propre job : celui-ci ne fait plus rien. */
  private async isCurrentJob(
    planId: number,
    enqueuedAt: string
  ): Promise<boolean> {
    if (await this.restructurations.isGeneration(planId, enqueuedAt)) {
      return true;
    }
    this.logger.warn(
      `Plan ${planId}: job périmé (mis en file le ${enqueuedAt}), ignoré`
    );
    return false;
  }
}
