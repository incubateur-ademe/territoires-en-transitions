import { BullModule } from '@nestjs/bullmq';
import { forwardRef, Module } from '@nestjs/common';
import { CollectivitesCoreModule } from '@tet/backend/collectivites/collectivites-core.module';
import { CollectivitesModule } from '@tet/backend/collectivites/collectivites.module';
import { UpsertAxeRepository } from '@tet/backend/plans/axes/upsert-axe/upsert-axe.repository';
import { FichesModule } from '@tet/backend/plans/fiches/fiches.module';
import { ResolveEntityService } from '@tet/backend/plans/plans/import-plan-aggregate/resolvers/resolve-entity.service';
import { SharedModule } from '@tet/backend/shared/shared.module';
import { LlmModule } from '@tet/backend/utils/llm/llm.module';
import { TransactionModule } from '@tet/backend/utils/transaction/transaction.module';
import { ApplyRestructurationRepository } from './apply-restructuration/apply-restructuration.repository';
import { ApplyRestructurationService } from './apply-restructuration/apply-restructuration.service';
import { RevertRestructurationRepository } from './revert-restructuration/revert-restructuration.repository';
import { RevertRestructurationService } from './revert-restructuration/revert-restructuration.service';
import { PlanToucheRepository } from './detect-plan-touche/plan-touche.repository';
import { ListRestructurationCandidatesRepository } from './list-restructuration-candidates.repository';
import { PlanRestructurationRepository } from './plan-restructuration.repository';
import { ProposeRestructurationRepository } from './propose-restructuration/propose-restructuration.repository';
import { ProposeRestructurationService } from './propose-restructuration/propose-restructuration.service';
import { ProposeRestructurationWorker } from './propose-restructuration/propose-restructuration.worker';
import {
  PLAN_RESTRUCTURATION_JOB_OPTIONS,
  PLAN_RESTRUCTURATION_QUEUE_NAME,
} from './restructure-plan.queue';
import { RestructurePlanRouter } from './restructure-plan.router';
import { ListPlanDocumentsRepository } from './select-plan-document/list-plan-documents.repository';

// AiPlanImportModule importe PlanModule, qui importe ce module : les imports en
// cours se comptent donc ici, sans AiPlanImportJobRepository. Pour la même
// raison, ResolveEntityService et UpsertAxeRepository (sans état) sont fournis
// ici plutôt que pris à PlanModule.
@Module({
  imports: [
    LlmModule,
    SharedModule,
    CollectivitesCoreModule,
    forwardRef(() => CollectivitesModule),
    forwardRef(() => FichesModule),
    TransactionModule,
    BullModule.registerQueue({
      name: PLAN_RESTRUCTURATION_QUEUE_NAME,
      defaultJobOptions: PLAN_RESTRUCTURATION_JOB_OPTIONS,
    }),
  ],
  providers: [
    PlanRestructurationRepository,
    ListRestructurationCandidatesRepository,
    RestructurePlanRouter,
    ListPlanDocumentsRepository,
    PlanToucheRepository,
    ProposeRestructurationRepository,
    ProposeRestructurationService,
    ProposeRestructurationWorker,
    ApplyRestructurationRepository,
    ApplyRestructurationService,
    RevertRestructurationRepository,
    RevertRestructurationService,
    ResolveEntityService,
    UpsertAxeRepository,
  ],
  exports: [
    RestructurePlanRouter,
    PlanRestructurationRepository,
    ListPlanDocumentsRepository,
    PlanToucheRepository,
    ProposeRestructurationService,
    ApplyRestructurationService,
    RevertRestructurationService,
  ],
})
export class RestructurePlanModule {}
