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
import {
  ESTIMATE_REQUEST_JSON_SCHEMA,
  ESTIMATE_RESPONSE_JSON_SCHEMA,
  type Estimate,
} from '@incubateur-ademe/planet';
import { EstimateLevierGesService } from './estimate-levier-ges.service';
import { levierGesErrorConfig } from './levier-ges.errors';
import { toOpenApiSchema } from './to-open-api-schema';

@ApiTags('PlanET')
@ApiBearerAuth()
@Controller('planet')
export class EstimateLevierGesController {
  private readonly getResultDataOrThrow =
    createControllerErrorHandler(levierGesErrorConfig);

  constructor(
    private readonly estimateLevierGesService: EstimateLevierGesService
  ) {}

  @Post('estimations')
  @HttpCode(HttpStatus.OK)
  @ApiUsage([ApiUsageEnum.EXTERNAL_API])
  @ApiOperation({
    summary:
      'Estimation des tonnes de CO2e évitées par an par un levier de décarbonation, pour une région, un département ou un EPCI',
    description:
      "Méthodes de calcul du tableur ADEME PlanET V1. Il s'agit d'estimations : restituer systématiquement les `limits` et `appliedAssumptions` renvoyées avec le résultat.",
  })
  @ApiBody({ schema: toOpenApiSchema(ESTIMATE_REQUEST_JSON_SCHEMA) })
  @ApiOkResponse({ schema: toOpenApiSchema(ESTIMATE_RESPONSE_JSON_SCHEMA) })
  @ApiBadRequestResponse({
    description:
      'Requête invalide : levier inconnu ou paramètres du levier invalides (paramètres fautifs listés dans `message`)',
  })
  @ApiNotFoundResponse({ description: 'Territoire inconnu' })
  @ApiUnprocessableEntityResponse({
    description:
      "Levier non calculé à ce niveau, ou territoire sans donnée (par exemple l'outre-mer)",
  })
  estimate(@Body() request: unknown): Estimate {
    return this.getResultDataOrThrow(
      this.estimateLevierGesService.estimate(request)
    );
  }
}
