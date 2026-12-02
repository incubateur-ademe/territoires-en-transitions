import { Injectable, Logger } from '@nestjs/common';
import { extractedActionToImportActions } from '@tet/backend/plans/ai-plan-import/adapters/extracted-action-to-import-action';
import { ExtractedAction } from '@tet/backend/plans/ai-plan-import/models/extracted-action';
import { UpsertAxeRepository } from '@tet/backend/plans/axes/upsert-axe/upsert-axe.repository';
import { FicheActionRepository } from '@tet/backend/plans/fiches/fiche-action.repository';
import { FicheSecteursAttributionRepository } from '@tet/backend/plans/fiches/fiche-secteurs/fiche-secteurs-attribution.repository';
import ListFichesService from '@tet/backend/plans/fiches/list-fiches/list-fiches.service';
import { UpdateFicheInput } from '@tet/backend/plans/fiches/update-fiche/update-fiche.input';
import { importActionInputToUpdateFicheInput } from '@tet/backend/plans/plans/import-plan-aggregate/adapters/import-action-input-to-update-fiche-input';
import {
  ResolvedFicheEntities,
  ResolveEntityService,
} from '@tet/backend/plans/plans/import-plan-aggregate/resolvers/resolve-entity.service';
import { ImportActionOrSousAction } from '@tet/backend/plans/plans/import-plan-aggregate/schemas/import-action.input';
import {
  AuthenticatedUser,
  buildRequesterUser,
} from '@tet/backend/users/models/auth.models';
import { Transaction } from '@tet/backend/utils/database/transaction.utils';
import { failure, Result, success } from '@tet/backend/utils/result.type';
import { TransactionManager } from '@tet/backend/utils/transaction/transaction-manager.service';
import { applyJaugeStatutChange, FicheWithRelations } from '@tet/domain/plans';
import { getErrorMessage } from '@tet/domain/utils';
import { z } from 'zod';
import { unifyPropositionAxes } from '../build-proposition/build-proposition.rules';
import { PlanToucheRepository } from '../detect-plan-touche/plan-touche.repository';
import {
  AvantFiche,
  PlanRestructurationProposition,
  planRestructurationPropositionSchema,
  PropositionFiche,
  StructureAppliquee,
} from '../models/plan-restructuration';
import {
  AppliedCounts,
  PlanRestructurationRepository,
} from '../plan-restructuration.repository';
import {
  planRepriseReference,
  RESTRUCTURE_PLAN_ACTOR_ID,
} from '../restructure-plan.constants';
import { RestructurePlanError } from '../restructure-plan.errors';
import { ApplyRestructurationRepository } from './apply-restructuration.repository';
import { dropFilledLists, pickEmptyFields } from './pick-empty-fields.rules';

type ApplyOutcome = { status: 'appliquee' | 'ecartee' };

/** `generation` : `created_at` de la mise en file du job ; une remise en file postérieure n'est pas appliquée. */
type ApplyOptions = { generation?: string };

type Enrichment = {
  action: ExtractedAction;
  importAction: ImportActionOrSousAction;
  resolved?: ResolvedFicheEntities;
};

type ApplyContext = {
  planId: number;
  collectiviteId: number;
  user: AuthenticatedUser;
  tx: Transaction;
};

const pathKey = (path: string[]): string => JSON.stringify(path);

const toError = (error: unknown): Error =>
  error instanceof Error ? error : new Error(String(error));

/**
 * Écrit une proposition dans le plan, sans appel au modèle ni notification
 * aux pilotes : on passe par le repository des fiches, pas par UpdateFicheService.
 */
@Injectable()
export class ApplyRestructurationService {
  private readonly logger = new Logger(ApplyRestructurationService.name);

  constructor(
    private readonly transactionManager: TransactionManager,
    private readonly restructurations: PlanRestructurationRepository,
    private readonly repository: ApplyRestructurationRepository,
    private readonly planTouche: PlanToucheRepository,
    private readonly listFichesService: ListFichesService,
    private readonly ficheRepository: FicheActionRepository,
    private readonly secteursRepository: FicheSecteursAttributionRepository,
    private readonly resolveEntityService: ResolveEntityService,
    private readonly upsertAxeRepository: UpsertAxeRepository
  ) {}

