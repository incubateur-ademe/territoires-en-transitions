import { Injectable } from '@nestjs/common';
import { axeTable } from '@tet/backend/plans/fiches/shared/models/axe.table';
import { ficheActionAxeTable } from '@tet/backend/plans/fiches/shared/models/fiche-action-axe.table';
import { ficheActionTable } from '@tet/backend/plans/fiches/shared/models/fiche-action.table';
import { Transaction } from '@tet/backend/utils/database/transaction.utils';
import { and, asc, eq, isNull, or, sql } from 'drizzle-orm';
import {
  PlanRestructuration,
  planRestructurationTable,
} from '../models/plan-restructuration.table';

@Injectable()
export class ApplyRestructurationRepository {
  /** Deux « appliquer » simultanés sur un plan se suivent. */
  async lockRestructuration(
    planId: number,
    tx: Transaction
  ): Promise<PlanRestructuration | null> {
    const [row] = await tx
      .select()
      .from(planRestructurationTable)
      .where(eq(planRestructurationTable.planId, planId))
      .for('update');
    return row ?? null;
  }

  /**
   * Verrouille la racine et ses fiches avant de relire « plan touché » : une
   * écriture de la collectivité passe avant la relecture, ou attend le commit.
   */
  async lockPlan(planId: number, tx: Transaction) {
    const [plan] = await tx
      .select({
        id: axeTable.id,
        collectiviteId: axeTable.collectiviteId,
        source: axeTable.source,
        createdAt: axeTable.createdAt,
      })
      .from(axeTable)
      .where(and(eq(axeTable.id, planId), isNull(axeTable.parent)))
      .for('no key update');
    return plan ?? null;
  }

  async lockRootFicheIds(
    plan: { id: number; collectiviteId: number },
    tx: Transaction
  ): Promise<number[]> {
    const rows = await tx
      .select({ id: ficheActionTable.id })
      .from(ficheActionAxeTable)
      .innerJoin(
        ficheActionTable,
        eq(ficheActionTable.id, ficheActionAxeTable.ficheId)
      )
      .where(
        and(
          eq(ficheActionAxeTable.axeId, plan.id),
          eq(ficheActionTable.collectiviteId, plan.collectiviteId),
          or(
            isNull(ficheActionTable.deleted),
            eq(ficheActionTable.deleted, false)
          )
        )
      )
      .orderBy(asc(ficheActionTable.id))
      .for('no key update', { of: ficheActionTable });
    return rows.map(({ id }) => id);
  }

  /** Le registre de la reprise n'existe que sur les bases qui l'ont reçue. */
  async recordLignesEcrites(axeIds: number[], tx: Transaction): Promise<void> {
    if (axeIds.length === 0) return;
    const { rows } = await tx.execute<{ exists: boolean }>(
      sql`select to_regclass('reprise_tec.lignes_ecrites') is not null as exists`
    );
    if (!rows[0]?.exists) return;
    await tx.execute(sql`
      insert into reprise_tec.lignes_ecrites (table_cible, ligne_id, ecrit_le)
      select 'axe', unnest(${`{${axeIds.join(',')}}`}::bigint[]), now()
    `);
  }
}
