import { Injectable, Logger } from '@nestjs/common';
import { personneTagTable } from '@tet/backend/collectivites/tags/personnes/personne-tag.table';
import { PermissionService } from '@tet/backend/users/authorizations/permission.service';
import { ServiceSecondArg } from '@tet/backend/utils/nest/service-second-arg.utils';
import { dcpTable } from '@tet/backend/users/models/dcp.table';
import { Transaction } from '@tet/backend/utils/database/transaction.utils';
import { Result, failure, success } from '@tet/backend/utils/result.type';
import { PersonneTagOrUser } from '@tet/domain/collectivites';
import {
  ActionId,
  getReferentielIdFromActionId,
  ReferentielId,
} from '@tet/domain/referentiels';
import { PermissionOperationEnum, ResourceType } from '@tet/domain/users';
import { getErrorMessage } from '@tet/domain/utils';
import { and, eq, inArray, sql } from 'drizzle-orm';
import { DatabaseService } from '../../utils/database/database.service';
import { actionPiloteTable } from '../models/action-pilote.table';
import {
  HandleMesurePilotesError,
  HandleMesurePilotesErrorEnum,
} from './handle-mesure-pilotes.errors';

@Injectable()
export class HandleMesurePilotesService {
  private readonly logger = new Logger(HandleMesurePilotesService.name);

  constructor(
    private readonly databaseService: DatabaseService,
    private readonly permissionService: PermissionService
  ) {}

  async listPilotes(
    collectiviteId: number,
    mesureIds?: ActionId[],
    tx?: Transaction
  ): Promise<Record<ActionId, PersonneTagOrUser[]>> {
    this.logger.log(this.formatMesuresLog(collectiviteId, mesureIds));

    const db = tx || this.databaseService.db;

    const conditions = [eq(actionPiloteTable.collectiviteId, collectiviteId)];
    if (mesureIds && mesureIds.length > 0) {
      conditions.push(inArray(actionPiloteTable.actionId, mesureIds));
    }

    const pilotes = await db
      .select({
        collectiviteId: actionPiloteTable.collectiviteId,
        actionId: actionPiloteTable.actionId,
        userId: actionPiloteTable.userId,
        tagId: actionPiloteTable.tagId,
        nom: sql<string>`
          CASE
            WHEN ${actionPiloteTable.userId} IS NOT NULL THEN CONCAT(${dcpTable.prenom}, ' ', ${dcpTable.nom})
            ELSE ${personneTagTable.nom}
          END
        `,
      })
      .from(actionPiloteTable)
      .leftJoin(dcpTable, eq(dcpTable.id, actionPiloteTable.userId))
      .leftJoin(
        personneTagTable,
        eq(personneTagTable.id, actionPiloteTable.tagId)
      )
      .where(and(...conditions));

    const pilotesByMesureId: Record<ActionId, PersonneTagOrUser[]> = {};
    for (const pilote of pilotes) {
      if (!pilotesByMesureId[pilote.actionId]) {
        pilotesByMesureId[pilote.actionId] = [];
      }
      pilotesByMesureId[pilote.actionId].push({
        nom: pilote.nom,
        userId: pilote.userId,
        tagId: pilote.tagId,
      });
    }

    return pilotesByMesureId;
  }

  async upsertPilotes(
    collectiviteId: number,
    mesureId: ActionId,
    pilotes: { userId?: string | null; tagId?: number | null }[],
    { user, tx }: ServiceSecondArg
  ): Promise<
    Result<Record<ActionId, PersonneTagOrUser[]>, HandleMesurePilotesError>
  > {
    let referentielId: ReferentielId;
    try {
      referentielId = getReferentielIdFromActionId(mesureId);
    } catch {
      return failure(HandleMesurePilotesErrorEnum.INVALID_ACTION_ID);
    }

    const permissionResult = await this.permissionService.isAllowed(
      user,
      PermissionOperationEnum['REFERENTIELS.MUTATE'],
      ResourceType.REFERENTIEL,
      { collectiviteId, referentielId }
    );
    if (!permissionResult.success) {
      return failure(permissionResult.error);
    }

    if (pilotes.length === 0) {
      return failure(HandleMesurePilotesErrorEnum.EMPTY_PILOTES_LIST);
    }

    this.logger.log(
      `Mise à jour des pilotes pour la collectivité ${collectiviteId} et la mesure ${mesureId}`
    );

    try {
      const writePilotes = async (tx: Transaction) => {
        await tx
          .delete(actionPiloteTable)
          .where(
            and(
              eq(actionPiloteTable.collectiviteId, collectiviteId),
              eq(actionPiloteTable.actionId, mesureId)
            )
          );

        await tx.insert(actionPiloteTable).values(
          pilotes.map((pilote) => ({
            collectiviteId,
            actionId: mesureId,
            userId: pilote.userId,
            tagId: pilote.tagId,
          }))
        );

        return await this.listPilotes(collectiviteId, undefined, tx);
      };
      const result = tx
        ? await writePilotes(tx)
        : await this.databaseService.db.transaction(writePilotes);

      return success(result);
    } catch (error) {
      this.logger.error(error);
      return failure(
        'DATABASE_ERROR',
        error instanceof Error ? error : new Error(getErrorMessage(error))
      );
    }
  }

  async deletePilotes(
    collectiviteId: number,
    mesureId: ActionId,
    { user, tx }: ServiceSecondArg
  ): Promise<Result<void, HandleMesurePilotesError>> {
    let referentielId: ReferentielId;
    try {
      referentielId = getReferentielIdFromActionId(mesureId);
    } catch {
      return failure(HandleMesurePilotesErrorEnum.INVALID_ACTION_ID);
    }

    const permissionResult = await this.permissionService.isAllowed(
      user,
      PermissionOperationEnum['REFERENTIELS.MUTATE'],
      ResourceType.REFERENTIEL,
      { collectiviteId, referentielId }
    );
    if (!permissionResult.success) {
      return failure(permissionResult.error);
    }

    this.logger.log(
      `Suppression des pilotes pour la collectivité ${collectiviteId} et la mesure ${mesureId}`
    );

    try {
      await (tx ?? this.databaseService.db)
        .delete(actionPiloteTable)
        .where(
          and(
            eq(actionPiloteTable.collectiviteId, collectiviteId),
            eq(actionPiloteTable.actionId, mesureId)
          )
        );

      return success(undefined);
    } catch (error) {
      this.logger.error(error);
      return failure(
        'DATABASE_ERROR',
        error instanceof Error ? error : new Error(getErrorMessage(error))
      );
    }
  }

  private formatMesuresLog(
    collectiviteId: number,
    mesureIds?: ActionId[]
  ): string {
    if (!mesureIds || mesureIds.length === 0) {
      return `Récupération de tous les pilotes pour la collectivité ${collectiviteId}`;
    }
    const nbMesures = mesureIds.length;
    if (nbMesures > 10) {
      return `Récupération des pilotes pour la collectivité ${collectiviteId} (${nbMesures} mesures)`;
    }
    return `Récupération des pilotes pour la collectivité ${collectiviteId} (${nbMesures} mesure(s): ${mesureIds.join(
      ', '
    )})`;
  }
}
