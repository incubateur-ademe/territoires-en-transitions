import { Injectable, Logger } from '@nestjs/common';
import { ListMembresService } from '@tet/backend/collectivites/membres/list-membres/list-membres.service';
import { ListPersonneTagsOutput } from '@tet/backend/collectivites/tags/personnes/list-personne-tags.output';
import { personneTagTable } from '@tet/backend/collectivites/tags/personnes/personne-tag.table';
import { demarchePiloteTable } from '@tet/backend/demarches/shared/models/demarche-pilote.table';
import { indicateurPiloteTable } from '@tet/backend/indicateurs/shared/models/indicateur-pilote.table';
import { ficheActionPiloteTable } from '@tet/backend/plans/fiches/shared/models/fiche-action-pilote.table';
import { ficheActionReferentTable } from '@tet/backend/plans/fiches/shared/models/fiche-action-referent.table';
import { planPiloteTable } from '@tet/backend/plans/fiches/shared/models/plan-pilote.table';
import { planReferentTable } from '@tet/backend/plans/fiches/shared/models/plan-referent.table';
import { actionPiloteTable } from '@tet/backend/referentiels/models/action-pilote.table';
import { PermissionService } from '@tet/backend/users/authorizations/permission.service';
import { AuthUser } from '@tet/backend/users/models/auth.models';
import { DatabaseService } from '@tet/backend/utils/database/database.service';
import { Transaction } from '@tet/backend/utils/database/transaction.utils';
import { failure, Result, success } from '@tet/backend/utils/result.type';
import { PermissionOperationEnum, ResourceType } from '@tet/domain/users';
import { getErrorMessage } from '@tet/domain/utils';
import { AnyColumn, and, eq, getTableName, inArray, sql } from 'drizzle-orm';
import { PgTable } from 'drizzle-orm/pg-core';
import {
  ConvertToUserError,
  ConvertToUserErrorEnum,
} from './convert-to-user.errors';
import { invitationTable } from '../../membres/invitation.table';
import { invitationPersonneTagTable } from '../../membres/mutate-invitations/invitation-personne-tag.table';

type PersonneTable = PgTable & { tagId: AnyColumn; userId: AnyColumn };

const transferredTable = <T extends PersonneTable>(
  table: T,
  targetColumns: (keyof T['$inferSelect'] & string)[]
) => ({ table, targetColumns });

type TransferredTable = { table: PersonneTable; targetColumns: string[] };

/** Liste des tables ayant une référence vers personne_tag */
export const transferredTables: TransferredTable[] = [
  transferredTable(ficheActionPiloteTable, ['ficheId']),
  transferredTable(ficheActionReferentTable, ['ficheId']),
  transferredTable(indicateurPiloteTable, ['indicateurId', 'collectiviteId']),
  transferredTable(actionPiloteTable, ['collectiviteId', 'actionId']),
  transferredTable(demarchePiloteTable, ['demarcheId']),
  transferredTable(planPiloteTable, ['planId']),
  transferredTable(planReferentTable, ['planId']),
];

@Injectable()
export class PersonneTagService {
  private readonly logger = new Logger(PersonneTagService.name);
  constructor(
    private readonly databaseService: DatabaseService,
    private readonly permissionService: PermissionService,
    private readonly listMembresService: ListMembresService
  ) {}

  /**
   * Récupèrer les personne_tag demandés ainsi que leurs informations concernant les invitations
   * @param collectiviteId
   * @param tagIds
   * @param user
   */
  async listPersonneTags(
    collectiviteId: number,
    tagIds: number[]
  ): Promise<ListPersonneTagsOutput[]> {
    // Crée les conditions
    const conditionCol = eq(personneTagTable.collectiviteId, collectiviteId);
    const conditionId = inArray(personneTagTable.id, tagIds);

    // Crée et retourne la requête
    return this.databaseService.db
      .select({
        tagId: personneTagTable.id,
        tagNom: personneTagTable.nom,
        // Récupère la ligne contenant l'email non vide :
        // 1. supprime les nulls
        // 2. récupère l'élément en position 1 de l'array
        email: sql<
          string | null
        >`(array_remove(array_agg(${invitationTable.email}), null))[1]`,
        invitationId: sql<
          string | null
        >`(array_remove(array_agg(${invitationTable.id}), null))[1]`,
      })
      .from(personneTagTable)
      .leftJoin(
        invitationPersonneTagTable,
        and(
          eq(invitationPersonneTagTable.tagId, personneTagTable.id),
          eq(invitationPersonneTagTable.tagNom, personneTagTable.nom)
        )
      )
      .leftJoin(
        invitationTable,
        and(
          eq(invitationPersonneTagTable.invitationId, invitationTable.id),
          eq(invitationTable.active, true)
        )
      )
      .where(tagIds.length > 0 ? and(conditionCol, conditionId) : conditionCol)
      .groupBy(personneTagTable.id, personneTagTable.nom);
  }

