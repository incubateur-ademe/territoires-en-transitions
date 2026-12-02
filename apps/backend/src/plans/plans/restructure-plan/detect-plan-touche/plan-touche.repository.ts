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
    if (rowsOf<{ touched: boolean }>(result)[0]?.touched === true) return true;
    return this.hasFicheRepriseSortie(planId, executor);
  }

  /**
   * Retirer une fiche d'un axe ne supprime que son lien : seul le registre de
   * la reprise dit qu'elle appartenait au plan. Absent hors production.
   */
  private async hasFicheRepriseSortie(
    planId: number,
    executor: Transaction | DatabaseService['db']
  ): Promise<boolean> {
    const registry = rowsOf<{ exists: boolean }>(
      await executor.execute(
        sql`select to_regclass('reprise_tec.correspondance') is not null as exists`
      )
    );
    if (!registry[0]?.exists) return false;

    const result = await executor.execute(sql`
      select exists (
        select 1
        from reprise_tec.correspondance ca
        join reprise_tec.staging_action sa on sa.demarche_id = ca.tec_id
        join reprise_tec.correspondance cf
          on cf.table_cible = 'fiche_action' and cf.tec_id = sa.id
        join fiche_action f on f.id = cf.tet_id
        where ca.table_cible = 'axe'
          and ca.tet_id = ${planId}
          and not coalesce(f.deleted, false)
          and not exists (
            select 1
            from fiche_action_axe faa
            join axe a on a.id = faa.axe_id
            where faa.fiche_id = f.id and coalesce(a.plan, a.id) = ${planId}
          )
      ) as sortie
    `);
    return rowsOf<{ sortie: boolean }>(result)[0]?.sortie === true;
  }
}

const rowsOf = <Row>(result: unknown): Row[] =>
  (Array.isArray(result) ? result : (result as { rows: Row[] }).rows) as Row[];
