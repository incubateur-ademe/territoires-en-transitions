import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { collectiviteTable } from '@tet/backend/collectivites/shared/models/collectivite.table';
import {
  ListFichesSortValue,
  QueryOptionsSchema,
} from '@tet/backend/plans/fiches/list-fiches/list-fiches.request';
import { ficheActionSecteurAttributionTable } from '@tet/backend/plans/fiches/fiche-secteurs/fiche-action-secteur-attribution.table';
import { actionImpactActionTable } from '@tet/backend/plans/fiches/shared/models/action-impact-action.table';
import { ficheActionIndicateurTable } from '@tet/backend/plans/fiches/shared/models/fiche-action-indicateur.table';
import { ficheActionTable } from '@tet/backend/plans/fiches/shared/models/fiche-action.table';
import { historiqueFicheActionTable } from '@tet/backend/plans/fiches/shared/models/historique-fiche-action.table';
import { tempsDeMiseEnOeuvreTable } from '@tet/backend/shared/models/temps-de-mise-en-oeuvre.table';
import { AuthUser } from '@tet/backend/users/models/auth.models';
import { sqlAuthorOrNull } from '@tet/backend/users/models/author.utils';
import { dcpTable } from '@tet/backend/users/models/dcp.table';
import { sqlToDateTimeISO } from '@tet/backend/utils/column.utils';
import { DatabaseService } from '@tet/backend/utils/database/database.service';
import { catchDatabaseFailure } from '@tet/backend/utils/database/catch-database-failure';
import { Transaction } from '@tet/backend/utils/database/transaction.utils';
import { failure, Result, success } from '@tet/backend/utils/result.type';
import { Tag } from '@tet/domain/collectivites';
import {
  FicheWithRelations,
  ListFichesRequestFilters,
} from '@tet/domain/plans';
import { TempsDeMiseEnOeuvre } from '@tet/domain/shared';
import {
  aliasedTable,
  and,
  asc,
  count,
  desc,
  eq,
  getTableColumns,
  inArray,
  isNotNull,
  isNull,
  sql,
  SQL,
  SQLWrapper,
} from 'drizzle-orm';
import { PgColumn } from 'drizzle-orm/pg-core';
import { omit } from 'es-toolkit';
import { ficheActionPiloteTable } from '../shared/models/fiche-action-pilote.table';
import { sousActionOrdreTable } from '../shared/models/sous-action-ordre.table';
import { checkCompletion } from './completion';
import { FichesReadScope } from './fiches-restreintes.rules';
import {
  CountPiloteFichesError,
  ListFichesErrorEnum,
  ListFichesQueryError,
} from './list-fiches.errors';
import { ListFichesBudgetRepository } from './list-fiches-budget.repository';
import {
  formatFiltersForLogs,
  isNotRestreintCondition,
  ListFichesFiltersRepository,
  sousActionTable,
} from './list-fiches-filters.repository';
import { splitFiltersBySousActionScope } from './list-fiches-sous-actions-scope.rules';
import { ListFichesRelationsRepository } from './list-fiches-relations.repository';

type FicheWithoutCompletion = Omit<FicheWithRelations, 'completion'>;

export type SousActionsMatchesCount = {
  /** sous-actions qui satisfont les filtres sur leurs propres champs */
  sousActionsCount: number;
  /** actions parentes de ces sous-actions */
  actionsCount: number;
};

type ListFichesWithReadScopeArgs = {
  collectiviteId: number | null;
  filters?: ListFichesRequestFilters;
  queryOptions?: QueryOptionsSchema;
  tx?: Transaction;
  readScope: FichesReadScope;
};

const toUserIdRequiredFailure = (): Result<never, CountPiloteFichesError> =>
  failure(
    ListFichesErrorEnum.USER_ID_REQUIRED,
    new BadRequestException(
      'Seulement supporté pour les utilisateurs authentifiés'
    )
  );

const sortColumn: Record<Exclude<ListFichesSortValue, 'ordre'>, PgColumn> = {
  modified_at: ficheActionTable.modifiedAt,
  created_at: ficheActionTable.createdAt,
  dateDebut: ficheActionTable.dateDebut,
  titre: ficheActionTable.titre,
};

