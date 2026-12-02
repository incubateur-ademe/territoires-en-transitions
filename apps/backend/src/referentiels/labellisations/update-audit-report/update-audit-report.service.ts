import { and, eq } from 'drizzle-orm';
import { BibliothequeFichierRepository } from '@tet/backend/collectivites/documents/bibliotheque-fichier.repository';
import { LabellisationDocumentsPermissionService } from '@tet/backend/collectivites/documents/labellisation-documents-permission.service';
import { Injectable, Logger } from '@nestjs/common';
import { preuveAuditTable } from '@tet/backend/collectivites/documents/models/preuve-audit.table';
import { auditeurTable } from '@tet/backend/referentiels/labellisations/auditeur.table';
import { AuthenticatedUser } from '@tet/backend/users/models/auth.models';
import { DatabaseService } from '@tet/backend/utils/database/database.service';
import { Result } from '@tet/backend/utils/result.type';
import { canUpdateAuditReport } from '@tet/domain/referentiels';
import { getErrorMessage } from '@tet/domain/utils';
import { auditTable } from '../audit.table';
import {
  UpdateAuditReportError,
  UpdateAuditReportErrorEnum,
} from './update-audit-report.errors';
import { UpdateAuditReportInput } from './update-audit-report.input';

@Injectable()
export class UpdateAuditReportService {
  private readonly logger = new Logger(UpdateAuditReportService.name);

  constructor(
    private readonly databaseService: DatabaseService,
    private readonly bibliothequeFichierRepository: BibliothequeFichierRepository,
    private readonly labellisationDocumentsPermissionService: LabellisationDocumentsPermissionService
  ) {}

  async updateAuditReport(
    { preuveId, fichierId }: UpdateAuditReportInput,
    user: AuthenticatedUser
  ): Promise<Result<{ preuveId: number }, UpdateAuditReportError>> {
    // Le repli « auditeur de cet audit » ne doit pas contourner la liste
    // d'opérations d'une clé d'API.
    if (
      !this.labellisationDocumentsPermissionService.isApiKeyAllowedToMutate(
        user
      )
    ) {
      return {
        success: false,
        error: UpdateAuditReportErrorEnum.UPDATE_NOT_ALLOWED,
      };
    }

    try {
      const [context] = await this.databaseService.db
        .select({
          collectiviteId: preuveAuditTable.collectiviteId,
          clos: auditTable.clos,
          valide: auditTable.valide,
          dateFin: auditTable.dateFin,
          auditeur: auditeurTable.auditeur,
        })
        .from(preuveAuditTable)
        .innerJoin(auditTable, eq(auditTable.id, preuveAuditTable.auditId))
        .leftJoin(
          auditeurTable,
          and(
            eq(auditeurTable.auditId, preuveAuditTable.auditId),
            eq(auditeurTable.auditeur, user.id)
          )
        )
        .where(eq(preuveAuditTable.id, preuveId));

      if (!context) {
        return {
          success: false,
          error: UpdateAuditReportErrorEnum.PREUVE_NOT_FOUND,
        };
      }

      const canMutateLabellisationDocuments =
        await this.labellisationDocumentsPermissionService.canMutate(
          { collectiviteId: context.collectiviteId },
          { user }
        );
      const allowed = canUpdateAuditReport({
        isAuditeur: context.auditeur !== null,
        canMutateLabellisationDocuments,
        audit: {
          clos: context.clos,
          valide: context.valide,
          dateFin: context.dateFin,
        },
        now: new Date(),
      });

      if (!allowed) {
        return {
          success: false,
          error: UpdateAuditReportErrorEnum.UPDATE_NOT_ALLOWED,
        };
      }

      const fichierOwnershipResult =
        await this.bibliothequeFichierRepository.isFichierOwnedByCollectivite({
          fichierId,
          collectiviteId: context.collectiviteId,
        });

      if (!fichierOwnershipResult.success) {
        return {
          success: false,
          error: fichierOwnershipResult.error,
          cause: fichierOwnershipResult.cause,
        };
      }

      if (!fichierOwnershipResult.data) {
        return {
          success: false,
          error: UpdateAuditReportErrorEnum.FICHIER_NOT_FOUND,
        };
      }

      await this.databaseService.db
        .update(preuveAuditTable)
        .set({
          fichierId,
          modifiedBy: user.id,
          modifiedAt: new Date().toISOString(),
        })
        .where(eq(preuveAuditTable.id, preuveId));

      return { success: true, data: { preuveId } };
    } catch (error) {
      this.logger.error(
        `Erreur lors du remplacement du rapport d'audit (preuve ${preuveId}): ${getErrorMessage(
          error
        )}`
      );
      return {
        success: false,
        error: UpdateAuditReportErrorEnum.DATABASE_ERROR,
      };
    }
  }
}
