import { Injectable, Logger } from '@nestjs/common';
import { collectiviteTable } from '@tet/backend/collectivites/shared/models/collectivite.table';
import { departementTable } from '@tet/backend/collectivites/shared/models/imports-departement.table';
import { regionTable } from '@tet/backend/collectivites/shared/models/imports-region.table';
import { estVisibleDuPublic } from '@tet/backend/demarches/pcaet/list-vue-nationale/list-vue-nationale.repository';
import { contourCollectivite } from '@tet/backend/collectivites/site/get-site-contour-collectivite/contour-collectivite.column';
import { utilisateurCollectiviteAccessTable } from '@tet/backend/users/authorizations/utilisateur-collectivite-access.table';
import { DatabaseService } from '@tet/backend/utils/database/database.service';
import { failure, Result, success } from '@tet/backend/utils/result.type';
import {
  CommonError,
  CommonErrorEnum,
} from '@tet/backend/utils/trpc/common-errors';
import { collectiviteTypeEnum } from '@tet/domain/collectivites';
import {
  getEmpriseContour,
  getTypeCollectiviteActive,
  typesCollectiviteActive,
  type VueNationaleActiveLigne,
} from '@tet/domain/demarches';
import { getErrorMessage } from '@tet/domain/utils';
import { and, eq, exists, inArray, sql } from 'drizzle-orm';

@Injectable()
export class ListSiteCollectivitesActivesService {
  private readonly logger = new Logger(
    ListSiteCollectivitesActivesService.name
  );

  constructor(private readonly databaseService: DatabaseService) {}

  async list(): Promise<Result<VueNationaleActiveLigne[], CommonError>> {
    const codeCollectivite = sql<
      string | null
    >`case when ${collectiviteTable.type} = ${collectiviteTypeEnum.COMMUNE} then ${collectiviteTable.communeCode} else ${collectiviteTable.siren} end`;

    try {
      const rows = await this.databaseService.db
        .select({
          code: codeCollectivite,
          nom: collectiviteTable.nom,
          type: collectiviteTable.type,
          natureInsee: collectiviteTable.natureInsee,
          population: collectiviteTable.population,
          region: regionTable.libelle,
          departement: departementTable.libelle,
          geometrie: contourCollectivite,
        })
        .from(collectiviteTable)
        .leftJoin(
          regionTable,
          eq(regionTable.code, collectiviteTable.regionCode)
        )
        .leftJoin(
          departementTable,
          eq(departementTable.code, collectiviteTable.departementCode)
        )
        .where(
          and(
            estVisibleDuPublic,
            inArray(collectiviteTable.type, [...typesCollectiviteActive]),
            sql`${codeCollectivite} is not null`,
            exists(
              this.databaseService.db
                .select({ un: sql`1` })
                .from(utilisateurCollectiviteAccessTable)
                .where(
                  and(
                    eq(
                      utilisateurCollectiviteAccessTable.collectiviteId,
                      collectiviteTable.id
                    ),
                    eq(utilisateurCollectiviteAccessTable.isActive, true)
                  )
                )
            )
          )
        );

      return success(
        rows.flatMap(({ code, geometrie, type, natureInsee, ...ligne }) =>
          code
            ? [
                {
                  ...ligne,
                  code,
                  type: getTypeCollectiviteActive({ type, natureInsee }),
                  emprise: geometrie ? getEmpriseContour(geometrie) : null,
                },
              ]
            : []
        )
      );
    } catch (error) {
      this.logger.error(
        `Erreur lors de la lecture des collectivités actives: ${getErrorMessage(
          error
        )}`
      );
      return failure(CommonErrorEnum.DATABASE_ERROR);
    }
  }
}