  async apply(
    planId: number,
    { generation }: ApplyOptions = {}
  ): Promise<Result<ApplyOutcome, RestructurePlanError>> {
    // Sans génération de l'appelant, celle lue sous verrou : un échec tardif ne
    // doit pas marquer une proposition plus récente.
    let failureGeneration = generation;
    // Un échec rend la main sans rien écrire : la transaction est annulée.
    const result = await this.transactionManager.executeSingle<
      ApplyOutcome,
      RestructurePlanError
    >(async (tx) => {
      try {
        return await this.applyInTransaction(
          planId,
          generation,
          tx,
          (lockedGeneration) => {
            failureGeneration ??= lockedGeneration;
          }
        );
      } catch (error) {
        return this.writeError(planId, error);
      }
    });
    if (result.success || result.error === 'NOT_PROPOSED') return result;
    // Échec avant la lecture sous verrou : on ne sait pas quelle demande il
    // concerne, la ligne reste telle quelle.
    if (failureGeneration === undefined) {
      this.logger.error(
        `Plan ${planId}: échec d'application avant verrou, ligne inchangée (${
          result.cause?.message ?? result.error
        })`
      );
      return result;
    }
    return this.recordFailure(
      planId,
      failureGeneration,
      result.error,
      result.cause
    );
  }

  /**
   * Hors de la transaction annulée : sans trace, la ligne resterait `proposee`
   * et chaque lot `applyProposed` la reprendrait en premier.
   */
  private async recordFailure(
    planId: number,
    generation: string | undefined,
    error: unknown,
    cause?: Error
  ): Promise<Result<never, RestructurePlanError>> {
    // Une exception au commit remonte telle quelle, pas sous forme de code.
    const code: RestructurePlanError =
      typeof error === 'string'
        ? (error as RestructurePlanError)
        : 'DATABASE_ERROR';
    const why =
      cause ?? (typeof error === 'string' ? undefined : toError(error));
    try {
      await this.restructurations.markEchec(
        planId,
        'erreur_application',
        why ? `${code} : ${why.message}` : code,
        'proposee',
        generation
      );
    } catch (markError) {
      this.logger.error(
        `Plan ${planId}: échec d'application non enregistré (${getErrorMessage(
          markError
        )})`
      );
    }
    return failure(code, why);
  }

  private async applyInTransaction(
    planId: number,
    generation: string | undefined,
    tx: Transaction,
    onLocked: (lockedGeneration: string) => void
  ): Promise<Result<ApplyOutcome, RestructurePlanError>> {
    const row = await this.repository.lockRestructuration(planId, tx);
    if (!row) return failure('PLAN_NOT_FOUND');
    onLocked(row.createdAt);
    if (row.status !== 'proposee') return failure('NOT_PROPOSED');
    // Ligne verrouillée : une remise en file ne peut plus passer entre la relecture et l'écriture.
    if (
      generation &&
      !(await this.restructurations.isGeneration(planId, generation, tx))
    ) {
      return failure('NOT_PROPOSED');
    }
    // Une proposition nulle est illisible : l'échec s'enregistre, la ligne sort du lot.
    const parsed = planRestructurationPropositionSchema.safeParse(
      row.proposition
    );
    if (!parsed.success) {
      return failure(
        'INVALID_PROPOSITION',
        new Error(`proposition illisible (${z.prettifyError(parsed.error)})`)
      );
    }
    // Les propositions anciennes gardent des doublons d'axes (« Axe 1 : X », « Axe : X »).
    const proposition = unifyPropositionAxes(parsed.data);

    const plan = await this.repository.lockPlan(planId, tx);
    if (!plan) return failure('PLAN_NOT_FOUND');
    if (plan.source !== 'reprise_tec') return failure('NOT_A_PLAN_REPRIS');

    const rootFicheIds = new Set(
      await this.repository.lockRootFicheIds(plan, tx)
    );
    const touched = await this.planTouche.isTouched(
      planId,
      {
        reference: planRepriseReference(plan.createdAt),
        actorId: RESTRUCTURE_PLAN_ACTOR_ID,
        knownAxeIds: [],
      },
      tx
    );
    // Une fiche retirée du plan ne laisse pas de trace dans « plan touché ».
    const ficheSortie = proposition.fiches.some(
      ({ ficheId }) => !rootFicheIds.has(ficheId)
    );
    if (touched || ficheSortie) {
      await this.restructurations.markEcartee(
        planId,
        'plan_touche',
        'proposee',
        undefined,
        tx
      );
      return success({ status: 'ecartee' });
    }

    const context: ApplyContext = {
      planId,
      collectiviteId: plan.collectiviteId,
      user: buildRequesterUser(RESTRUCTURE_PLAN_ACTOR_ID),
      tx,
    };
    const axes = await this.createAxes(proposition, context);
    if (!axes.success) return axes;

    const fiches = await this.applyFiches(
      proposition,
      axes.data.idsByPath,
      context
    );
    if (!fiches.success) return fiches;

    const structureAppliquee: StructureAppliquee = { axes: axes.data.created };
    await this.repository.recordLignesEcrites(
      structureAppliquee.axes.map(({ id }) => id),
      tx
    );
    await this.restructurations.markAppliquee(
      planId,
      {
        structureAppliquee,
        avant: fiches.data.avant,
        counts: fiches.data.counts,
      },
      tx
    );
    this.logger.log(
      `Plan ${planId}: ${structureAppliquee.axes.length} axes créés, ${fiches.data.counts.fichesRangees} fiches rangées`
    );
    return success({ status: 'appliquee' });
  }

