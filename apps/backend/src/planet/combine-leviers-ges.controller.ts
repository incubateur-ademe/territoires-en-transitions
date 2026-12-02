import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiBody,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnprocessableEntityResponse,
} from '@nestjs/swagger';
import { ApiUsageEnum } from '@tet/backend/utils/api/api-usage-type.enum';
import { ApiUsage } from '@tet/backend/utils/api/api-usage.decorator';
import { createControllerErrorHandler } from '@tet/backend/utils/nest/controller-error-handler';
import type { CombinationEstimate } from '@incubateur-ademe/planet';
import { CombineLeviersGesService } from './combine-leviers-ges.service';
import { levierGesErrorConfig } from './levier-ges.errors';

@ApiTags('PlanET')
@ApiBearerAuth()
@Controller('planet')
export class CombineLeviersGesController {
  private readonly getResultDataOrThrow =
    createControllerErrorHandler(levierGesErrorConfig);

  constructor(
    private readonly combineLeviersGesService: CombineLeviersGesService
  ) {}

  @Post('scenarios')
  @HttpCode(HttpStatus.OK)
  @ApiUsage([ApiUsageEnum.EXTERNAL_API])
  @ApiOperation({
    summary:
      'Estimation des tonnes de CO2e évitées par an par un scénario global, qui enchaîne les leviers d’un même secteur',
    description:
      "Chaque levier s'applique sur ce qu'a laissé le précédent : additionner les estimations des leviers un à un compterait deux fois les mêmes tonnes. `id` désigne le scénario : `scenario_residentiel`, `scenario_personnes`, `scenario_marchandises`, `scenario_dechets`, `scenario_agriculture` ou `scenario_utcatf`. Les paramètres de chaque levier se saisissent dans `parameters`, un bloc par levier, et `parameters.projection` ajoute l'évolution du territoire à l'horizon. Restituer systématiquement les `limits` et `appliedAssumptions` renvoyées avec le résultat.",
  })
  @ApiBody({
    schema: {
      type: 'object',
      required: ['id', 'territory', 'parameters'],
      properties: {
        id: { type: 'string', example: 'scenario_dechets' },
        territory: {
          type: 'object',
          properties: {
            level: {
              type: 'string',
              enum: ['region', 'departement', 'epci'],
            },
            code: { type: 'string' },
          },
        },
        parameters: { type: 'object' },
      },
    },
  })
  @ApiOkResponse({
    description:
      'Réduction du scénario, statut, hypothèses appliquées, limites, jeux de données et détail des étapes',
    schema: { type: 'object' },
  })
  @ApiBadRequestResponse({
    description:
      'Requête invalide : scénario inconnu ou paramètres invalides (paramètres fautifs listés dans `message`)',
  })
  @ApiNotFoundResponse({ description: 'Territoire inconnu' })
  @ApiUnprocessableEntityResponse({
    description:
      'Scénario non calculé à ce niveau, territoire hors du périmètre de PlanET V1, ou territoire sans donnée',
  })
  combine(@Body() request: unknown): CombinationEstimate {
    return this.getResultDataOrThrow(
      this.combineLeviersGesService.combine(request)
    );
  }
}
