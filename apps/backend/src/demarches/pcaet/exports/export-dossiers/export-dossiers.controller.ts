import {
  Body,
  Controller,
  HttpCode,
  Logger,
  Post,
  Res,
  UnauthorizedException,
} from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import { TokenInfo } from '@tet/backend/users/decorators/token-info.decorators';
import {
  isAuthenticatedUser,
  type AuthUser,
} from '@tet/backend/users/models/auth.models';
import { ApiUsageEnum } from '@tet/backend/utils/api/api-usage-type.enum';
import { ApiUsage } from '@tet/backend/utils/api/api-usage.decorator';
import { ARCHIVE_ZIP_CONTENT_TYPE } from '@tet/backend/utils/archive/archive-assembly.service';
import { buildAttachmentContentDisposition } from '@tet/backend/utils/archive/build-content-disposition.utils';
import { createControllerErrorHandler } from '@tet/backend/utils/nest/controller-error-handler';
import type { Response } from 'express';
import { ExportDossiersPlansService } from './export-dossiers-plans.service';
import { ZodValidationPipe } from 'nestjs-zod';
import { exportDossiersErrorConfig } from './export-dossiers.errors';
import {
  exportDossiersInputSchema,
  type ExportDossiersInput,
} from './export-dossiers.input';
import { ExportDossiersService } from './export-dossiers.service';

const XLSX_CONTENT_TYPE =
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

/**
 * Les exports des dossiers que retient la liste d'un service instructeur : le
 * classeur des indicateurs, l'archive des plans. En POST : les filtres de la
 * liste sont des tableaux, plus simples à porter en JSON qu'en paramètres de
 * requête. Rien n'est écrit.
 */
@ApiExcludeController()
@Controller('demarches/pcaet/exports/dossiers')
export class ExportDossiersController {
  private readonly logger = new Logger(ExportDossiersController.name);

  constructor(
    private readonly exportDossiersService: ExportDossiersService,
    private readonly exportDossiersPlansService: ExportDossiersPlansService
  ) {}

  private readonly getResultDataOrThrowError = createControllerErrorHandler(
    exportDossiersErrorConfig
  );

  @Post('indicateurs')
  @HttpCode(200)
  @ApiUsage([ApiUsageEnum.APP])
  async exportIndicateurs(
    @Body(new ZodValidationPipe(exportDossiersInputSchema))
    input: ExportDossiersInput,
    @TokenInfo() user: AuthUser,
    @Res() response: Response
  ): Promise<void> {
    // Le guard laisse passer un jeton service_role, qui contournerait les
    // contrôles de permission : un utilisateur identifié est requis.
    if (!isAuthenticatedUser(user)) {
      throw new UnauthorizedException();
    }
    const result = await this.exportDossiersService.exportIndicateurs(input, {
      user,
    });
    const { filename, content } = this.getResultDataOrThrowError(result);

    response.set('Content-Type', XLSX_CONTENT_TYPE);
    response.set(
      'Content-Disposition',
      buildAttachmentContentDisposition(filename)
    );
    response.set('Access-Control-Expose-Headers', 'Content-Disposition');
    response.send(content);
  }

  @Post('plans')
  @HttpCode(200)
  @ApiUsage([ApiUsageEnum.APP])
  async exportPlans(
    @Body(new ZodValidationPipe(exportDossiersInputSchema))
    input: ExportDossiersInput,
    @TokenInfo() user: AuthUser,
    @Res() response: Response
  ): Promise<void> {
    if (!isAuthenticatedUser(user)) {
      throw new UnauthorizedException();
    }
    const prepared = await this.exportDossiersPlansService.preparePlansArchive(
      input,
      {
        user,
      }
    );
    const { filename, writeTo } = this.getResultDataOrThrowError(prepared);

    response.set('Content-Type', ARCHIVE_ZIP_CONTENT_TYPE);
    response.set(
      'Content-Disposition',
      buildAttachmentContentDisposition(filename)
    );
    response.set('Access-Control-Expose-Headers', 'Content-Disposition');

    const written = await writeTo(response);
    if (!written.success) {
      this.logger.error(
        'Archive des plans interrompue après l’envoi des en-têtes'
      );
      // Sans cela, la réponse pourrait se terminer proprement et le client
      // prendrait l'archive tronquée pour complète.
      response.destroy();
    }
  }
}
