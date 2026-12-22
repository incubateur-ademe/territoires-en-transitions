import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { ListCollectiviteApiResponse } from '@tet/backend/collectivites/list-collectivites/list-collectivites.api-response';
import { ListCollectiviteInput } from '@tet/backend/collectivites/list-collectivites/list-collectivites.input';
import { CollectiviteNatureType } from '@tet/backend/collectivites/shared/models/collectivite-banatic-type.table';
import { collectiviteRelationsTable } from '@tet/backend/collectivites/shared/models/collectivite-relations.table';
import { cotTable } from '@tet/backend/referentiels/labellisations/cot.table';
import { PermissionService } from '@tet/backend/users/authorizations/permission.service';
import { utilisateurCollectiviteAccessTable } from '@tet/backend/users/authorizations/utilisateur-collectivite-access.table';
import { sqlToDateTimeISO } from '@tet/backend/utils/column.utils';
import {
  CollectivitePublic,
  CollectiviteResume,
  CollectiviteType,
  servicesDeconcentresTypes,
} from '@tet/domain/collectivites';
import {
  aliasedTable,
  and,
  asc,
  desc,
  eq,
  getTableColumns,
  notInArray,
  SQL,
  sql,
  SQLWrapper,
} from 'drizzle-orm';
import { DatabaseService } from '../../utils/database/database.service';
import { collectiviteTable } from '../shared/models/collectivite.table';
import { departementTable } from '../shared/models/imports-departement.table';
import { regionTable } from '../shared/models/imports-region.table';
import { GetCollectiviteInput } from './get-collectivite.input';

/**
 * Minimum population for a commune to be imported in the platform
 */
export const MIN_COMMUNE_POPULATION = 3000;

/** Libellés des sources de population par type de collectivité */
const POPULATION_SOURCE_LABELS = {
  commune: 'Insee Populations légales 2020 parues 29/12/2022',
  epci: 'BANATIC 2023',
} as const;

@Injectable()
export default class ListCollectivitesService {
  private readonly logger = new Logger(ListCollectivitesService.name);

  constructor(
    private readonly db: DatabaseService,
    private readonly permissionService: PermissionService
  ) {}

  private getCollectiviteParentsQuery() {
    const parentCollectivite = aliasedTable(
      collectiviteTable,
      'collectiviteParents'
    );

    return this.db.db
      .select({
        collectiviteId: collectiviteRelationsTable.id,
        parentIds: sql<
          string[]
        >`array_agg(${collectiviteRelationsTable.parentId})`.as('parent_ids'),
        parents: sql<
          CollectiviteResume[]
        >`array_agg(json_build_object('id', ${collectiviteRelationsTable.parentId}, 'nom', ${parentCollectivite.nom}, 'siren', ${parentCollectivite.siren}, 'natureInsee', ${parentCollectivite.natureInsee}, 'type', ${parentCollectivite.type} ) ORDER BY naturalsort(${parentCollectivite.nom}) ASC)`.as(
          'parents'
        ),
      })
      .from(collectiviteRelationsTable)
      .leftJoin(
        parentCollectivite,
        eq(parentCollectivite.id, collectiviteRelationsTable.parentId)
      )
      .groupBy(collectiviteRelationsTable.id)
      .as('collectiviteParents');
  }

  private getCollectiviteEnfantsQuery() {
    const enfantsCollectivite = aliasedTable(
      collectiviteTable,
      'collectiviteEnfants'
    );

    return this.db.db
      .select({
        collectiviteId: collectiviteRelationsTable.parentId,
        enfantIds: sql<
          string[]
        >`array_agg(${collectiviteRelationsTable.id})`.as('enfant_ids'),
        enfants: sql<
          CollectiviteResume[]
        >`array_agg(json_build_object('id', ${collectiviteRelationsTable.id}, 'nom', ${enfantsCollectivite.nom}, 'siren', ${enfantsCollectivite.siren}, 'communeCode', ${enfantsCollectivite.communeCode}, 'natureInsee', ${enfantsCollectivite.natureInsee}, 'type', ${enfantsCollectivite.type} )  ORDER BY ${enfantsCollectivite.nom} ASC)`.as(
          'enfants'
        ),
      })
      .from(collectiviteRelationsTable)
      .leftJoin(
        enfantsCollectivite,
        eq(enfantsCollectivite.id, collectiviteRelationsTable.id)
      )
      .groupBy(collectiviteRelationsTable.parentId)
      .as('collectiviteEnfants');
  }

  async getCollectiviteByAnyIdentifiant(
    input: GetCollectiviteInput
  ): Promise<CollectivitePublic> {
    if (!input.collectiviteId && !input.siren && !input.communeCode) {
      throw new BadRequestException(
        'collectiviteId or siren or communeCode is required'
      );
    }

    const collectivites = await this.listCollectivites({
      ...input,
      fieldsMode: 'public',
      withRelations: input.withRelations ?? true,
      page: 1,
      limit: 1,
    });

    if (!collectivites.data.length) {
      throw new NotFoundException(
        `Collectivité avec l'identifiant ${
          input.collectiviteId || input.siren || input.communeCode
        } introuvable`
      );
    }
    return collectivites.data[0] as CollectivitePublic;
  }

