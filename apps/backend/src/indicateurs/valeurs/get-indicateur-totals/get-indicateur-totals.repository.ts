import { Injectable } from '@nestjs/common';
import { indicateurCollectiviteTable } from '@tet/backend/indicateurs/indicateur/indicateur-collectivite.table';
import { indicateurDefinitionTable } from '@tet/backend/indicateurs/indicateur/indicateur-definition.table';
import { indicateurCategorieTagTable } from '@tet/backend/indicateurs/indicateur/indicateur-categorie-tag.table';
import { categorieTagTable } from '@tet/backend/collectivites/tags/categorie-tag.table';
import { indicateurGroupeTable } from '@tet/backend/indicateurs/shared/models/indicateur-groupe.table';
import { DatabaseService } from '@tet/backend/utils/database/database.service';
import type { Transaction } from '@tet/backend/utils/database/transaction.utils';
import { failure, success, type Result } from '@tet/backend/utils/result.type';
import type { SousIndicateurRattache } from '@tet/domain/indicateurs';
import { and, eq, inArray, isNull, or, sql } from 'drizzle-orm';
import { groupBy, mapValues } from 'es-toolkit';

type ParentKey = Readonly<{ parentId: number; collectiviteId: number }>;

export type ParentForTotals = Readonly<{
  totalEstCumulDesSousIndicateurs: boolean;
  precision: number;
  confidentiel: boolean;
}>;

@Injectable()
export class GetIndicateurTotalsRepository {
  constructor(private readonly databaseService: DatabaseService) {}

  async getParentForTotals(
    { parentId, collectiviteId }: ParentKey,
    tx?: Transaction
  ): Promise<ParentForTotals | null> {
    const [parent] = await (tx ?? this.databaseService.db)
      .select({
        totalEstCumulDesSousIndicateurs:
          indicateurDefinitionTable.totalEstCumulDesSousIndicateurs,
        precision: indicateurDefinitionTable.precision,
        confidentiel: sql<boolean>`coalesce(${indicateurCollectiviteTable.confidentiel}, false)`,
      })
      .from(indicateurDefinitionTable)
      .leftJoin(
        indicateurCollectiviteTable,
        and(
          eq(indicateurCollectiviteTable.indicateurId, parentId),
          eq(indicateurCollectiviteTable.collectiviteId, collectiviteId)
        )
      )
      .where(
        and(
          eq(indicateurDefinitionTable.id, parentId),
          or(
            eq(indicateurDefinitionTable.collectiviteId, collectiviteId),
            isNull(indicateurDefinitionTable.collectiviteId)
          )
        )
      )
      .limit(1);

    if (parent === undefined) {
      return null;
    }
    const hasConfidentialAncestor = await this.hasConfidentialAncestor(
      { parentId, collectiviteId },
      tx
    );
    return {
      ...parent,
      confidentiel: parent.confidentiel || hasConfidentialAncestor,
    };
  }

  private async hasConfidentialAncestor(
    { parentId, collectiviteId }: ParentKey,
    tx?: Transaction
  ): Promise<boolean> {
    const queryResult = await (tx ?? this.databaseService.db).execute<{
      confidentiel: boolean;
    }>(sql`
      WITH RECURSIVE ancestors AS (
        SELECT ${indicateurGroupeTable.parent} AS id
        FROM ${indicateurGroupeTable}
        WHERE ${indicateurGroupeTable.enfant} = ${parentId}
        UNION
        SELECT ${indicateurGroupeTable.parent}
        FROM ${indicateurGroupeTable}
        INNER JOIN ancestors ON ${indicateurGroupeTable.enfant} = ancestors.id
      )
      SELECT EXISTS (
        SELECT 1
        FROM ancestors
        INNER JOIN ${indicateurCollectiviteTable}
          ON ${indicateurCollectiviteTable.indicateurId} = ancestors.id
          AND ${indicateurCollectiviteTable.collectiviteId} = ${collectiviteId}
        WHERE ${indicateurCollectiviteTable.confidentiel}
      ) AS confidentiel
    `);
    return queryResult.rows[0]?.confidentiel === true;
  }

