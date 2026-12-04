import { InjectQueue } from '@nestjs/bullmq';
import { Injectable, Logger } from '@nestjs/common';
import { GetLabellisationService } from '@tet/backend/referentiels/labellisations/get-labellisation.service';
import { PermissionService } from '@tet/backend/users/authorizations/permission.service';
import { AuthenticatedUser } from '@tet/backend/users/models/auth.models';
import { failure, success, type Result } from '@tet/backend/utils/result.type';
import { ReferentielId } from '@tet/domain/referentiels';
import { ResourceType } from '@tet/domain/users';
import { getErrorMessage } from '@tet/domain/utils';
import { Queue } from 'bullmq';
import {
  auditPreuvesArchiveInFlightStatuses,
  type AuditPreuvesArchiveStatus,
} from '../models/audit-preuves-archive.table';
import {
  PreuvesArchiveErrorEnum,
  type PreuvesArchiveError,
} from '../preuves-archive.errors';
import {
  PREUVES_ARCHIVE_QUEUE_NAME,
  type PreuvesArchiveJobData,
} from '../preuves-archive.queue';
import { PreuvesArchiveRepository } from '../preuves-archive.repository';
import { DeletePreuvesArchiveService } from '../delete-preuves-archive/delete-preuves-archive.service';

const ARCHIVE_TTL_MS = 7 * 24 * 60 * 60 * 1000;

const GENERATE_ARCHIVE_JOB_NAME = 'generate-archive';

export interface RequestPreuvesArchiveInput {
  collectiviteId: number;
  referentielId: ReferentielId;
  user: AuthenticatedUser;
}

export interface RequestPreuvesArchiveResult {
  archiveId: string;
  status: AuditPreuvesArchiveStatus;
}

@Injectable()
export class RequestPreuvesArchiveService {
  private readonly logger = new Logger(RequestPreuvesArchiveService.name);

  constructor(
    private readonly permissions: PermissionService,
    private readonly getLabellisationService: GetLabellisationService,
    private readonly repository: PreuvesArchiveRepository,
    private readonly deleteService: DeletePreuvesArchiveService,
    @InjectQueue(PREUVES_ARCHIVE_QUEUE_NAME)
    private readonly queue: Queue<PreuvesArchiveJobData>
  ) {}

  async request(
    input: RequestPreuvesArchiveInput
  ): Promise<Result<RequestPreuvesArchiveResult, PreuvesArchiveError>> {
    const { collectiviteId, referentielId, user } = input;

    // Membres de la collectivité et auditeurs ; exclut visiteurs et ADEME.
    const permissionResult = await this.permissions.isAllowed(
      user,
      'referentiels.read_confidentiel',
      ResourceType.REFERENTIEL,
      { collectiviteId, referentielId }
    );
    if (!permissionResult.success) {
      return failure(
        PreuvesArchiveErrorEnum.UNAUTHORIZED,
        new Error(
          `L'utilisateur ${user.id} n'a pas le droit referentiels.read_confidentiel sur la collectivité ${collectiviteId}`
        )
      );
    }

    // Le worker rassemble les preuves avec les droits du propriétaire,
    // documents confidentiels compris : une clé d'API doit porter cette
    // lecture dès la demande.
    if (
      !this.permissions.isApiKeyAllowed(
        user,
        'collectivites.documents.read_confidentiel'
      ).success
    ) {
      return failure(
        PreuvesArchiveErrorEnum.UNAUTHORIZED,
        new Error(
          "La clé d'api n'a pas le droit collectivites.documents.read_confidentiel"
        )
      );
    }

    const auditIdResult = await this.resolveAuditId(
      collectiviteId,
      referentielId
    );
    if (!auditIdResult.success) {
      return auditIdResult;
    }
    const auditId = auditIdResult.data;

    const expiresAt = new Date(Date.now() + ARCHIVE_TTL_MS).toISOString();
    const createResult = await this.repository.createOrGetInFlight({
      collectiviteId,
      referentielId,
      auditId,
      requestedBy: user.id,
      expiresAt,
    });
    if (!createResult.success) {
      return createResult;
    }

    const archive = createResult.data;

    const deleted = await this.deleteService.delete({
      collectiviteId,
      referentielId,
      requestedBy: user.id,
    });
    if (!deleted.success) {
      this.logger.error(
        `Suppression des archives obsolètes (collectivité ${collectiviteId}, référentiel ${referentielId}, user ${user.id}) échouée: ${deleted.error}`
      );
    }

    if (auditPreuvesArchiveInFlightStatuses.includes(archive.status)) {
      try {
        // attempts/backoff/removeOn* viennent de defaultJobOptions sur la queue.
        await this.queue.add(
          GENERATE_ARCHIVE_JOB_NAME,
          { archiveId: archive.id },
          { jobId: archive.id }
        );
      } catch (error) {
        this.logger.error(
          `Enfilement du job d'archive ${archive.id}: ${getErrorMessage(error)}`
        );
        // La ligne pending occuperait l'index unique partiel jusqu'à TTL — on la retire pour permettre un retry immédiat.
        const cleanup = await this.repository.deleteIfPending(archive.id);
        if (!cleanup.success) {
          this.logger.error(
            `Nettoyage de la ligne pending ${archive.id} après échec d'enfilement: ${cleanup.error}`
          );
        }
        return failure(
          PreuvesArchiveErrorEnum.CREATE_ARCHIVE_ERROR,
          error instanceof Error ? error : new Error(getErrorMessage(error))
        );
      }
    }

    return success({ archiveId: archive.id, status: archive.status });
  }

  /** `null` sans dossier de labellisation : l'archive n'aura que les preuves des mesures. */
  private async resolveAuditId(
    collectiviteId: number,
    referentielId: ReferentielId
  ): Promise<Result<number | null, PreuvesArchiveError>> {
    const audit = await this.getLabellisationService.getLatestDossierAudit(
      collectiviteId,
      referentielId
    );
    if (audit.success) {
      return success(audit.data.id);
    }
    if (audit.error === 'NOT_FOUND') {
      return success(null);
    }
    return failure(
      PreuvesArchiveErrorEnum.CREATE_ARCHIVE_ERROR,
      new Error(
        `Résolution de l'audit échouée (collectivité ${collectiviteId}, référentiel ${referentielId})`
      )
    );
  }
}
