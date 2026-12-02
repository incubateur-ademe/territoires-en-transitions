import { Injectable } from '@nestjs/common';
import { demarchePlanActionTable } from '@tet/backend/demarches/shared/models/demarche-plan-action.table';
import { aiPlanImportJobProcessingStatuses } from '@tet/backend/plans/ai-plan-import/models/ai-plan-import-job';
import { aiPlanImportJobTable } from '@tet/backend/plans/ai-plan-import/models/ai-plan-import-job.table';
import { axeTable } from '@tet/backend/plans/fiches/shared/models/axe.table';
import { ficheActionAxeTable } from '@tet/backend/plans/fiches/shared/models/fiche-action-axe.table';
import { ficheActionTable } from '@tet/backend/plans/fiches/shared/models/fiche-action.table';
import { DatabaseService } from '@tet/backend/utils/database/database.service';
import { and, asc, count, desc, eq, inArray, isNull, or } from 'drizzle-orm';

@Injectable()
export class ProposeRestructurationRepository {
  constructor(private readonly databaseService: DatabaseService) {}

  private get db() {
    return this.databaseService.db;
  }

  async getPlan(planId: number) {
    const [plan] = await this.db
      .select({
        id: axeTable.id,
        collectiviteId: axeTable.collectiviteId,
        source: axeTable.source,
        createdAt: axeTable.createdAt,
      })
      .from(axeTable)
      .where(and(eq(axeTable.id, planId), isNull(axeTable.parent)));
    return plan ?? null;
  }

  async findDemarcheId(planId: number): Promise<number | null> {
    const [link] = await this.db
      .select({ demarcheId: demarchePlanActionTable.demarcheId })
      .from(demarchePlanActionTable)
      .where(eq(demarchePlanActionTable.planActionId, planId))
      .orderBy(desc(demarchePlanActionTable.createdAt))
      .limit(1);
    return link?.demarcheId ?? null;
  }

  /** Un plan non touché n'a pas de sous-axe : ses fiches sont à la racine. */
  async listRootFiches(
    planId: number
  ): Promise<{ id: number; titre: string | null }[]> {
    return this.db
      .select({ id: ficheActionTable.id, titre: ficheActionTable.titre })
      .from(ficheActionAxeTable)
      .innerJoin(
        ficheActionTable,
        eq(ficheActionTable.id, ficheActionAxeTable.ficheId)
      )
      .where(
        and(
          eq(ficheActionAxeTable.axeId, planId),
          or(
            isNull(ficheActionTable.deleted),
            eq(ficheActionTable.deleted, false)
          )
        )
      )
      .orderBy(asc(ficheActionTable.id));
  }

  /** Mêmes statuts que le plafond global des imports IA. */
  async countImportsInFlight(): Promise<number> {
    const [row] = await this.db
      .select({ value: count() })
      .from(aiPlanImportJobTable)
      .where(
        inArray(aiPlanImportJobTable.status, aiPlanImportJobProcessingStatuses)
      );
    return row.value;
  }
}
