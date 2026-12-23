import { forwardRef, Module } from '@nestjs/common';
import { FicheCandidateRepository } from '@tet/backend/collectivites/analysis/analyze-fiches/fiche-candidate.repository';
import { FicheTextRepository } from '@tet/backend/collectivites/analysis/analyze-fiches/fiche-text.repository';
import AxeService from '@tet/backend/plans/fiches/axe.service';
import { CreateFicheService } from '@tet/backend/plans/fiches/create-fiche/create-fiche.service';
import { ExportPlanController } from '@tet/backend/plans/fiches/export/export-plan.controller';
import { FicheActionBudgetRouter } from '@tet/backend/plans/fiches/fiche-action-budget/fiche-action-budget.router';
import { FicheActionBudgetService } from '@tet/backend/plans/fiches/fiche-action-budget/fiche-action-budget.service';
import { FicheActionRepository } from '@tet/backend/plans/fiches/fiche-action.repository';
import { FichesRouter } from '@tet/backend/plans/fiches/fiches.router';
import { ListFichesRouter } from '@tet/backend/plans/fiches/list-fiches/list-fiches.router';
import ListFichesService from '@tet/backend/plans/fiches/list-fiches/list-fiches.service';
import PlanActionsService from '@tet/backend/plans/fiches/plan-actions.service';
import { ShareFicheService } from '@tet/backend/plans/fiches/share-fiches/share-fiche.service';
import { GetActionModule } from '@tet/backend/referentiels/get-action/get-action.module';
import { NotificationsModule } from '@tet/backend/utils/notifications/notifications.module';
import { TransactionModule } from '@tet/backend/utils/transaction/transaction.module';
import { CollectivitesModule } from '../../collectivites/collectivites.module';
import { ListCollectiviteIndicateursModule } from '../../indicateurs/indicateurs/list-collectivite-indicateurs/list-collectivite-indicateurs.module';
import { ActionDefinitionsModule } from '../../referentiels/action-definitions/action-definitions.module';
import { AxeModule } from '../axes/axe.module';
import { PlansUtilsModule } from '../utils/plans-utils.module';
import { AddAnnexeRepository } from './add-annexe/add-annexe.repository';
import { AddAnnexeRouter } from './add-annexe/add-annexe.router';
import { AddAnnexeService } from './add-annexe/add-annexe.service';
import { BulkEditRouter } from './bulk-edit/bulk-edit.router';
import { BulkEditService } from './bulk-edit/bulk-edit.service';
import { CountByRouter } from './count-by/count-by.router';
import { CountByService } from './count-by/count-by.service';
import { CreateFicheRouter } from './create-fiche/create-fiche.router';
import { DeleteFicheRouter } from './delete-fiche/delete-fiche.router';
import { DeleteFicheService } from './delete-fiche/delete-fiche.service';
import { DuplicateFicheRouter } from './duplicate-fiche/duplicate-fiche.router';
import { DuplicateFicheService } from './duplicate-fiche/duplicate-fiche.service';
import { ExportService } from './export/export.service';
import { FicheActionEtapeRouter } from './fiche-action-etape/fiche-action-etape.router';
import { FicheActionEtapeService } from './fiche-action-etape/fiche-action-etape.service';
import { FicheActionPdfExportRouter } from './fiche-action-pdf-export/fiche-action-pdf-export.router';
import { FicheActionPdfExportService } from './fiche-action-pdf-export/fiche-action-pdf-export.service';
import { FicheExportPayloadService } from './fiche-action-pdf-export/fiche-export-payload.service';
import { PdfRendererService } from './fiche-action-pdf-export/pdf-renderer.service';
import FicheActionPermissionsService from './fiche-action-permissions.service';
import { FicheAnnexesRepository } from './fiche-annexes/fiche-annexes.repository';
import { FicheAnnexesRouter } from './fiche-annexes/fiche-annexes.router';
import { FicheAnnexesService } from './fiche-annexes/fiche-annexes.service';
import { FicheDuplicationService } from './fiche-duplication/fiche-duplication.service';
import { CommunsSecteursApiService } from './fiche-secteurs/communs-secteurs-api.service';
import { CompleteFicheSecteursService } from './fiche-secteurs/complete-fiche-secteurs.service';
import { FicheSecteursAttributionRepository } from './fiche-secteurs/fiche-secteurs-attribution.repository';
import { FicheSecteursEligibiliteRepository } from './fiche-secteurs/fiche-secteurs-eligibilite.repository';
import { GetFicheSecteursRouter } from './fiche-secteurs/get-fiche-secteurs.router';
import { GetFicheSecteursService } from './fiche-secteurs/get-fiche-secteurs.service';
import { ListPlanFichesSecteursAVerifierRepository } from './fiche-secteurs/list-plan-fiches-secteurs-a-verifier.repository';
import { ListPlanFichesSecteursAVerifierRouter } from './fiche-secteurs/list-plan-fiches-secteurs-a-verifier.router';
import { ListPlanFichesSecteursAVerifierService } from './fiche-secteurs/list-plan-fiches-secteurs-a-verifier.service';
import { ListPlanSecteursCountsRepository } from './fiche-secteurs/list-plan-secteurs-counts.repository';
import { ListPlanSecteursCountsRouter } from './fiche-secteurs/list-plan-secteurs-counts.router';
import { ListPlanSecteursCountsService } from './fiche-secteurs/list-plan-secteurs-counts.service';
import { PlanFichesSecteursRepository } from './fiche-secteurs/plan-fiches-secteurs.repository';
import { UpsertFicheSecteursRouter } from './fiche-secteurs/upsert-fiche-secteurs.router';
import { UpsertFicheSecteursService } from './fiche-secteurs/upsert-fiche-secteurs.service';
import { ListFichesBelongingToPlansRepository } from './list-fiches/list-fiches-belonging-to-plans.repository';
import { ListFichesBudgetRepository } from './list-fiches/list-fiches-budget.repository';
import { ListFichesFiltersRepository } from './list-fiches/list-fiches-filters.repository';
import { ListFichesRelationsRepository } from './list-fiches/list-fiches-relations.repository';
import { ListFichesRepository } from './list-fiches/list-fiches.repository';
import { GeneratePiloteNotificationContentService } from './notify-pilote/generate-pilote-notification-content.service';
import { NotifyPiloteService } from './notify-pilote/notify-pilote.service';
import { FicheActionLinkRepository } from './update-fiche/fiche-action-link.repository';
import { FicheActionLinkService } from './update-fiche/fiche-action-link.service';
import { UpdateFicheRouter } from './update-fiche/update-fiche.router';
import UpdateFicheService from './update-fiche/update-fiche.service';
import { UpdateSousActionsOrdreRouter } from './update-sous-actions-ordre/update-sous-actions-ordre.router';
import { UpdateSousActionsOrdreService } from './update-sous-actions-ordre/update-sous-actions-ordre.service';

