import { Injectable } from '@nestjs/common';
import { demarchePlanActionTable } from '@tet/backend/demarches/shared/models/demarche-plan-action.table';
import { axeTable } from '@tet/backend/plans/fiches/shared/models/axe.table';
import { DatabaseService } from '@tet/backend/utils/database/database.service';
import { and, asc, eq, inArray, isNull, min } from 'drizzle-orm';
import { planRestructurationTable } from './models/plan-restructuration.table';

export type RestructurationCandidate = {
  planId: number;
  demarcheId: number;
  collectiviteId: number;
};

/** Plans repris de T&C (racines `reprise_tec`) rattachés à une démarche. */
@Injectable()
export class ListRestructurationCandidatesRepository {
  constructor(private readonly databaseService: DatabaseService) {}

  private get db() {
    return this.databaseService.db;
  }

  /** Sans ligne `plan_restructuration`, par identifiant croissant. */
  async listNew(limit: number): Promise<RestructurationCandidate[]> {
    return this.select(
      and(
        isNull(axeTable.parent),
        eq(axeTable.source, 'reprise_tec'),
        isNull(planRestructurationTable.planId)
      ),
      limit,
      true
    );
  }

  async listByPlanIds(planIds: number[]): Promise<RestructurationCandidate[]> {
    if (planIds.length === 0) return [];
    return this.select(
      and(
        isNull(axeTable.parent),
        eq(axeTable.source, 'reprise_tec'),
        inArray(axeTable.id, planIds)
      ),
      planIds.length,
      false
    );
  }

  private async select(
    where: ReturnType<typeof and>,
    limit: number,
    excludeExisting: boolean
  ): Promise<RestructurationCandidate[]> {
    const query = this.db
      .select({
        planId: axeTable.id,
        collectiviteId: axeTable.collectiviteId,
        demarcheId: min(demarchePlanActionTable.demarcheId),
      })
      .from(axeTable)
      .innerJoin(
        demarchePlanActionTable,
        eq(demarchePlanActionTable.planActionId, axeTable.id)
      );
    const rows = await (excludeExisting
      ? query.leftJoin(
          planRestructurationTable,
          eq(planRestructurationTable.planId, axeTable.id)
        )
      : query
    )
      .where(where)
      .groupBy(axeTable.id, axeTable.collectiviteId)
      .orderBy(asc(axeTable.id))
      .limit(limit);

    return rows.flatMap(({ planId, collectiviteId, demarcheId }) =>
      demarcheId === null ? [] : [{ planId, collectiviteId, demarcheId }]
    );
  }
}
