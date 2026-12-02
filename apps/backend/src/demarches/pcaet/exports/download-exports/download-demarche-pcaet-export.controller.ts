import {
  Controller,
  Get,
  Logger,
  Query,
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
import { buildAttachmentContentDisposition } from '@tet/backend/utils/archive/build-content-disposition.utils';
import { createControllerErrorHandler } from '@tet/backend/utils/nest/controller-error-handler';
import { getErrorMessage } from '@tet/domain/utils';
import type { Response } from 'express';
import { createZodDto } from 'nestjs-zod';
import { pipeline } from 'node:stream/promises';
import { demarchePcaetExportsErrorConfig } from './demarche-pcaet-exports.errors';
import {
  downloadDemarchePcaetExportQuerySchema,
  toDemarchePcaetExportRef,
} from './demarche-pcaet-exports.input';
import { DownloadDemarchePcaetExportService } from './download-demarche-pcaet-export.service';

class DownloadDemarchePcaetExportQueryClass extends createZodDto(
  downloadDemarchePcaetExportQuerySchema
) {}

const XLSX_CONTENT_TYPE =
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

/**
 * Le classeur d'un dépôt PCAET, export figé ou export du jour : le serveur
 * choisit la source, le front n'a qu'une route. En REST et non en tRPC : la
 * réponse est un fichier.
 */
@ApiExcludeController()
@Controller('demarches/pcaet/exports')
export class DownloadDemarchePcaetExportController {
  private readonly logger = new Logger(
    DownloadDemarchePcaetExportController.name
  );

  constructor(
    private readonly downloadService: DownloadDemarchePcaetExportService
  ) {}

  private readonly getResultDataOrThrowError = createControllerErrorHandler(
    demarchePcaetExportsErrorConfig
  );

  @Get('download')
  @ApiUsage([ApiUsageEnum.APP])
  async send(
    @Query() query: DownloadDemarchePcaetExportQueryClass,
    @TokenInfo() user: AuthUser,
    @Res() response: Response
  ): Promise<void> {
    // Le guard laisse passer un jeton service_role, qui contournerait les
    // contrôles de permission : un utilisateur identifié est requis, comme
    // pour `authedProcedure`.
    if (!isAuthenticatedUser(user)) {
      throw new UnauthorizedException();
    }
    const result = await this.downloadService.download(
      { ref: toDemarchePcaetExportRef(query), type: query.type },
      { user }
    );
    const { filename, content } = this.getResultDataOrThrowError(result);

    response.set('Content-Type', XLSX_CONTENT_TYPE);
    response.set(
      'Content-Disposition',
      buildAttachmentContentDisposition(filename)
    );
    response.set('Access-Control-Expose-Headers', 'Content-Disposition');

    if (Buffer.isBuffer(content)) {
      response.send(content);
      return;
    }
    // Un classeur stocké part en flux. Une coupure après l'envoi des en-têtes
    // ne peut plus devenir une erreur HTTP : elle interrompt la réponse.
    try {
      await pipeline(content, response);
    } catch (error) {
      const message = `Envoi du classeur ${filename} interrompu : ${getErrorMessage(
        error
      )}`;
      // Le client parti (onglet fermé, téléchargement annulé) n'est pas une
      // panne : seule une coupure côté stockage en est une.
      if (
        error instanceof Error &&
        'code' in error &&
        error.code === 'ERR_STREAM_PREMATURE_CLOSE'
      ) {
        this.logger.warn(message);
      } else {
        this.logger.error(message);
      }
    }
  }
}
