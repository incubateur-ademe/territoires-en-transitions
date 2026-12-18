import {
  All,
  Controller,
  Get,
  MethodNotAllowedException,
  Query,
  Res,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiExcludeEndpoint,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { AllowPublicAccess } from '@tet/backend/users/decorators/allow-public-access.decorator';
import { ApiUsageEnum } from '@tet/backend/utils/api/api-usage-type.enum';
import { ApiUsage } from '@tet/backend/utils/api/api-usage.decorator';
import { createControllerErrorHandler } from '@tet/backend/utils/nest/controller-error-handler';
import type { Response } from 'express';
import { createZodDto } from 'nestjs-zod';
import { getNorthStarMetricInputSchema } from './get-north-star-metric.input';
import { getNorthStarMetricOutputSchema } from './get-north-star-metric.output';
import { getCacheMaxAgeSeconds } from './get-north-star-metric.rules';
import { GetNorthStarMetricService } from './get-north-star-metric.service';

/** Chemin imposé par la spec commune aux startups : servi hors du préfixe
 * `api/v1` (cf. `GLOBAL_PREFIX_EXCLUDED_PATHS`). */
export const STATS_ROUTE_PATH = 'api/stats';

class GetNorthStarMetricInputClass extends createZodDto(
  getNorthStarMetricInputSchema
) {}

class GetNorthStarMetricOutputClass extends createZodDto(
  getNorthStarMetricOutputSchema
) {}

@ApiTags('Statistiques')
@Controller(STATS_ROUTE_PATH)
export class GetNorthStarMetricController {
  private readonly getResultDataOrThrowError = createControllerErrorHandler();

  constructor(
    private readonly getNorthStarMetricService: GetNorthStarMetricService
  ) {}

  @AllowPublicAccess()
  @ApiUsage([ApiUsageEnum.EXTERNAL_API])
  @Get()
  @ApiOperation({
    summary: 'Nombre de fiches action créées par période.',
    description:
      'KPI publique de la startup, au format commun de l’Accélérateur de la transition écologique. Valeurs non cumulées, une par période jusqu’à la période en cours incluse, 0 quand rien n’a été créé.',
  })
  @ApiOkResponse({ type: GetNorthStarMetricOutputClass })
  @ApiBadRequestResponse({
    description: '`since` ou `periodicity` invalide.',
  })
  async getNorthStarMetric(
    @Query() input: GetNorthStarMetricInputClass,
    @Res({ passthrough: true }) res: Response
  ) {
    const now = new Date();
    const result = await this.getNorthStarMetricService.getNorthStarMetric(
      input,
      now
    );
    const data = this.getResultDataOrThrowError(result);

    res.setHeader(
      'Cache-Control',
      `public, max-age=${getCacheMaxAgeSeconds({
        now,
        periodicity: input.periodicity,
        sentAt: new Date(),
      })}`
    );
    return data;
  }

  /** La spec n'autorise que GET (et OPTIONS, géré par le middleware CORS). */
  @AllowPublicAccess()
  @ApiExcludeEndpoint()
  @All()
  rejectOtherMethods(@Res({ passthrough: true }) res: Response): never {
    res.setHeader('Allow', 'GET, OPTIONS');
    throw new MethodNotAllowedException();
  }
}
