import { toReadPermissionDeniedFailure } from '@tet/backend/indicateurs/indicateurs/list-indicateurs/list-indicateurs.errors';
import { catchDatabaseFailure } from '@tet/backend/utils/database/catch-database-failure';
import { failure, Result, success } from '@tet/backend/utils/result.type';
import {
  INDICATEUR_SOURCES_WITH_DEDICATED_METADATA,
  IndicateurPeriodiciteEnum,
  SOURCES_TRAJECTOIRE,
} from '@tet/domain/indicateurs';
import { Injectable, Logger } from '@nestjs/common';
import CollectivitesService from '@tet/backend/collectivites/services/collectivites.service';
import { collectiviteTable } from '@tet/backend/collectivites/shared/models/collectivite.table';
import { PermissionService } from '@tet/backend/users/authorizations/permission.service';
import {
  aliasedTable,
  and,
  asc,
  countDistinct,
  eq,
  inArray,
  isNotNull,
  max,
  notInArray,
  sql,
} from 'drizzle-orm';
import { DatabaseService } from '../../../utils/database/database.service';

import { indicateurSourceMetadonneeTable } from '@tet/backend/indicateurs/shared/models/indicateur-source-metadonnee.table';
import { indicateurSourceTable } from '@tet/backend/indicateurs/shared/models/indicateur-source.table';
import { AuthUser } from '@tet/backend/users/models/auth.models';
import { ResourceType } from '@tet/domain/users';
import { ReadValeursError } from '../read-valeurs.errors';
import { indicateurValeurTable } from '../indicateur-valeur.table';
import { GetMoyenneCollectivitesRequest } from './get-moyenne-collectivites.request';
import { GetMoyennesCollectivitesRequest } from './get-moyennes-collectivites.request';
import { ValeursMoyenneDTO } from './valeurs-moyenne.dto';

@Injectable()
export default class ValeursMoyenneService {
  private readonly logger = new Logger(ValeursMoyenneService.name);

  constructor(
    private readonly databaseService: DatabaseService,
    private readonly permissionService: PermissionService,
    private readonly collectiviteService: CollectivitesService
  ) {}

  /**
   * Donne la moyenne par date d'un indicateur pour les collectivités de même type
   */
  getMoyenneCollectivites(
    options: GetMoyenneCollectivitesRequest,
    user?: AuthUser
  ): Promise<Result<ValeursMoyenneDTO | null, ReadValeursError>> {
    return catchDatabaseFailure(async () => {
      const { indicateurId, ...rest } = options;
      const result = await this.readMoyennes(
        { ...rest, indicateurIds: [indicateurId] },
        user
      );
      if (!result.success) return result;
      return success(result.data?.[0] ?? null);
    });
  }

  getMoyennesCollectivites(
    options: GetMoyennesCollectivitesRequest,
    user?: AuthUser
  ): Promise<Result<ValeursMoyenneDTO[], ReadValeursError>> {
    return catchDatabaseFailure(async () => {
      const result = await this.readMoyennes(options, user);
      if (!result.success) return result;
      return success(result.data ?? []);
    });
  }

  private async checkReadAllowed(
    user: AuthUser,
    collectiviteId: number
  ): Promise<Result<void, ReadValeursError>> {
    const isPrivateResult = await this.collectiviteService.isPrivate(
      collectiviteId
    );
    if (!isPrivateResult.success) {
      return failure(isPrivateResult.error, isPrivateResult.cause);
    }
    const operation = isPrivateResult.data
      ? 'indicateurs.indicateurs.read_confidentiel'
      : 'indicateurs.indicateurs.read';
    const permission = await this.permissionService.isAllowed(
      user,
      operation,
      ResourceType.COLLECTIVITE,
      { collectiviteId }
    );
    if (permission.success) return success(undefined);
    return toReadPermissionDeniedFailure({
      userId: user.id,
      collectiviteId,
      isApiKeyDenied: !this.permissionService.isApiKeyAllowed(user, operation)
        .success,
      operation,
    });
  }