  async listCollectivites(
    input: ListCollectiviteInput
  ): Promise<ListCollectiviteApiResponse> {
    const db = this.db.db;

    const collectiviteParents = this.getCollectiviteParentsQuery();
    const collectiviteEnfants = this.getCollectiviteEnfantsQuery();

    const relationsFields = input.withRelations
      ? {
          parents: collectiviteParents.parents,
          enfants: collectiviteEnfants.enfants,
        }
      : ({} as {
          parents: SQL.Aliased<CollectiviteResume[]>;
          enfants: SQL.Aliased<CollectiviteResume[]>;
        });

    // Activée : au moins un membre actif. `in` plutôt que `exists` : un seul
    // parcours des droits, haché, quel que soit le nombre de collectivités.
    const isActivated = sql<boolean>`${collectiviteTable.id} in (select ${utilisateurCollectiviteAccessTable.collectiviteId} from ${utilisateurCollectiviteAccessTable} where ${utilisateurCollectiviteAccessTable.isActive})`;

    const isModeResume = !input.fieldsMode || input.fieldsMode === 'resume';
    const fields = isModeResume
      ? {
          id: collectiviteTable.id,
          nom: collectiviteTable.nom,
          siren: collectiviteTable.siren,
          communeCode: collectiviteTable.communeCode,
          natureInsee: sql<CollectiviteNatureType>`${collectiviteTable.natureInsee}`,
          type: sql<CollectiviteType>`${collectiviteTable.type}`,
          activeCOT: sql<boolean>`coalesce(${cotTable.actif}, false)`,
          isActivated,
          ...relationsFields,
        }
      : {
          ...getTableColumns(collectiviteTable),
          createdAt: sqlToDateTimeISO(collectiviteTable.createdAt),
          modifiedAt: sqlToDateTimeISO(collectiviteTable.modifiedAt),
          type: sql<CollectiviteType>`${collectiviteTable.type}`,
          activeCOT: sql<boolean>`coalesce(${cotTable.actif}, false)`,
          isActivated,
          natureInsee: sql<CollectiviteNatureType>`${collectiviteTable.natureInsee}`,
          regionName: regionTable.libelle,
          departementName: departementTable.libelle,
          populationSource: sql<
            string | null
          >`case when ${collectiviteTable.type} = 'commune' then ${POPULATION_SOURCE_LABELS.commune} when ${collectiviteTable.type} = 'epci' then ${POPULATION_SOURCE_LABELS.epci} else null end`,
          ...relationsFields,
        };

    let baseRequest = db
      .select(fields)
      .from(collectiviteTable)
      .leftJoin(cotTable, eq(cotTable.collectiviteId, collectiviteTable.id));

    if (!isModeResume) {
      baseRequest = baseRequest
        .leftJoin(
          regionTable,
          eq(collectiviteTable.regionCode, regionTable.code)
        )
        .leftJoin(
          departementTable,
          eq(collectiviteTable.departementCode, departementTable.code)
        );
    }

    const request = input.withRelations
      ? baseRequest
          .leftJoin(
            collectiviteParents,
            eq(collectiviteTable.id, collectiviteParents.collectiviteId)
          )
          .leftJoin(
            collectiviteEnfants,
            eq(collectiviteTable.id, collectiviteEnfants.collectiviteId)
          )
      : baseRequest;

    const whereConditions: (SQLWrapper | SQL)[] = [];

    if (input?.collectiviteId) {
      whereConditions.push(eq(collectiviteTable.id, input.collectiviteId));
    }

    if (input?.type) {
      whereConditions.push(eq(collectiviteTable.type, input.type));
    }

    if (input?.joinableOnly) {
      whereConditions.push(
        notInArray(collectiviteTable.type, [...servicesDeconcentresTypes])
      );
    }

    if (input?.natureInsee) {
      whereConditions.push(
        eq(collectiviteTable.natureInsee, input.natureInsee)
      );
    }

    if (input?.siren) {
      whereConditions.push(eq(collectiviteTable.siren, input.siren));
    }

    if (input?.communeCode) {
      whereConditions.push(
        eq(collectiviteTable.communeCode, input.communeCode)
      );
    }

    if (input?.text) {
      whereConditions.push(
        sql`unaccent
          (${collectiviteTable.nom})
          ILIKE unaccent(
          ${'%' + input.text + '%'}
          )`
      );
    }

    if (whereConditions.length > 0) {
      request.where(and(...whereConditions));
    }

    const orderByClause = input.text
      ? [desc(sql`similarity(${collectiviteTable.nom}, ${input.text})`)]
      : [
          asc(
            sql`CASE WHEN ${collectiviteTable.nom} LIKE '#%' THEN 1 ELSE 0 END`
          ),
          asc(collectiviteTable.nom),
        ];

    const dynamicRequest = request.$dynamic();
    const page = input.page;
    const pageSize = input.limit;

    if (pageSize && pageSize > 0) {
      const data = await dynamicRequest
        .orderBy(...orderByClause)
        .limit(pageSize)
        .offset((page - 1) * pageSize);

      const countQuery = db
        .select({ count: sql<number>`count(*)::int` })
        .from(collectiviteTable);
      const [total] = await (whereConditions.length > 0
        ? countQuery.where(and(...whereConditions))
        : countQuery);
      const count = Number(total?.count ?? 0);

      return {
        data,
        count,
        page,
        pageSize,
        pageCount: Math.ceil(count / pageSize),
      };
    }

    const data = await dynamicRequest.orderBy(...orderByClause);

    return {
      data,
      count: data.length,
      page: 1,
      pageSize: data.length,
      pageCount: 1,
    };
  }
}
