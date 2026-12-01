import { Injectable } from '@nestjs/common';
import { DatabaseService } from '@tet/backend/utils/database/database.service';
import { Transaction } from '@tet/backend/utils/database/transaction.utils';
import { sql } from 'drizzle-orm';

export type PlanToucheSince = {
  reference: Date;
  actorId: string;
  knownAxeIds: number[];
};

/**
 * Un plan repris est « touché » dès qu'une collectivité (ou une autre
 * écriture que la nôtre) l'a modifié depuis la référence. Un `modified_at` postérieur
 * à la référence ne compte pas s'il est de notre compte : l'horloge de Node
 * peut devancer celle de la base. Les `created_at`
 * des fiches reprises datent de T&C : on ne s'en sert jamais.
 */
@Injectable()
export class PlanToucheRepository {
  constructor(private readonly databaseService: DatabaseService) {}

  async isTouched(
    planId: number,
    { reference, actorId, knownAxeIds }: PlanToucheSince,
    tx?: Transaction
  ): Promise<boolean> {
    const executor = tx ?? this.databaseService.db;
    const ref = sql`${reference.toISOString()}::timestamptz`;
    const actor = sql`${actorId}::uuid`;
    const known = sql`${`{${knownAxeIds.join(',')}}`}::int[]`;

    // Racine : `plan` vaut son propre id ou null ; sous-axes : id de la racine.
    const result = await executor.execute(sql`
      select (
        exists (
          select 1 from axe p
          where p.id = ${planId}
            and ((p.modified_by is not null and p.modified_by <> ${actor})
                 or (p.modified_by is null and p.modified_at > ${ref}))
        )
        or exists (
          select 1 from axe a
          where coalesce(a.plan, a.id) = ${planId}
            and a.id <> ${planId}
            and (a.id <> all(${known})
                 or (a.modified_at > ${ref}
                     and (a.modified_by is null or a.modified_by <> ${actor})))
        )
        or exists (
          select 1
          from fiche_action_axe faa
          join axe a on a.id = faa.axe_id
          join fiche_action f on f.id = faa.fiche_id
          where coalesce(a.plan, a.id) = ${planId}
            and (coalesce(f.deleted, false)
                 or (f.modified_by is not null and f.modified_by <> ${actor})
                 or (f.modified_by is null and f.modified_at > ${ref}))
        )
        or exists (
          select 1
          from fiche_action_axe faa
          join axe a on a.id = faa.axe_id
          join fiche_action_axe other on other.fiche_id = faa.fiche_id
          join axe oa on oa.id = other.axe_id
          where coalesce(a.plan, a.id) = ${planId}
            and coalesce(oa.plan, oa.id) <> ${planId}
        )
      ) as touched
    `);
    const rows = (Array.isArray(result) ? result : result.rows) as Array<{
      touched: boolean;
    }>;
    return rows[0]?.touched === true;
  }
}
