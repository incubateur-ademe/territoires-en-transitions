import { Injectable } from '@nestjs/common';
import { TrpcService } from '@tet/backend/utils/trpc/trpc.service';
import { AddAnnexeRouter } from './add-annexe/add-annexe.router';
import { BulkEditRouter } from './bulk-edit/bulk-edit.router';
import { CountByRouter } from './count-by/count-by.router';
import { CreateFicheRouter } from './create-fiche/create-fiche.router';
import { DeleteFicheRouter } from './delete-fiche/delete-fiche.router';
import { DuplicateFicheRouter } from './duplicate-fiche/duplicate-fiche.router';
import { FicheActionBudgetRouter } from './fiche-action-budget/fiche-action-budget.router';
import { FicheActionEtapeRouter } from './fiche-action-etape/fiche-action-etape.router';
import { FicheActionPdfExportRouter } from './fiche-action-pdf-export/fiche-action-pdf-export.router';
import { FicheAnnexesRouter } from './fiche-annexes/fiche-annexes.router';
import { GetFicheSecteursRouter } from './fiche-secteurs/get-fiche-secteurs.router';
import { ListPlanFichesSecteursAVerifierRouter } from './fiche-secteurs/list-plan-fiches-secteurs-a-verifier.router';
import { ListPlanSecteursCountsRouter } from './fiche-secteurs/list-plan-secteurs-counts.router';
import { UpsertFicheSecteursRouter } from './fiche-secteurs/upsert-fiche-secteurs.router';
import { ListFichesRouter } from './list-fiches/list-fiches.router';
import { UpdateFicheRouter } from './update-fiche/update-fiche.router';
import { UpdateSousActionsOrdreRouter } from './update-sous-actions-ordre/update-sous-actions-ordre.router';

@Injectable()
export class FichesRouter {
  constructor(
    private readonly trpc: TrpcService,
    private readonly listFichesRouter: ListFichesRouter,
    private readonly ficheAnnexesRouter: FicheAnnexesRouter,
    private readonly updateFicheRouter: UpdateFicheRouter,
    private readonly updateSousActionsOrdreRouter: UpdateSousActionsOrdreRouter,
    private readonly createFicheRouter: CreateFicheRouter,
    private readonly addAnnexeRouter: AddAnnexeRouter,
    private readonly deleteFicheRouter: DeleteFicheRouter,
    private readonly duplicateFicheRouter: DuplicateFicheRouter,
    private readonly countByRouter: CountByRouter,
    private readonly bulkEditRouter: BulkEditRouter,
    private readonly ficheActionEtapeRouter: FicheActionEtapeRouter,
    private readonly ficheActionBudgetRouter: FicheActionBudgetRouter,
    private readonly ficheActionPdfExportRouter: FicheActionPdfExportRouter,
    private readonly getFicheSecteursRouter: GetFicheSecteursRouter,
    private readonly upsertFicheSecteursRouter: UpsertFicheSecteursRouter,
    private readonly listPlanSecteursCountsRouter: ListPlanSecteursCountsRouter,
    private readonly listPlanFichesSecteursAVerifierRouter: ListPlanFichesSecteursAVerifierRouter
  ) {}

  router = this.trpc.mergeRouters(
    this.listFichesRouter.router,
    this.ficheAnnexesRouter.router,
    this.createFicheRouter.router,
    this.addAnnexeRouter.router,
    this.updateFicheRouter.router,
    this.updateSousActionsOrdreRouter.router,
    this.deleteFicheRouter.router,
    this.duplicateFicheRouter.router,

    this.countByRouter.router,
    this.bulkEditRouter.router,
    this.ficheActionEtapeRouter.router,
    this.ficheActionBudgetRouter.router,
    this.ficheActionPdfExportRouter.router,
    this.getFicheSecteursRouter.router,
    this.upsertFicheSecteursRouter.router,
    this.listPlanSecteursCountsRouter.router,
    this.listPlanFichesSecteursAVerifierRouter.router
  );

  createCaller = this.trpc.createCallerFactory(this.router);
}