const sousActionOrdre = sql`(
  select ${sousActionOrdreTable.ordre}
  from ${sousActionOrdreTable}
  where ${sousActionOrdreTable.parentId} = ${ficheActionTable.parentId}
    and ${sousActionOrdreTable.sousActionId} = ${ficheActionTable.id}
)`;

@Injectable()
export class ListFichesRepository {
  private readonly logger = new Logger(ListFichesRepository.name);

  constructor(
    private readonly databaseService: DatabaseService,
    private readonly listFichesFiltersRepository: ListFichesFiltersRepository,
    private readonly listFichesRelationsRepository: ListFichesRelationsRepository,
    private readonly listFichesBudgetRepository: ListFichesBudgetRepository
  ) {}

  async countPiloteFiches(
    collectiviteId: number,
    user: AuthUser,
    subFiches = false
  ): Promise<Result<number, CountPiloteFichesError>> {
    const userId = user.id;
    if (!userId) {
      return toUserIdRequiredFailure();
    }

    return catchDatabaseFailure(async () => {
      const queryResult = await this.databaseService.db
        .select({
          count: count(),
        })
        .from(ficheActionTable)
        .leftJoin(
          ficheActionPiloteTable,
          eq(ficheActionPiloteTable.ficheId, ficheActionTable.id)
        )
        .where(
          and(
            eq(ficheActionTable.collectiviteId, collectiviteId),
            eq(ficheActionPiloteTable.userId, userId),
            eq(ficheActionTable.deleted, false),
            subFiches
              ? isNotNull(ficheActionTable.parentId)
              : isNull(ficheActionTable.parentId)
          )
        );

      return success(queryResult[0]?.count ?? 0);
    });
  }

  async countPiloteFichesIndicateurs(
    collectiviteId: number,
    user: AuthUser
  ): Promise<Result<number, CountPiloteFichesError>> {
    const userId = user.id;
    if (!userId) {
      return toUserIdRequiredFailure();
    }

    return catchDatabaseFailure(async () => {
      const queryResult = await this.databaseService.db
        .select({
          count:
            sql<number>`count(distinct ${ficheActionIndicateurTable.indicateurId})`.mapWith(
              Number
            ),
        })
        .from(ficheActionTable)
        .leftJoin(
          ficheActionPiloteTable,
          eq(ficheActionPiloteTable.ficheId, ficheActionTable.id)
        )
        .leftJoin(
          ficheActionIndicateurTable,
          eq(ficheActionIndicateurTable.ficheId, ficheActionTable.id)
        )
        .where(
          and(
            eq(ficheActionTable.collectiviteId, collectiviteId),
            eq(ficheActionPiloteTable.userId, userId),
            eq(ficheActionTable.deleted, false),
            isNotNull(ficheActionIndicateurTable.indicateurId),
            isNull(ficheActionTable.parentId)
          )
        );

      return success(queryResult[0]?.count ?? 0);
    });
  }