  async listSousIndicateursRattaches(
    { parentId, collectiviteId }: ParentKey,
    tx?: Transaction
  ): Promise<SousIndicateurRattache[]> {
    const queryResult = await (tx ?? this.databaseService.db).execute<{
      id: number;
      parent_id: number;
      confidentiel: boolean;
    }>(sql`
      WITH RECURSIVE descendants AS (
        SELECT ${indicateurGroupeTable.enfant} AS id,
               ${indicateurGroupeTable.parent} AS parent_id
        FROM ${indicateurGroupeTable}
        INNER JOIN ${indicateurDefinitionTable}
          ON ${indicateurDefinitionTable.id} = ${indicateurGroupeTable.enfant}
          AND (${indicateurDefinitionTable.collectiviteId} = ${collectiviteId}
            OR ${indicateurDefinitionTable.collectiviteId} IS NULL)
        WHERE ${indicateurGroupeTable.parent} = ${parentId}
        UNION
        SELECT ${indicateurGroupeTable.enfant},
               ${indicateurGroupeTable.parent}
        FROM ${indicateurGroupeTable}
        INNER JOIN descendants ON ${indicateurGroupeTable.parent} = descendants.id
        INNER JOIN ${indicateurDefinitionTable}
          ON ${indicateurDefinitionTable.id} = ${indicateurGroupeTable.enfant}
          AND (${indicateurDefinitionTable.collectiviteId} = ${collectiviteId}
            OR ${indicateurDefinitionTable.collectiviteId} IS NULL)
      )
      SELECT descendants.id,
             descendants.parent_id,
             coalesce(${indicateurCollectiviteTable.confidentiel}, false) AS confidentiel
      FROM descendants
      LEFT JOIN ${indicateurCollectiviteTable}
        ON ${indicateurCollectiviteTable.indicateurId} = descendants.id
        AND ${indicateurCollectiviteTable.collectiviteId} = ${collectiviteId}
      ORDER BY descendants.id
    `);

    return queryResult.rows.map(({ id, parent_id, confidentiel }) => ({
      id,
      parentId: parent_id,
      confidentiel,
    }));
  }

  async listCategoryNamesByIndicateurId(
    {
      indicateurIds,
      collectiviteId,
    }: Readonly<{ indicateurIds: readonly number[]; collectiviteId: number }>,
    tx?: Transaction
  ): Promise<Result<Record<number, string[]>, 'DATABASE_ERROR'>> {
    try {
      const rows = await (tx ?? this.databaseService.db)
        .select({
          indicateurId: indicateurCategorieTagTable.indicateurId,
          nom: categorieTagTable.nom,
        })
        .from(indicateurCategorieTagTable)
        .innerJoin(
          categorieTagTable,
          eq(categorieTagTable.id, indicateurCategorieTagTable.categorieTagId)
        )
        .where(
          and(
            inArray(indicateurCategorieTagTable.indicateurId, [
              ...indicateurIds,
            ]),
            or(
              isNull(categorieTagTable.collectiviteId),
              eq(categorieTagTable.collectiviteId, collectiviteId)
            )
          )
        );
      const linkedRows = rows.flatMap(({ indicateurId, nom }) =>
        indicateurId === null ? [] : [{ indicateurId, nom }]
      );
      return success(
        mapValues(
          groupBy(linkedRows, ({ indicateurId }) => indicateurId),
          (rowsOfIndicateur) => rowsOfIndicateur.map(({ nom }) => nom)
        )
      );
    } catch (error) {
      return failure(
        'DATABASE_ERROR',
        new Error('Échec de la lecture des catégories des sous-indicateurs', {
          cause: error,
        })
      );
    }
  }
}
