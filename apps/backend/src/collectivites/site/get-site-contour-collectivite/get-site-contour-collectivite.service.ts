import { Injectable, Logger } from '@nestjs/common';
import { collectiviteTable } from '@tet/backend/collectivites/shared/models/collectivite.table';
import { estVisibleDuPublic } from '@tet/backend/demarches/pcaet/list-vue-nationale/list-vue-nationale.repository';
import { DatabaseService } from '@tet/backend/utils/database/database.service';
import { failure, Result, success } from '@tet/backend/utils/result.type';
import {
  CommonError,
  CommonErrorEnum,
} from '@tet/backend/utils/trpc/common-errors';
import { collectiviteTypeEnum } from '@tet/domain/collectivites';
import type { VueNationaleContour } from '@tet/domain/demarches';
import { getErrorMessage } from '@tet/domain/utils';
import { and, eq, inArray, or } from 'drizzle-orm';
import { contourCollectivite } from './contour-collectivite.column';
import type { GetSiteContourCollectiviteInput } from './get-site-contour-collectivite.input';

@Injectable()
export class GetSiteContourCollectiviteService {
  private readonly logger = new Logger(GetSiteContourCollectiviteService.name);

  constructor(private readonly databaseService: DatabaseService) {}

  async get({
    code,
  }: GetSiteContourCollectiviteInput): Promise<
    Result<VueNationaleContour | null, CommonError>
  > {
    try {
      const [row] = await this.databaseService.db
        .select({
          geometrie: contourCollectivite,
        })
        .from(collectiviteTable)
        .where(
          and(
            estVisibleDuPublic,
            or(
              and(
                eq(collectiviteTable.type, collectiviteTypeEnum.COMMUNE),
                eq(collectiviteTable.communeCode, code)
              ),
              and(
                inArray(collectiviteTable.type, [
                  collectiviteTypeEnum.REGION,
                  collectiviteTypeEnum.DEPARTEMENT,
                ]),
                eq(collectiviteTable.siren, code)
              )
            )
          )
        )
        .limit(1);

      return success(row?.geometrie ?? null);
    } catch (error) {
      this.logger.error(
        `Erreur lors de la lecture du contour de la collectivité ${code}: ${getErrorMessage(
          error
        )}`
      );
      return failure(CommonErrorEnum.DATABASE_ERROR);
    }
  }
}