  private getFicheIdsQuery({
    collectiviteId,
    filters,
    queryOptions,
    tx,
    readScope,
  }: ListFichesWithReadScopeArgs) {
    if (filters && Object.keys(filters).length > 0) {
      const filterSummary = formatFiltersForLogs(filters);
      this.logger.log(
        `Récupération des fiches action pour la collectivité ${collectiviteId} ${
          filterSummary ? `(filtre(s) appliqué(s): ${filterSummary})` : ''
        }`
      );
    } else {
      this.logger.log(
        `Récupération des toutes les fiches action pour la collectivité ${collectiviteId}`
      );
    }

    const conditions: (SQLWrapper | SQL | undefined)[] =
      this.listFichesFiltersRepository.getConditions({
        collectiviteId,
        filters,
        readScope,
      });

    const ficheIdsQuery = (tx || this.databaseService.db)
      .select({
        id: ficheActionTable.id,
        count: sql<number>`(count(*) over())::int`,
      })
      .from(ficheActionTable);

    ficheIdsQuery.where(and(...conditions));

    if (queryOptions?.sort) {
      queryOptions.sort.forEach((sort) => {
        if (sort.field === 'ordre') {
          const inDirection = sort.direction === 'asc' ? asc : desc;
          ficheIdsQuery.orderBy(
            inDirection(sousActionOrdre),
            inDirection(ficheActionTable.createdAt),
            inDirection(ficheActionTable.id)
          );
          return;
        }

        const column = sortColumn[sort.field];

        if (column === ficheActionTable.titre) {
          const orderByWithCollation = sql`${column} collate numeric_with_case_and_accent_insensitive ${
            sort.direction === 'asc' ? sql`asc` : sql`desc`
          } nulls last`;

          ficheIdsQuery.orderBy(
            orderByWithCollation,
            // Prevent nulls (at the end) to be randomly reordered when updated
            asc(ficheActionTable.createdAt)
          );
        } else {
          ficheIdsQuery.orderBy(
            sort.direction === 'asc' ? column : desc(column)
          );
        }
      });
    }

    if (
      queryOptions &&
      queryOptions.limit !== 'all' &&
      queryOptions.page &&
      queryOptions.limit
    ) {
      ficheIdsQuery
        .limit(queryOptions.limit)
        .offset((queryOptions.page - 1) * queryOptions.limit);
    }

    return ficheIdsQuery;
  }

  /** Identifiants seuls, sans charger les fiches ni leurs relations */
  async listFicheIdsWithReadScope(
    args: ListFichesWithReadScopeArgs
  ): Promise<Result<number[], ListFichesQueryError>> {
    return catchDatabaseFailure(async () => {
      const rows = await this.getFicheIdsQuery(args);
      return success(rows.map((row) => row.id));
    });
  }

  async listFichesWithReadScope(
    args: ListFichesWithReadScopeArgs
  ): Promise<
    Result<{ data: FicheWithRelations[]; count: number }, ListFichesQueryError>
  > {
    return catchDatabaseFailure(async () =>
      success(await this.selectFichesWithReadScope(args))
    );
  }

