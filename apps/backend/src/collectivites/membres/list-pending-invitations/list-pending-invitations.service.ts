import { Injectable, Logger } from '@nestjs/common';
import CollectivitesService from '@tet/backend/collectivites/services/collectivites.service';
import { PermissionService } from '@tet/backend/users/authorizations/permission.service';
import { AuthenticatedUser } from '@tet/backend/users/models/auth.models';
import { DatabaseService } from '@tet/backend/utils/database/database.service';
import { Transaction } from '@tet/backend/utils/database/transaction.utils';
import { failure, Result, success } from '@tet/backend/utils/result.type';
import { CommonErrorEnum } from '@tet/backend/utils/trpc/common-errors';
import { Invitation } from '@tet/domain/collectivites';
import { ResourceType } from '@tet/domain/users';
import { getErrorMessage } from '@tet/domain/utils';
import { and, eq, sql } from 'drizzle-orm';
import { invitationTable } from '../invitation.table';
import { ListPendingInvitationsError } from './list-pending-invitations.errors';
import { ListPendingInvitationsInput } from './list-pending-invitations.input';

@Injectable()
export class ListPendingInvitationsService {
  private readonly logger = new Logger(ListPendingInvitationsService.name);

  constructor(
    private readonly databaseService: DatabaseService,
    private readonly permissionService: PermissionService,
    private readonly collectivitesService: CollectivitesService
  ) {}

  /** Liste les invitations en attente pour la collectivité */
  async list(
    { collectiviteId }: ListPendingInvitationsInput,
    { user, tx }: { user?: AuthenticatedUser; tx?: Transaction }
  ): Promise<Result<Invitation[], ListPendingInvitationsError>> {
    this.logger.log(
      `Récupération des invitations en attente pour la collectivité ${collectiviteId}`
    );

    try {
      if (user) {
        // Une invitation en attente, c'est une adresse en clair : même arbitrage
        // que la liste des membres, dont elle partage l'écran.
        const accesRestreintResult =
          await this.collectivitesService.isPrivate(collectiviteId, tx);
        if (!accesRestreintResult.success) {
          return accesRestreintResult;
        }

        const permissionOperation = accesRestreintResult.data
          ? 'collectivites.read_confidentiel'
          : 'collectivites.membres.read';
        const permissionResult = await this.permissionService.isAllowed(
          user,
          permissionOperation,
          ResourceType.COLLECTIVITE,
          { collectiviteId },
          tx
        );
        if (!permissionResult.success) {
          return failure(
            CommonErrorEnum.UNAUTHORIZED,
            permissionResult.cause ??
              new Error(`Droits insuffisants (${permissionOperation}).`)
          );
        }
      }

      const invitations = await (tx ?? this.databaseService.db)
        .select({
          // Identifiant de gestion pour le renvoi, distinct du secret du lien.
          id: invitationTable.id,
          email: invitationTable.email,
          role: invitationTable.role,
        })
        .from(invitationTable)
        .where(
          and(
            eq(invitationTable.collectiviteId, collectiviteId),
            eq(invitationTable.pending, true)
          )
        ).orderBy(sql`
        ${invitationTable.email} collate numeric_with_case_and_accent_insensitive`);

      return success(invitations);
    } catch (error) {
      this.logger.error(
        `Erreur lors de la lecture des invitations en attente de la collectivité ${collectiviteId}: ${getErrorMessage(
          error
        )}`
      );
      return failure(
        CommonErrorEnum.DATABASE_ERROR,
        error instanceof Error ? error : new Error(String(error))
      );
    }
  }
}