  /** Parents d'abord, un axe par chemin, dans l'ordre du document. */
  private async createAxes(
    proposition: PlanRestructurationProposition,
    { planId, collectiviteId, user, tx }: ApplyContext
  ): Promise<
    Result<
      { created: StructureAppliquee['axes']; idsByPath: Map<string, number> },
      RestructurePlanError
    >
  > {
    const idsByPath = new Map<string, number>();
    const created: StructureAppliquee['axes'] = [];
    const placed = proposition.fiches
      .filter(({ axisPath }) => axisPath.length > 0)
      .sort(
        (left, right) =>
          (left.actionIndex ?? Infinity) - (right.actionIndex ?? Infinity)
      );

    for (const { axisPath } of placed) {
      for (let depth = 1; depth <= axisPath.length; depth++) {
        const path = axisPath.slice(0, depth);
        if (idsByPath.has(pathKey(path))) continue;
        const parent =
          depth === 1 ? planId : idsByPath.get(pathKey(path.slice(0, -1)));
        const result =
          parent === undefined
            ? undefined
            : await this.upsertAxeRepository.create(
                {
                  nom: path[path.length - 1],
                  collectiviteId,
                  planId,
                  parent,
                },
                user.id,
                tx
              );
        if (!result?.success) {
          return this.writeError(planId, `axe « ${path.join(' > ')} »`);
        }
        idsByPath.set(pathKey(path), result.data.id);
        created.push({ id: result.data.id, path });
      }
    }
    return success({ created, idsByPath });
  }

  private async applyFiches(
    proposition: PlanRestructurationProposition,
    axeIdsByPath: Map<string, number>,
    context: ApplyContext
  ): Promise<
    Result<{ avant: AvantFiche[]; counts: AppliedCounts }, RestructurePlanError>
  > {
    const { planId, tx } = context;
    const changed = proposition.fiches.filter(
      ({ axisPath, titre, enrich }) =>
        axisPath.length > 0 || titre !== null || enrich
    );

    const existingById = new Map<number, FicheWithRelations>();
    for (const { ficheId } of changed) {
      const fiche = await this.listFichesService.getFicheById(
        { ficheId },
        { tx }
      );
      if (!fiche.success) {
        return this.writeError(planId, `lecture de la fiche ${ficheId}`);
      }
      existingById.set(ficheId, fiche.data);
    }

    const enrichments = await this.resolveEnrichments(
      proposition,
      changed,
      existingById,
      context
    );
    if (!enrichments.success) return enrichments;

    const avant: AvantFiche[] = [];
    const counts: AppliedCounts = {
      fichesRangees: 0,
      fichesEnrichies: 0,
      secteursPoses: 0,
      titresNumerotes: 0,
    };
    for (const propositionFiche of changed) {
      const existing = existingById.get(propositionFiche.ficheId);
      if (!existing) continue;
      const result = await this.applyFiche(
        propositionFiche,
        existing,
        enrichments.data.get(propositionFiche.ficheId),
        axeIdsByPath,
        context
      );
      if (!result.success) return result;
      if (!result.data) continue;
      avant.push(result.data.avant);
      counts.fichesRangees += Number(result.data.moved);
      counts.fichesEnrichies += Number(
        result.data.avant.filledFields.length > 0
      );
      counts.secteursPoses += Number(result.data.avant.secteursEcrits);
      counts.titresNumerotes += Number(result.data.retitled);
    }
    return success({ avant, counts });
  }

  /** Une seule résolution pour toutes les fiches : les étiquettes créées se partagent. */
  private async resolveEnrichments(
    proposition: PlanRestructurationProposition,
    changed: PropositionFiche[],
    existingById: Map<number, FicheWithRelations>,
    { planId, collectiviteId, user, tx }: ApplyContext
  ): Promise<Result<Map<number, Enrichment>, RestructurePlanError>> {
    const enrichments = new Map<number, Enrichment>();
    for (const { ficheId, enrich, actionIndex } of changed) {
      const action =
        actionIndex === null ? undefined : proposition.actions[actionIndex];
      const existing = existingById.get(ficheId);
      if (!enrich || !action || !existing) continue;
      // Le premier élément est l'action ; les suivants, ses sous-actions.
      const [importAction] = extractedActionToImportActions(action);
      enrichments.set(ficheId, {
        action,
        importAction: dropFilledLists(importAction, existing),
      });
    }
    if (enrichments.size === 0) return success(enrichments);

    const entries = [...enrichments.values()];
    const resolved = await this.resolveEntityService.resolveFicheEntities(
      collectiviteId,
      entries.map(({ importAction }) => importAction),
      tx,
      user
    );
    if (!resolved.success) {
      return this.writeError(planId, `résolution (${resolved.error})`);
    }
    entries.forEach((entry, index) => {
      entry.resolved = resolved.data[index];
    });
    return success(enrichments);
  }