  private async selectFichesWithReadScope({
    collectiviteId,
    filters,
    queryOptions,
    tx,
    readScope,
  }: ListFichesWithReadScopeArgs): Promise<{
    data: FicheWithRelations[];
    count: number;
  }> {
    const ficheIdsQuery = this.getFicheIdsQuery({
      collectiviteId,
      filters,
      queryOptions,
      tx,
      readScope,
    });

    const ficheIdQueryResult = await ficheIdsQuery;
    const ficheIds = ficheIdQueryResult.map((fiche) => fiche.id);
    const count = ficheIdQueryResult[0]?.count ?? 0;

    if (ficheIds.length === 0) {
      return { data: [], count };
    }

    const ficheActionPartenaireTags =
      this.listFichesRelationsRepository.getFicheActionPartenaireTagsQuery(
        ficheIds,
        tx
      );
    const ficheActionThematiques =
      this.listFichesRelationsRepository.getFicheActionThematiquesQuery(
        ficheIds,
        tx
      );
    const ficheActionSousThematiques =
      this.listFichesRelationsRepository.getFicheActionSousThematiquesQuery(
        ficheIds,
        tx
      );
    const ficheActionFinanceurTags =
      this.listFichesRelationsRepository.getFicheActionFinanceurTagsQuery(
        ficheIds,
        tx
      );
    const ficheActionIndicateurs =
      this.listFichesRelationsRepository.getFicheActionIndicateursQuery(
        ficheIds,
        tx
      );
    const ficheActionReferent =
      this.listFichesRelationsRepository.getFicheActionReferentTagsQuery(
        ficheIds,
        tx
      );
    const ficheActionEffetsAttendus =
      this.listFichesRelationsRepository.getFicheActionEffetsAttendusQuery(
        ficheIds,
        tx
      );
    const ficheActionStructureTags =
      this.listFichesRelationsRepository.getFicheActionStructureTagsQuery(
        ficheIds,
        tx
      );
    const ficheActionLibreTags =
      this.listFichesRelationsRepository.getFicheActionLibreTagsQuery(
        ficheIds,
        tx
      );
    const ficheActionPilotes =
      this.listFichesRelationsRepository.getFicheActionPilotesQuery(
        ficheIds,
        tx
      );
    const ficheActionServices =
      this.listFichesRelationsRepository.getFicheActionServicesQuery(
        ficheIds,
        tx
      );
    const ficheActionInstanceGouvernance =
      this.listFichesRelationsRepository.getFicheActionInstanceGouvernanceQuery(
        ficheIds,
        tx
      );
    const ficheActionAxes =
      this.listFichesRelationsRepository.getFicheActionAxesQuery(
        ficheIds,
        filters?.withAxesAncestors,
        tx
      );
    const ficheActionPlans =
      this.listFichesRelationsRepository.getFicheActionPlansQuery(ficheIds, tx);
    const ficheActionEtapes =
      this.listFichesRelationsRepository.getFicheActionEtapesQuery(
        ficheIds,
        tx
      );
    const ficheActionNotes =
      this.listFichesRelationsRepository.getFicheActionNotesQuery(ficheIds, tx);
    const ficheActionMesures =
      this.listFichesRelationsRepository.getFicheActionMesuresQuery(
        ficheIds,
        tx
      );
    const ficheActionFichesLiees =
      this.listFichesRelationsRepository.getFicheActionFichesLieesQuery(
        ficheIds,
        tx
      );
    const ficheActionDocs =
      this.listFichesRelationsRepository.getFicheActionsDocsQuery(ficheIds, tx);
    const ficheActionSharings =
      this.listFichesRelationsRepository.getFicheActionSharingsQuery(
        ficheIds,
        tx
      );
    const ficheActionBudgets =
      this.listFichesBudgetRepository.listFicheBudgetsByFicheId(
        {
          ficheIds,
        },
        { tx }
      );

    const dcpModifiedBy = aliasedTable(dcpTable, 'dcpModifiedBy');
    const historiqueJauge = aliasedTable(
      historiqueFicheActionTable,
      'historique_jauge'
    );

    const query = (tx || this.databaseService.db)
      .select({
        ...getTableColumns(ficheActionTable),
        dateDebut: sqlToDateTimeISO(ficheActionTable.dateDebut),
        dateFin: sqlToDateTimeISO(ficheActionTable.dateFin),
        collectiviteNom: collectiviteTable.nom,
        createdBy: sqlAuthorOrNull({
          userIdColumn: ficheActionTable.createdBy,
          prenomColumn: dcpTable.prenom,
          nomColumn: dcpTable.nom,
        }),
        modifiedBy: sqlAuthorOrNull({
          userIdColumn: dcpModifiedBy.id,
          prenomColumn: dcpModifiedBy.prenom,
          nomColumn: dcpModifiedBy.nom,
        }),
        tempsDeMiseEnOeuvre: sql<TempsDeMiseEnOeuvre>`CASE WHEN ${tempsDeMiseEnOeuvreTable.id} IS NULL THEN NULL ELSE json_build_object('id', ${tempsDeMiseEnOeuvreTable.id}, 'nom', ${tempsDeMiseEnOeuvreTable.nom}) END`,
        partenaires: sql<
          Tag[]
        >`COALESCE(${ficheActionPartenaireTags.partenaireTags}, ARRAY[]::json[])`,
        pilotes: ficheActionPilotes.pilotes,
        libreTags: ficheActionLibreTags.libreTags,
        thematiques: ficheActionThematiques.thematiques,
        secteurs: ficheActionSecteurAttributionTable.secteurs,
        indicateurs: ficheActionIndicateurs.indicateurs,
        sousThematiques: ficheActionSousThematiques.sousThematiques,
        structures: ficheActionStructureTags.structureTags,
        instanceGouvernance: ficheActionInstanceGouvernance.instanceGouvernance,
        financeurs: ficheActionFinanceurTags.financeurTags,
        effetsAttendus: ficheActionEffetsAttendus.effetsAttendus,
        referents: ficheActionReferent.referents,
        services: ficheActionServices.services,
        axes: ficheActionAxes.axes,
        plans: ficheActionPlans.plans,
        etapes: ficheActionEtapes.etapes,
        notes: ficheActionNotes.notes,
        mesures: ficheActionMesures.mesures,
        sharedWithCollectivites: ficheActionSharings.sharedWithCollectivites,
        fichesLiees: ficheActionFichesLiees.fichesLiees,
        docs: ficheActionDocs.docs,
        budgets: ficheActionBudgets.budgets,
        actionImpactId: actionImpactActionTable.actionImpactId,
        sousActionsCount:
          this.listFichesFiltersRepository.getSousActionsCountSql(
            filters ?? {},
            readScope.descriptionSearch
          ),
        jaugeModifiedAt: sql<string | null>`(
          select ${sqlToDateTimeISO(sql`max(${historiqueJauge.modifiedAt})`)}
          from ${historiqueFicheActionTable} ${sql.identifier(
          'historique_jauge'
        )}
          where ${historiqueJauge.ficheId} = ${ficheActionTable.id}
            and ${historiqueJauge.jauge} <> coalesce(${
          historiqueJauge.previousJauge
        }, 0)
        )`,
      })
      .from(ficheActionTable)
      .leftJoin(
        ficheActionPartenaireTags,
        eq(ficheActionPartenaireTags.ficheId, ficheActionTable.id)
      )
      .leftJoin(
        ficheActionReferent,
        eq(ficheActionReferent.ficheId, ficheActionTable.id)
      )
      .leftJoin(
        ficheActionIndicateurs,
        eq(ficheActionIndicateurs.ficheId, ficheActionTable.id)
      )
      .leftJoin(
        ficheActionEffetsAttendus,
        eq(ficheActionEffetsAttendus.ficheId, ficheActionTable.id)
      )
      .leftJoin(
        ficheActionStructureTags,
        eq(ficheActionStructureTags.ficheId, ficheActionTable.id)
      )
      .leftJoin(
        ficheActionInstanceGouvernance,
        eq(ficheActionInstanceGouvernance.ficheId, ficheActionTable.id)
      )
      .leftJoin(
        ficheActionFinanceurTags,
        eq(ficheActionFinanceurTags.ficheId, ficheActionTable.id)
      )
      .leftJoin(
        ficheActionLibreTags,
        eq(ficheActionLibreTags.ficheId, ficheActionTable.id)
      )
      .leftJoin(
        ficheActionThematiques,
        eq(ficheActionThematiques.ficheId, ficheActionTable.id)
      )
      .leftJoin(
        ficheActionSousThematiques,
        eq(ficheActionSousThematiques.ficheId, ficheActionTable.id)
      )
      .leftJoin(
        ficheActionPilotes,
        eq(ficheActionPilotes.ficheId, ficheActionTable.id)
      )
      .leftJoin(
        ficheActionServices,
        eq(ficheActionServices.ficheId, ficheActionTable.id)
      )
      .leftJoin(
        ficheActionAxes,
        eq(ficheActionAxes.ficheId, ficheActionTable.id)
      )
      .leftJoin(
        ficheActionPlans,
        eq(ficheActionPlans.ficheId, ficheActionTable.id)
      )
      .leftJoin(
        ficheActionEtapes,
        eq(ficheActionEtapes.ficheId, ficheActionTable.id)
      )
      .leftJoin(
        ficheActionNotes,
        eq(ficheActionNotes.ficheId, ficheActionTable.id)
      )
      .leftJoin(
        ficheActionMesures,
        eq(ficheActionMesures.ficheId, ficheActionTable.id)
      )
      .leftJoin(
        ficheActionSharings,
        eq(ficheActionSharings.ficheId, ficheActionTable.id)
      )
      .leftJoin(
        collectiviteTable,
        eq(collectiviteTable.id, ficheActionTable.collectiviteId)
      )
      .leftJoin(
        ficheActionFichesLiees,
        eq(ficheActionFichesLiees.ficheId, ficheActionTable.id)
      )
      .leftJoin(
        ficheActionDocs,
        eq(ficheActionDocs.ficheId, ficheActionTable.id)
      )
      .leftJoin(
        ficheActionBudgets,
        eq(ficheActionBudgets.ficheId, ficheActionTable.id)
      )
      .leftJoin(dcpTable, eq(dcpTable.id, ficheActionTable.createdBy))
      .leftJoin(
        dcpModifiedBy,
        eq(dcpModifiedBy.id, ficheActionTable.modifiedBy)
      )
      .leftJoin(
        tempsDeMiseEnOeuvreTable,
        eq(tempsDeMiseEnOeuvreTable.id, ficheActionTable.tempsDeMiseEnOeuvre)
      )
      .leftJoin(
        actionImpactActionTable,
        eq(actionImpactActionTable.actionId, sql`${ficheActionTable.id}::text`)
      )
      .leftJoin(
        ficheActionSecteurAttributionTable,
        eq(ficheActionSecteurAttributionTable.ficheId, ficheActionTable.id)
      )
      .where(inArray(ficheActionTable.id, ficheIds));

    if (queryOptions?.sort) {
      //This is added to preserve the order from the ficheIds array
      query.orderBy(
        sql`array_position(ARRAY[${sql.join(
          ficheIds.map((id) => sql`${id}`),
          sql`, `
        )}]::int[], ${ficheActionTable.id})`
      );
    }
    const data = await query;

    const completionData = checkCompletion(
      data as unknown as FicheWithoutCompletion[]
    );

    // checkCompletion renvoie une complétion par fiche, dans le même ordre
    const fichesWithCompletion = data.map((fiche, index) => ({
      ...fiche,
      completion: completionData[index],
    }));

    return { data: fichesWithCompletion, count };
  }