  private async readMoyennes(
    options: GetMoyennesCollectivitesRequest,
    user?: AuthUser
  ): Promise<Result<ValeursMoyenneDTO[] | null, ReadValeursError>> {
    const { collectiviteId, indicateurIds } = options;

    if (user) {
      const readPermission = await this.checkReadAllowed(user, collectiviteId);
      if (!readPermission.success) return readPermission;
    }

    this.logger.log(
      `Récupération des valeurs moyenne de plusieurs indicateurs selon ces options : ${JSON.stringify(
        options
      )}`
    );

    const iv = aliasedTable(indicateurValeurTable, 'iv');
    const ism = aliasedTable(indicateurSourceMetadonneeTable, 'ism');
    const s = aliasedTable(indicateurSourceTable, 's');
    const c = aliasedTable(collectiviteTable, 'c');

    // type_collectivite selon la logique: epci + nature_insee S% -> syndicat, sinon nature_insee ou type
    const typeCollectiviteExpr = sql<string>`CASE
      WHEN ${c.type} = 'epci' THEN
        CASE WHEN ${c.natureInsee}::text ~~ 'S%' THEN 'syndicat'::text ELSE ${c.natureInsee} END
      ELSE ${c.type}
    END`;

    const typeCollectiviteResult = await this.databaseService.db
      .select({
        typeCollectivite: typeCollectiviteExpr,
      })
      .from(c)
      .where(eq(c.id, collectiviteId))
      .limit(1)
      .then((result) => result[0]);

    if (!typeCollectiviteResult) {
      return success(null);
    }

    const { typeCollectivite } = typeCollectiviteResult;

    // sous-requête pour avoir toutes les valeurs disponibles pour les
    // collectivités de même type, et le rang d'affichage de la source associée
    // à chaque valeur
    const filteredSources = this.databaseService.db.$with('filteredSources').as(
      this.databaseService.db
        .select({
          indicateurId: iv.indicateurId,
          collectiviteId: iv.collectiviteId,
          dateValeur: iv.dateValeur,
          resultat: iv.resultat,
          sourceId: ism.sourceId,
          sourceLibelle: s.libelle,
          ordreAffichage: s.ordreAffichage,
          rank: sql<number>`rank() over (partition by ${iv.indicateurId}, ${iv.dateValeur} order by ${s.ordreAffichage})`.as(
            'rank'
          ),
        })
        .from(iv)
        .innerJoin(c, eq(iv.collectiviteId, c.id))
        .leftJoin(ism, eq(iv.metadonneeId, ism.id))
        .leftJoin(s, eq(s.id, ism.sourceId))
        .where(
          and(
            sql`${typeCollectiviteExpr} IS NOT DISTINCT FROM ${typeCollectivite}`,
            isNotNull(iv.resultat),
            isNotNull(iv.metadonneeId),
            // Trajectoires and values owned by a démarche or plan do not
            // contribute to the national average of shared sources.
            notInArray(ism.sourceId, [
              ...SOURCES_TRAJECTOIRE,
              ...INDICATEUR_SOURCES_WITH_DEDICATED_METADATA,
            ]),
            eq(
              iv.periodicite,
              options.periodicite ?? IndicateurPeriodiciteEnum.ANNUELLE
            ),
            inArray(iv.indicateurId, indicateurIds)
          )
        )
    );

    // sous-requête pour avoir les résultats pour la meilleure source disponible
    // (celle avec le rang 1)
    const results = this.databaseService.db.$with('results').as(
      this.databaseService.db
        .select({
          indicateurId: filteredSources.indicateurId,
          sourceLibelle: filteredSources.sourceLibelle,
          dateValeur: filteredSources.dateValeur,
          valeur: sql`round(avg(${filteredSources.resultat})::numeric, 2)`
            .mapWith(Number)
            .as('valeur'),
          nbCollectivites: countDistinct(filteredSources.collectiviteId).as(
            'nbCollectivites'
          ),
        })
        .from(filteredSources)
        .where(eq(filteredSources.rank, 1))
        .groupBy(
          filteredSources.indicateurId,
          filteredSources.dateValeur,
          filteredSources.sourceLibelle
        )
    );

    // sous-requête pour avoir le nombre de collectivités de l'année la plus renseignée
    const mostCompleted = this.databaseService.db.$with('mostCompleted').as(
      this.databaseService.db
        .select({
          indicateurId: results.indicateurId,
          total: max(results.nbCollectivites).as('total'),
        })
        .from(results)
        .groupBy(results.indicateurId)
    );

    // exécute la requête complète et filtre les résultats pour conserver que
    // ceux avec des données renseignées pour au moins 75% du nb de
    // collectivités pour l’année la plus renseignée
    const query = this.databaseService.db
      .with(filteredSources, results, mostCompleted)
      .select({
        indicateurId: results.indicateurId,
        sourceLibelle: results.sourceLibelle,
        dateValeur: results.dateValeur,
        valeur: results.valeur,
      })
      .from(results)
      .innerJoin(
        mostCompleted,
        eq(results.indicateurId, mostCompleted.indicateurId)
      )
      .where(
        sql`(${results.nbCollectivites}/${mostCompleted.total}::float) > 0.75`
      )
      .orderBy(asc(results.dateValeur));

    const rows = await query;
    this.logger.log(
      `Récupération de ${rows.length} valeurs moyenne pour ${indicateurIds.length} indicateurs`
    );

    return success(
      indicateurIds.map((indicateurId) => ({
        indicateurId,
        typeCollectivite: typeCollectivite ?? '',
        valeurs: rows
          .filter((row) => row.indicateurId === indicateurId)
          .map(({ sourceLibelle, dateValeur, valeur }) => ({
            sourceLibelle,
            dateValeur,
            valeur,
          })),
      }))
    );
  }
}