  private async applyFiche(
    { ficheId, axisPath, titre }: PropositionFiche,
    existing: FicheWithRelations,
    enrichment: Enrichment | undefined,
    axeIdsByPath: Map<string, number>,
    { planId, user, tx }: ApplyContext
  ): Promise<
    Result<
      { avant: AvantFiche; moved: boolean; retitled: boolean } | null,
      RestructurePlanError
    >
  > {
    const picked =
      enrichment?.resolved !== undefined
        ? pickEmptyFields(
            existing,
            importActionInputToUpdateFicheInput(
              enrichment.importAction,
              enrichment.resolved
            )
          )
        : {};
    // Une jauge déjà saisie est un champ rempli : le statut la recalculerait.
    const { statut: _statut, ...withoutStatut } = picked;
    const filled: UpdateFicheInput =
      existing.jauge != null && existing.jauge > 0 ? withoutStatut : picked;
    const axeId =
      axisPath.length > 0 ? axeIdsByPath.get(pathKey(axisPath)) : undefined;
    const retitled = titre !== null && titre !== existing.titre;

    const ficheFields: UpdateFicheInput = {
      ...filled,
      ...this.jaugeFor(existing, filled),
      ...(axeId !== undefined && { axes: [{ id: axeId }] }),
      ...(retitled && { titre }),
    };
    if (Object.keys(ficheFields).length > 0) {
      const written = await this.ficheRepository.applyUpdate({
        ficheId,
        ficheFields,
        existingFiche: existing,
        user,
        tx,
      });
      if (!written.success) {
        return this.writeError(
          planId,
          `fiche ${ficheId} (${written.error})`,
          written.cause
        );
      }
    }

    const secteursAvant = await this.secteursRepository.findByFicheId(
      ficheId,
      tx
    );
    const secteursEcrits = enrichment?.action.secteurs
      ? await this.secteursRepository.setFromImportIaIfUnset(
          {
            ficheId,
            ...enrichment.action.secteurs,
            modifiedBy: user.id,
          },
          tx
        )
      : false;

    const moved = axeId !== undefined;
    const filledFields = Object.keys(filled);
    if (!moved && !retitled && filledFields.length === 0 && !secteursEcrits) {
      return success(null);
    }
    // Un champ « vide » peut contenir du balisage (`<p></p>`) : l'annulation le remet tel quel.
    const valeursAvant = Object.fromEntries(
      Object.entries(filled)
        .filter(([, value]) => !Array.isArray(value))
        .map(([field]) => [
          field,
          existing[field as keyof FicheWithRelations] ?? null,
        ])
    );
    return success({
      avant: {
        ficheId,
        titre: existing.titre,
        axeIds: (existing.axes ?? []).map(({ id }) => id),
        filledFields,
        secteurs: secteursAvant
          ? {
              origine: secteursAvant.origine,
              secteurs: secteursAvant.secteurs,
              methode: secteursAvant.methode,
              justification: secteursAvant.justification,
              reponseCommuns: secteursAvant.reponseCommuns,
            }
          : null,
        secteursEcrits,
        ...(Object.keys(valeursAvant).length > 0 && { valeursAvant }),
        ...(filled.statut !== undefined && { jauge: existing.jauge }),
      },
      moved,
      retitled,
    });
  }

  /** Comme UpdateFicheService : un statut posé recale la jauge. */
  private jaugeFor(
    existing: FicheWithRelations,
    filled: UpdateFicheInput
  ): Pick<UpdateFicheInput, 'jauge'> {
    if (filled.statut === undefined) return {};
    const result = applyJaugeStatutChange({
      before: { statut: existing.statut, jauge: existing.jauge },
      change: { statut: filled.statut },
      isSousAction: existing.parentId !== null,
    });
    return result.success && result.data.jauge !== existing.jauge
      ? { jauge: result.data.jauge }
      : {};
  }

  private writeError(
    planId: number,
    what: unknown,
    cause?: Error
  ): Result<never, RestructurePlanError> {
    const message = typeof what === 'string' ? what : getErrorMessage(what);
    this.logger.error(`Plan ${planId}: application annulée, ${message}`);
    return failure(
      'DATABASE_ERROR',
      cause ?? (typeof what === 'string' ? new Error(what) : toError(what))
    );
  }
}