  /**
   * Attribue des tags à un utilisateur
   * @param userId
   * @param tagIds
   * @param collectiviteId
   * @param token
   * @param trx
   */
  async convertTagsToUser(
    userId: string,
    tagIds: number[],
    collectiviteId: number,
    token: AuthUser,
    trx?: Transaction
  ): Promise<Result<void, ConvertToUserError>> {
    const execute = async (
      tx: Transaction
    ): Promise<Result<void, ConvertToUserError>> => {
      const isMember = await this.listMembresService.isActiveMember({
        userId,
        collectiviteId,
        tx,
      });

      if (!isMember) {
        return failure(
          ConvertToUserErrorEnum.USER_NOT_MEMBER,
          new Error(
            `L'utilisateur ${userId} n'est pas rattaché à la collectivité ${collectiviteId}.`
          )
        );
      }

      const tagsToAdd = await tx
        .select()
        .from(personneTagTable)
        .where(inArray(personneTagTable.id, tagIds));

      for (const tag of tagsToAdd) {
        if (tag.collectiviteId !== collectiviteId) {
          return failure(
            ConvertToUserErrorEnum.TAG_COLLECTIVITE_MISMATCH,
            new Error(
              `Le tag "${tag.nom}" (${tag.id}) appartient à la collectivité ${tag.collectiviteId} et non à la collectivité donnée ${collectiviteId}`
            )
          );
        }

        this.logger.log(
          `Remplace le tag ${tag.nom} (${tag.id}) de la collectivité ${tag.collectiviteId} par l'utilisateur ${userId} :`
        );
        await this.changeTagAndDelete(tx, tag.id, userId, token.id ?? userId);
      }

      return success(undefined);
    };

    const isControlledFailure = (
      error: unknown
    ): error is Result<void, ConvertToUserError> => {
      return (
        typeof error === 'object' &&
        error !== null &&
        'success' in error &&
        error.success === false
      );
    };

    try {
      const permissionResult = await this.permissionService.isAllowed(
        token,
        PermissionOperationEnum['COLLECTIVITES.TAGS.MUTATE'],
        ResourceType.COLLECTIVITE,
        { collectiviteId },
        trx
      );
      if (!permissionResult.success) {
        return failure(
          ConvertToUserErrorEnum.UNAUTHORIZED,
          permissionResult.cause ?? new Error(permissionResult.error)
        );
      }

      if (tagIds.length === 0) {
        return success(undefined);
      }

      if (trx) {
        return await execute(trx);
      }

      return await this.databaseService.db.transaction(async (newTrx) => {
        const result = await execute(newTrx);
        if (!result.success) {
          throw result;
        }
        return result;
      });
    } catch (error) {
      if (isControlledFailure(error)) {
        return error;
      }

      this.logger.error(
        `Erreur lors de la conversion de tags en utilisateur: ${getErrorMessage(
          error
        )}`
      );
      return failure(
        ConvertToUserErrorEnum.DATABASE_ERROR,
        error instanceof Error ? error : new Error(String(error))
      );
    }
  }

  /**
   * Change le tagId par userId dans toutes les tables liées puis supprime le tag
   * @trx
   * @tagId
   * @userId
   * @authorId auteur des relations recréées qui n'en avaient pas (antérieures
   * à l'ajout de created_by)
   */
  async changeTagAndDelete(
    trx: Transaction,
    tagId: number,
    userId: string,
    authorId: string
  ) {
    for (const transferred of transferredTables) {
      await this.changeTagToUser(trx, tagId, userId, authorId, transferred);
    }
    // Supprime le tag
    await trx.delete(personneTagTable).where(eq(personneTagTable.id, tagId));
  }

  /**
   * Change tagId par userId dans la table demandée
   * @param trx
   * @param tagId
   * @param userId
   * @param authorId
   * @param transferred
   * @private
   */
  private async changeTagToUser(
    trx: Transaction,
    tagId: number,
    userId: string,
    authorId: string,
    { table, targetColumns }: TransferredTable
  ) {
    // Récupère les enregistrements de la table
    const tags = await trx.select().from(table).where(eq(table.tagId, tagId));

    if (tags.length > 0) {
      const heldByUser = await trx
        .select()
        .from(table)
        .where(eq(table.userId, userId));
      const isHeldByUser = (tag: Record<string, unknown>) =>
        heldByUser.some((held: Record<string, unknown>) =>
          targetColumns.every((key) => held[key] === tag[key])
        );

      const tagsToTransfer = tags.filter((tag) => !isHeldByUser(tag));

      // Transforme les enregistrements pour mettre userId au lieu de tagId
      const pilotesToAdd = tagsToTransfer.map(({ id, ...tag }) => {
        this.logger.log(
          `- Tag ${
            tag.tagId
          } => Utilisateur ${userId} sur la table ${getTableName(
            table
          )} (${tag})`
        );
        return {
          ...tag,
          // Une relation antérieure à l'ajout de created_by n'a pas d'auteur :
          // la recréer sans en poser un violerait la contrainte created_by.
          ...('createdBy' in tag
            ? { createdBy: tag.createdBy ?? authorId }
            : {}),
          tagId: null,
          userId: userId,
        };
      });

      // Ajoute les lignes transformées
      if (pilotesToAdd.length > 0) {
        await trx.insert(table).values(pilotesToAdd).onConflictDoNothing();
      }

      // Supprime les anciens enregistrements ayant les tags
      await trx.delete(table).where(eq(table.tagId, tagId));
    }
  }
}