  /**
   * Compte les sous-actions non supprimées qui satisfont les filtres sur leurs
   * propres champs, et leurs actions parentes, quand ces dernières satisfont
   * les autres filtres (plan, thématique…).
   */
  async countSousActionsMatches({
    collectiviteId,
    filters,
    tx,
    readScope,
  }: {
    collectiviteId: number;
    filters: ListFichesRequestFilters;
    tx?: Transaction;
    readScope: FichesReadScope;
  }): Promise<Result<SousActionsMatchesCount, ListFichesQueryError>> {
    return catchDatabaseFailure(async () => {
      const { actionFilters, sousActionFieldFilters } =
        splitFiltersBySousActionScope(filters);
      const actionConditions = this.listFichesFiltersRepository.getConditions({
        collectiviteId,
        filters: omit(actionFilters, [
          'withChildren',
          'onlyChildren',
          'parentsId',
        ]),
        readScope,
      });
      const [result] = await (tx ?? this.databaseService.db)
        .select({
          sousActionsCount: sql<number>`count(*)::int`.mapWith(Number),
          actionsCount:
            sql<number>`count(distinct ${sousActionTable.parentId})::int`.mapWith(
              Number
            ),
        })
        .from(sousActionTable)
        .innerJoin(
          ficheActionTable,
          eq(ficheActionTable.id, sousActionTable.parentId)
        )
        .where(
          and(
            ...actionConditions,
            eq(sousActionTable.deleted, false),
            // restreintes exclues : les sous-actions restreintes aussi
            filters.restreint === false
              ? isNotRestreintCondition(sousActionTable)
              : undefined,
            ...this.listFichesFiltersRepository.getSousActionFieldConditions(
              sousActionTable,
              sousActionFieldFilters,
              readScope.descriptionSearch
            )
          )
        );
      return success({
        sousActionsCount: result?.sousActionsCount ?? 0,
        actionsCount: result?.actionsCount ?? 0,
      });
    });
  }

  async count(
    collectiviteId: number
  ): Promise<Result<number, ListFichesQueryError>> {
    return catchDatabaseFailure(async () => {
      const result = await this.databaseService.db
        .select({
          count: count(),
        })
        .from(ficheActionTable)
        .where(
          and(
            eq(ficheActionTable.collectiviteId, collectiviteId),
            eq(ficheActionTable.deleted, false),
            isNull(ficheActionTable.parentId)
          )
        );
      return success(result[0]?.count ?? 0);
    });
  }
}
