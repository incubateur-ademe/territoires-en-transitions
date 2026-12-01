import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { CollectivitesCoreModule } from '@tet/backend/collectivites/collectivites-core.module';
import { SharedModule } from '@tet/backend/shared/shared.module';
import { LlmModule } from '@tet/backend/utils/llm/llm.module';
import { PlanToucheRepository } from './detect-plan-touche/plan-touche.repository';
import { PlanRestructurationRepository } from './plan-restructuration.repository';
import { ProposeRestructurationRepository } from './propose-restructuration/propose-restructuration.repository';
import { ProposeRestructurationService } from './propose-restructuration/propose-restructuration.service';
import { ProposeRestructurationWorker } from './propose-restructuration/propose-restructuration.worker';
import {
  PLAN_RESTRUCTURATION_JOB_OPTIONS,
  PLAN_RESTRUCTURATION_QUEUE_NAME,
} from './restructure-plan.queue';
import { ListPlanDocumentsRepository } from './select-plan-document/list-plan-documents.repository';

// AiPlanImportModule importe PlanModule, qui importe ce module : les imports en
// cours se comptent donc ici, sans AiPlanImportJobRepository.
@Module({
  imports: [
    LlmModule,
    SharedModule,
    CollectivitesCoreModule,
    BullModule.registerQueue({
      name: PLAN_RESTRUCTURATION_QUEUE_NAME,
      defaultJobOptions: PLAN_RESTRUCTURATION_JOB_OPTIONS,
    }),
  ],
  providers: [
    PlanRestructurationRepository,
    ListPlanDocumentsRepository,
    PlanToucheRepository,
    ProposeRestructurationRepository,
    ProposeRestructurationService,
    ProposeRestructurationWorker,
  ],
  exports: [
    PlanRestructurationRepository,
    ListPlanDocumentsRepository,
    PlanToucheRepository,
    ProposeRestructurationService,
  ],
})
export class RestructurePlanModule {}
