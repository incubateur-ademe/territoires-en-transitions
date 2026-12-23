import { Injectable, Logger } from '@nestjs/common';
import { FicheCreateAuthorization } from '@tet/backend/plans/fiches/create-fiche/fiche-create-authorization';
import { FicheDuplicationService } from '@tet/backend/plans/fiches/fiche-duplication/fiche-duplication.service';
import { ListFichesQueryError } from '@tet/backend/plans/fiches/list-fiches/list-fiches.errors';
import ListFichesService from '@tet/backend/plans/fiches/list-fiches/list-fiches.service';
import { PermissionService } from '@tet/backend/users/authorizations/permission.service';
import { AuthenticatedUser } from '@tet/backend/users/models/auth.models';
import { Transaction } from '@tet/backend/utils/database/transaction.utils';
import { ServiceSecondArg } from '@tet/backend/utils/nest/service-second-arg.utils';
import { failure, Result, success } from '@tet/backend/utils/result.type';
import { TransactionManager } from '@tet/backend/utils/transaction/transaction-manager.service';
import { Personne, PersonneId } from '@tet/domain/collectivites';
import { FicheWithRelations, Plan } from '@tet/domain/plans';
import { UpsertAxeService } from '../../axes/upsert-axe/upsert-axe.service';
import { GetPlanError, GetPlanErrorEnum } from '../get-plan/get-plan.errors';
import { GetPlanService } from '../get-plan/get-plan.service';
import { UpsertPlanErrorEnum } from '../upsert-plan/upsert-plan.errors';
import { UpsertPlanService } from '../upsert-plan/upsert-plan.service';
import {
  DuplicatePlanError,
  DuplicatePlanErrorEnum,
} from './duplicate-plan.errors';
import { DuplicatePlanInput } from './duplicate-plan.input';
import { AxeIdRemapping } from './duplicated-fiche.mapper';

const toPersonneId = (personne: Personne): PersonneId => ({
  tagId: personne.tagId,
  userId: personne.userId,
});

const getPlanErrorToDuplicateError = (
  error: GetPlanError
): DuplicatePlanError => {
  if (error === GetPlanErrorEnum.UNAUTHORIZED) {
    return DuplicatePlanErrorEnum.UNAUTHORIZED;
  }
  if (error === GetPlanErrorEnum.PLAN_NOT_FOUND) {
    return DuplicatePlanErrorEnum.PLAN_NOT_FOUND;
  }
  return DuplicatePlanErrorEnum.DUPLICATE_PLAN_ERROR;
};

const ownedByCollectivite = (
  fiches: FicheWithRelations[],
  collectiviteId: number
): FicheWithRelations[] =>
  fiches.filter((fiche) => fiche.collectiviteId === collectiviteId);

type PlanFichesToDuplicate = {
  actions: FicheWithRelations[];
  sousActions: FicheWithRelations[];
};

@Injectable()
export class DuplicatePlanService {
  private readonly logger = new Logger(DuplicatePlanService.name);

  constructor(
    private readonly transactionManager: TransactionManager,
    private readonly permissionService: PermissionService,
    private readonly getPlanService: GetPlanService,
    private readonly listFichesService: ListFichesService,
    private readonly upsertPlanService: UpsertPlanService,
    private readonly upsertAxeService: UpsertAxeService,
    private readonly ficheDuplicationService: FicheDuplicationService
  ) {}

  async duplicate(
    { planId, nom }: DuplicatePlanInput,
    { user, tx }: ServiceSecondArg
  ): Promise<Result<{ planId: number }, DuplicatePlanError>> {
    return this.transactionManager.executeSingle<
      { planId: number },
      DuplicatePlanError
    >(async (transaction) => {
      const sourceResult = await this.getPlanService.getPlan(
        { planId },
        { user, tx: transaction }
      );
      if (!sourceResult.success) {
        return failure(getPlanErrorToDuplicateError(sourceResult.error));
      }
      const source = sourceResult.data;
      const { collectiviteId } = source;

      const authorizationResult = await this.buildWriteAuthorization(
        user,
        collectiviteId,
        transaction
      );
      if (!authorizationResult.success) return authorizationResult;
      const authorization = authorizationResult.data;

      const planFichesResult = await this.loadPlanFiches(
        planId,
        collectiviteId,
        transaction
      );
      if (!planFichesResult.success) return planFichesResult;
      const planFiches = planFichesResult.data;

      const newPlanResult = await this.upsertPlanService.upsertPlan(
        {
          collectiviteId,
          nom,
          typeId: source.type?.id ?? undefined,
          pilotes: source.pilotes.map(toPersonneId),
          referents: source.referents.map(toPersonneId),
          dateDebut: source.dateDebut,
          dateFin: source.dateFin,
        },
        { user, tx: transaction }
      );
      if (!newPlanResult.success) {
        if (
          newPlanResult.error === UpsertPlanErrorEnum.PLAN_CREATION_DISABLED
        ) {
          return failure(DuplicatePlanErrorEnum.PLAN_CREATION_DISABLED);
        }
        return failure(
          newPlanResult.error === UpsertPlanErrorEnum.UNAUTHORIZED
            ? DuplicatePlanErrorEnum.UNAUTHORIZED
            : DuplicatePlanErrorEnum.DUPLICATE_PLAN_ERROR
        );
      }
      const newPlanId = newPlanResult.data.id;

      const axeIdRemappingResult = await this.recreateAxes({
        source,
        newPlanId,
        collectiviteId,
        user,
        tx: transaction,
      });
      if (!axeIdRemappingResult.success) return axeIdRemappingResult;

      const fichesResult = await this.recreateFiches({
        actions: planFiches.actions,
        sousActions: planFiches.sousActions,
        authorization,
        collectiviteId,
        axeIdRemapping: axeIdRemappingResult.data,
        tx: transaction,
      });
      if (!fichesResult.success) return fichesResult;

      const ficheCount =
        planFiches.actions.length + planFiches.sousActions.length;
      this.logger.log(
        `Plan ${planId} dupliqué vers ${newPlanId} (${ficheCount} fiches) pour la collectivité ${collectiviteId}`
      );
      return success({ planId: newPlanId });
    }, tx);
  }