@Module({
  imports: [
    PlansUtilsModule,
    forwardRef(() => CollectivitesModule),
    NotificationsModule,
    TransactionModule,
    GetActionModule,
    AxeModule,
    ActionDefinitionsModule,
    ListCollectiviteIndicateursModule,
  ],
  controllers: [ExportPlanController],
  providers: [
    PlanActionsService,
    FicheActionRepository,
    { provide: FicheCandidateRepository, useExisting: FicheActionRepository },
    { provide: FicheTextRepository, useExisting: FicheActionRepository },
    FicheActionPermissionsService,
    ShareFicheService,
    AxeService,
    ListFichesBudgetRepository,
    ListFichesBelongingToPlansRepository,
    ListFichesFiltersRepository,
    ListFichesRelationsRepository,
    ListFichesRepository,
    ListFichesService,
    ListFichesRouter,
    CountByService,
    CountByRouter,
    BulkEditService,
    BulkEditRouter,
    DeleteFicheService,
    DeleteFicheRouter,
    DuplicateFicheService,
    DuplicateFicheRouter,
    UpdateFicheService,
    UpdateFicheRouter,
    UpdateSousActionsOrdreService,
    UpdateSousActionsOrdreRouter,
    FicheActionLinkRepository,
    FicheActionLinkService,
    FicheActionEtapeService,
    FicheActionEtapeRouter,
    ExportService,
    FicheActionBudgetService,
    FicheActionBudgetRouter,
    CreateFicheService,
    CreateFicheRouter,
    AddAnnexeRepository,
    AddAnnexeService,
    AddAnnexeRouter,
    FicheAnnexesRepository,
    FicheAnnexesService,
    FicheAnnexesRouter,
    FicheDuplicationService,
    CommunsSecteursApiService,
    FicheSecteursAttributionRepository,
    FicheSecteursEligibiliteRepository,
    CompleteFicheSecteursService,
    GetFicheSecteursService,
    GetFicheSecteursRouter,
    UpsertFicheSecteursService,
    UpsertFicheSecteursRouter,
    PlanFichesSecteursRepository,
    ListPlanSecteursCountsRepository,
    ListPlanSecteursCountsService,
    ListPlanSecteursCountsRouter,
    ListPlanFichesSecteursAVerifierRepository,
    ListPlanFichesSecteursAVerifierService,
    ListPlanFichesSecteursAVerifierRouter,
    FichesRouter,
    NotifyPiloteService,
    GeneratePiloteNotificationContentService,
    FicheExportPayloadService,
    PdfRendererService,
    FicheActionPdfExportService,
    FicheActionPdfExportRouter,
  ],
  exports: [
    FicheActionPermissionsService,
    AxeService,
    PlanActionsService,

    FicheActionEtapeService,
    FicheActionEtapeRouter,
    BulkEditRouter,
    FicheActionBudgetService,
    FicheActionBudgetRouter,
    FicheActionPdfExportRouter,
    FichesRouter,

    ListFichesService,
    ListFichesRouter,
    ListFichesBudgetRepository,
    ListFichesBelongingToPlansRepository,
    CountByService,
    CreateFicheService,
    CreateFicheRouter,
    AddAnnexeService,
    AddAnnexeRouter,
    FicheAnnexesService,
    FicheAnnexesRouter,
    FicheDuplicationService,

    UpdateFicheService,
    UpdateFicheRouter,
    FicheActionLinkRepository,
    FicheActionLinkService,
    FicheActionRepository,
    FicheCandidateRepository,
    FicheTextRepository,

    DeleteFicheService,
    DeleteFicheRouter,
    DuplicateFicheService,
    DuplicateFicheRouter,

    CompleteFicheSecteursService,
    FicheSecteursEligibiliteRepository,
    FicheSecteursAttributionRepository,
    ListPlanSecteursCountsRepository,
  ],
})
export class FichesModule {}
