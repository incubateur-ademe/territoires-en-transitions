import { Injectable, Logger } from '@nestjs/common';
import { DatabaseService } from '@tet/backend/utils/database/database.service';
import { buildConflictUpdateColumns } from '@tet/backend/utils/database/conflict.utils';
import { ServiceSecondArg } from '@tet/backend/utils/nest/service-second-arg.utils';
import { failure, Result, success } from '@tet/backend/utils/result.type';
import { and, eq, inArray } from 'drizzle-orm';
import { sortBy, uniq } from 'es-toolkit';
import FicheActionPermissionsService from '../fiche-action-permissions.service';
import { ficheActionTable } from '../shared/models/fiche-action.table';
import { sousActionOrdreTable } from '../shared/models/sous-action-ordre.table';
import {
  UpdateSousActionsOrdreError,
  UpdateSousActionsOrdreErrorEnum,
} from './update-sous-actions-ordre.errors';
import { UpdateSousActionsOrdreInput } from './update-sous-actions-ordre.input';

@Injectable()
export class UpdateSousActionsOrdreService {
  private readonly logger = new Logger(UpdateSousActionsOrdreService.name);

  constructor(
    private readonly databaseService: DatabaseService,
    private readonly fichePermissionsService: FicheActionPermissionsService
  ) {}

  async updateSousActionsOrdre(
    { ficheId, sousActionIds }: UpdateSousActionsOrdreInput,
    { user, tx }: ServiceSecondArg
  ): Promise<Result<void, UpdateSousActionsOrdreError>> {
    const db = tx ?? this.databaseService.db;

    try {
      const accessMode = await this.fichePermissionsService.canWriteFiche(
        ficheId,
        user,
        tx,
        true
      );
      if (accessMode === null) {
        return failure(UpdateSousActionsOrdreErrorEnum.UNAUTHORIZED);
      }

      const orderedIds = uniq(sousActionIds);
      const sousActions = await db
        .select({ id: ficheActionTable.id })
        .from(ficheActionTable)
        .where(
          and(
            eq(ficheActionTable.parentId, ficheId),
            inArray(ficheActionTable.id, orderedIds)
          )
        );
      if (sousActions.length !== orderedIds.length) {
        return failure(UpdateSousActionsOrdreErrorEnum.SOUS_ACTION_NOT_FOUND);
      }

      const rows = orderedIds.map((sousActionId, ordre) => ({
        parentId: ficheId,
        sousActionId,
        ordre,
      }));
      await db
        .insert(sousActionOrdreTable)
        // Toujours verrouillées dans le même ordre, pour que deux déplacements
        // simultanés ne s'interbloquent pas.
        .values(sortBy(rows, ['sousActionId']))
        .onConflictDoUpdate({
          target: [
            sousActionOrdreTable.parentId,
            sousActionOrdreTable.sousActionId,
          ],
          set: buildConflictUpdateColumns(sousActionOrdreTable, ['ordre']),
        });

      return success(undefined);
    } catch (error) {
      this.logger.error(
        `Échec du changement d'ordre des sous-actions de la fiche ${ficheId}`,
        error
      );
      return failure(
        UpdateSousActionsOrdreErrorEnum.DATABASE_ERROR,
        error instanceof Error ? error : new Error(String(error))
      );
    }
  }
}