  private async loadPlanFiches(
    planId: number,
    collectiviteId: number,
    tx: Transaction
  ): Promise<Result<PlanFichesToDuplicate, ListFichesQueryError>> {
    const matchedActionsResult = await this.listFichesService.listFichesQuery(
      { collectiviteId, filters: { planActionIds: [planId] } },
      { tx }
    );
    if (!matchedActionsResult.success) return matchedActionsResult;
    const actions = ownedByCollectivite(
      matchedActionsResult.data.data,
      collectiviteId
    );

    const actionIds = actions.map((fiche) => fiche.id);
    if (actionIds.length === 0) return success({ actions, sousActions: [] });

    const matchedChildrenResult = await this.listFichesService.listFichesQuery(
      {
        collectiviteId,
        filters: { parentsId: actionIds },
        queryOptions: {
          sort: [{ field: 'ordre', direction: 'asc' }],
          limit: 'all',
        },
      },
      { tx }
    );
    if (!matchedChildrenResult.success) return matchedChildrenResult;

    return success({
      actions,
      sousActions: ownedByCollectivite(
        matchedChildrenResult.data.data,
        collectiviteId
      ),
    });
  }

  private async buildWriteAuthorization(
    user: AuthenticatedUser,
    collectiviteId: number,
    tx: Transaction
  ): Promise<Result<FicheCreateAuthorization, DuplicatePlanError>> {
    try {
      const authorization = await FicheCreateAuthorization.forCollectivite(
        this.permissionService,
        user,
        collectiviteId,
        tx
      );
      return success(authorization);
    } catch (error) {
      this.logger.warn(
        `Duplication refusée sur la collectivité ${collectiviteId}: ${
          error instanceof Error ? error.message : error
        }`
      );
      return failure(DuplicatePlanErrorEnum.UNAUTHORIZED);
    }
  }

  private async recreateAxes({
    source,
    newPlanId,
    collectiviteId,
    user,
    tx,
  }: {
    source: Plan;
    newPlanId: number;
    collectiviteId: number;
    user: AuthenticatedUser;
    tx: Transaction;
  }): Promise<Result<AxeIdRemapping, DuplicatePlanError>> {
    const remapping = new Map<number, number>([[source.id, newPlanId]]);

    const childAxesByDepth = source.axes
      .filter((axe) => axe.id !== source.id)
      .sort((first, second) => first.depth - second.depth);

    for (const axe of childAxesByDepth) {
      const parentNewId =
        axe.parent === null ? newPlanId : remapping.get(axe.parent);
      if (parentNewId === undefined) {
        return failure(DuplicatePlanErrorEnum.DUPLICATE_PLAN_ERROR);
      }

      const createdAxe = await this.upsertAxeService.upsertAxe(
        {
          planId: newPlanId,
          parent: parentNewId,
          collectiviteId,
          nom: axe.nom,
        },
        { user, tx }
      );
      if (!createdAxe.success) {
        return failure(DuplicatePlanErrorEnum.DUPLICATE_PLAN_ERROR);
      }
      remapping.set(axe.id, createdAxe.data.id);
    }

    return success(remapping);
  }

  private async recreateFiches({
    actions,
    sousActions,
    authorization,
    collectiviteId,
    axeIdRemapping,
    tx,
  }: {
    actions: FicheWithRelations[];
    sousActions: FicheWithRelations[];
    authorization: FicheCreateAuthorization;
    collectiviteId: number;
    axeIdRemapping: AxeIdRemapping;
    tx: Transaction;
  }): Promise<Result<undefined, DuplicatePlanError>> {
    const ficheIdRemapping = new Map<number, number>();

    for (const source of actions) {
      const created = await this.ficheDuplicationService.duplicateFiche({
        source,
        collectiviteId,
        parentId: null,
        authorization,
        axeIdRemapping,
        tx,
      });
      if (!created.success) {
        return failure(DuplicatePlanErrorEnum.DUPLICATE_PLAN_ERROR);
      }
      ficheIdRemapping.set(source.id, created.data);
    }

    for (const source of sousActions) {
      const parentId =
        source.parentId === null
          ? undefined
          : ficheIdRemapping.get(source.parentId);
      if (parentId === undefined) {
        return failure(DuplicatePlanErrorEnum.DUPLICATE_PLAN_ERROR);
      }

      const created = await this.ficheDuplicationService.duplicateFiche({
        source,
        collectiviteId,
        parentId,
        authorization,
        axeIdRemapping,
        tx,
      });
      if (!created.success) {
        return failure(DuplicatePlanErrorEnum.DUPLICATE_PLAN_ERROR);
      }
      ficheIdRemapping.set(source.id, created.data);
    }

    return success(undefined);
  }
}
