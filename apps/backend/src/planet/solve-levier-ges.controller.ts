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
  SOLUTION_JSON_SCHEMA,
  SOLVE_REQUEST_JSON_SCHEMA,
  type Solution,
  type SolveInput,
} from '@incubateur-ademe/planet';
import { levierGesErrorConfig } from './levier-ges.errors';
import { SolveLevierGesService } from './solve-levier-ges.service';
import { toOpenApiSchema } from './to-open-api-schema';

@ApiTags('PlanET')
@ApiBearerAuth()
@Controller('planet')
export class SolveLevierGesController {
  private readonly getResultDataOrThrow =
    createControllerErrorHandler(levierGesErrorConfig);

  constructor(private readonly solveLevierGesService: SolveLevierGesService) {}

  @Post('solutions')
  @HttpCode(HttpStatus.OK)
  @ApiUsage([ApiUsageEnum.EXTERNAL_API])
  @ApiOperation({
    summary:
      "Valeur d'un paramètre d'un levier de décarbonation qui évite une réduction cible de CO2e par an",
    description:
      "Calcul inverse de l'estimation : les autres paramètres de la requête restent fixés. Chaque appel relance l'estimation plusieurs centaines de fois au plus, à réserver à une recherche ponctuelle.",
  })
  @ApiBody({ schema: toOpenApiSchema(SOLVE_REQUEST_JSON_SCHEMA) })
  @ApiOkResponse({ schema: toOpenApiSchema(SOLUTION_JSON_SCHEMA) })
  @ApiBadRequestResponse({
    description:
      'Requête invalide : levier, paramètre cherché ou cible invalides (détail dans `message`)',
  })
  @ApiNotFoundResponse({ description: 'Territoire inconnu' })
  @ApiUnprocessableEntityResponse({
    description:
      "Cible hors d'atteinte, paramètre dont la réduction n'est pas monotone, levier non calculé à ce niveau, ou territoire sans donnée",
  })
  solve(@Body() input: SolveInput): Solution {
    return this.getResultDataOrThrow(this.solveLevierGesService.solve(input));
  }
}
