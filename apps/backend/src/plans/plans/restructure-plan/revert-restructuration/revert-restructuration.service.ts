import { Injectable, Logger } from '@nestjs/common';
import { FicheActionRepository } from '@tet/backend/plans/fiches/fiche-action.repository';
import ListFichesService from '@tet/backend/plans/fiches/list-fiches/list-fiches.service';
import { UpdateFicheInput } from '@tet/backend/plans/fiches/update-fiche/update-fiche.input';
import { buildRequesterUser } from '@tet/backend/users/models/auth.models';
import { Transaction } from '@tet/backend/utils/database/transaction.utils';
import { failure, Result, success } from '@tet/backend/utils/result.type';
import { TransactionManager } from '@tet/backend/utils/transaction/transaction-manager.service';
import { getErrorMessage } from '@tet/domain/utils';
import { ApplyRestructurationRepository } from '../apply-restructuration/apply-restructuration.repository';
import { PlanToucheRepository } from '../detect-plan-touche/plan-touche.repository';
import { AvantFiche } from '../models/plan-restructuration';
import { PlanRestructurationRepository } from '../plan-restructuration.repository';
import { RESTRUCTURE_PLAN_ACTOR_ID } from '../restructure-plan.constants';
import { RestructurePlanError } from '../restructure-plan.errors';
import { RevertRestructurationRepository } from './revert-restructuration.repository';

/** Champs de `UpdateFicheInput` que `applyUpdate` vide par une liste vide. */
const LIST_FIELDS: ReadonlySet<string> = new Set([
  'axes',
  'thematiques',
  'sousThematiques',
  'partenaires',
  'structures',
  'pilotes',
  'referents',
  'mesures',
  'indicateurs',
  'services',
  'financeurs',
  'fichesLiees',
  'effetsAttendus',
  'libreTags',
  'notes',
  'instanceGouvernance',
  'actionsImpact',
]);

const emptyValueOf = (field: string): [] | null =>
  LIST_FIELDS.has(field) ? [] : null;

/**
 * Remet le plan dans l'état d'avant « appliquer » ; refuse si quelqu'un l'a
 * modifié depuis. Les étiquettes créées par l'application restent en place.
 */
@Injectable()
export class RevertRestructurationService {
  private readonly logger = new Logger(RevertRestructurationService.name);

  constructor(
    private readonly transactionManager: TransactionManager,
    private readonly restructurations: PlanRestructurationRepository,
    private readonly applyRepository: ApplyRestructurationRepository,
    private readonly repository: RevertRestructurationRepository,
    private readonly planTouche: PlanToucheRepository,
    private readonly listFichesService: ListFichesService,
    private readonly ficheRepository: FicheActionRepository
  ) {}

  async revert(planId: number): Promise<Result<void, RestructurePlanError>> {
    return this.transactionManager.executeSingle<void, RestructurePlanError>(
      async (tx) => {
        try {
          return await this.revertInTransaction(planId, tx);
        } catch (error) {
          return this.writeError(planId, error);
        }
      }
    );
  }

  private async revertInTransaction(
    planId: number,
    tx: Transaction
  ): Promise<Result<void, RestructurePlanError>> {
    const row = await this.applyRepository.lockRestructuration(planId, tx);
    if (!row) return failure('PLAN_NOT_FOUND');
    if (
      row.status !== 'appliquee' ||
      !row.appliedAt ||
      !row.avant ||
      !row.structureAppliquee
    ) {
      return failure('NOT_APPLIED');
    }
    const plan = await this.applyRepository.lockPlan(planId, tx);
    if (!plan) return failure('PLAN_NOT_FOUND');

    const { avant } = row;
    const createdAxeIds = row.structureAppliquee.axes.map(({ id }) => id);
    await this.repository.lockFiches(
      avant.map(({ ficheId }) => ficheId).sort((a, b) => a - b),
      tx
    );

    await this.repository.lockAxes(createdAxeIds, tx);

    const touched = await this.planTouche.isTouched(
      planId,
      {
        reference: new Date(row.appliedAt),
        actorId: RESTRUCTURE_PLAN_ACTOR_ID,
        knownAxeIds: createdAxeIds,
      },
      tx
    );
    if (
      touched ||
      (await this.hasChangedSecteurs(avant, tx)) ||
      (await this.hasDetachedFiche(planId, avant, createdAxeIds, tx))
    ) {
      return failure('PLAN_TOUCHED_SINCE_APPLY');
    }

    for (const entry of avant) {
      const restored = await this.restoreFiche(entry, tx);
      if (!restored.success) return this.writeError(planId, restored.error);
    }

    // Les plus profonds d'abord : `axe.parent` n'a pas de cascade.
    const deepestFirst = [...row.structureAppliquee.axes]
      .sort((left, right) => right.path.length - left.path.length)
      .map(({ id }) => id);
    await this.repository.deleteAxes(deepestFirst, tx);
    await this.repository.deleteLignesEcrites(createdAxeIds, tx);
    await this.restructurations.markAnnulee(planId, tx);

    this.logger.log(
      `Plan ${planId}: restructuration annulée, ${createdAxeIds.length} axes supprimés`
    );
    return success(undefined);
  }

  /**
   * La saisie manuelle des secteurs n'écrit que dans leur table : `isTouched`
   * ne la voit pas. Une ligne absente, d'une autre origine ou d'un autre
   * auteur que la nôtre n'est plus celle qu'on a posée.
   */
  private async hasChangedSecteurs(
    avant: AvantFiche[],
    tx: Transaction
  ): Promise<boolean> {
    const written = avant.filter(({ secteursEcrits }) => secteursEcrits);
    const rows = await this.repository.lockSecteurAttributions(
      written.map(({ ficheId }) => ficheId),
      tx
    );
    const byFiche = new Map(rows.map((row) => [row.ficheId, row]));
    return written.some(({ ficheId }) => {
      const row = byFiche.get(ficheId);
      return (
        !row ||
        row.origine !== 'import_ia' ||
        row.modifiedBy !== RESTRUCTURE_PLAN_ACTOR_ID
      );
    });
  }

  /** Une fiche sortie du plan depuis « appliquer » : même garde que dans « appliquer ». */
  private async hasDetachedFiche(
    planId: number,
    avant: AvantFiche[],
    createdAxeIds: number[],
    tx: Transaction
  ): Promise<boolean> {
    const planAxeIds = new Set([planId, ...createdAxeIds]);
    const linksByFiche = await this.repository.listAxeIdsByFiche(
      avant.map(({ ficheId }) => ficheId),
      tx
    );
    return avant.some(({ ficheId }) =>
      (linksByFiche.get(ficheId) ?? []).every((axeId) => !planAxeIds.has(axeId))
    );
  }

  private async restoreFiche(
    entry: AvantFiche,
    tx: Transaction
  ): Promise<Result<void, string>> {
    const existing = await this.listFichesService.getFicheById(
      { ficheId: entry.ficheId },
      { tx }
    );
    if (!existing.success) return failure(`fiche ${entry.ficheId} illisible`);

    const ficheFields = {
      ...Object.fromEntries(
        entry.filledFields.map((field) => [
          field,
          entry.valeursAvant && field in entry.valeursAvant
            ? entry.valeursAvant[field]
            : emptyValueOf(field),
        ])
      ),
      titre: entry.titre,
      axes: entry.axeIds.map((id) => ({ id })),
      ...(entry.jauge !== undefined && { jauge: entry.jauge }),
    } as UpdateFicheInput;
    const written = await this.ficheRepository.applyUpdate({
      ficheId: entry.ficheId,
      ficheFields,
      existingFiche: existing.data,
      user: buildRequesterUser(RESTRUCTURE_PLAN_ACTOR_ID),
      tx,
    });
    if (!written.success) {
      return failure(`fiche ${entry.ficheId} (${written.error})`);
    }

    if (entry.secteursEcrits) {
      await this.repository.restoreSecteurs(entry.ficheId, entry.secteurs, tx);
    }
    return success(undefined);
  }

  private writeError(
    planId: number,
    what: unknown
  ): Result<never, RestructurePlanError> {
    const message = typeof what === 'string' ? what : getErrorMessage(what);
    this.logger.error(`Plan ${planId}: annulation interrompue, ${message}`);
    return failure(
      'DATABASE_ERROR',
      what instanceof Error ? what : new Error(message)
    );
  }
}
