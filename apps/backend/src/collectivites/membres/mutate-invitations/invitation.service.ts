import {
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { ListMembresService } from '@tet/backend/collectivites/membres/list-membres/list-membres.service';
import { PersonneTagService } from '@tet/backend/collectivites/tags/personnes/personne-tag.service';
import { lockPersonneTags } from '@tet/backend/collectivites/tags/personnes/rattachements.repository';
import { personneTagTable } from '@tet/backend/collectivites/tags/personnes/personne-tag.table';
import { AuthenticatedUser } from '@tet/backend/users/models/auth.models';
import { dcpTable } from '@tet/backend/users/models/dcp.table';
import { DatabaseService } from '@tet/backend/utils/database/database.service';
import { Transaction } from '@tet/backend/utils/database/transaction.utils';
import {
  failure,
  getDataOrThrow,
  Result,
  success,
} from '@tet/backend/utils/result.type';
import { collectiviteRoleEnumValues } from '@tet/domain/users';
import { getErrorMessage } from '@tet/domain/utils';
import { and, eq, inArray, sql } from 'drizzle-orm';
import { UpdateUserRoleService } from '../../../users/authorizations/update-user-role/update-user-role.service';
import { utilisateurCollectiviteAccessTable } from '../../../users/authorizations/utilisateur-collectivite-access.table';
import { invitationTable } from '../invitation.table';
import { CreateInvitationInput } from './create-invitation.input';
import {
  CreateInvitationError,
  CreateInvitationErrorEnum,
} from './create-invitation.errors';
import { invitationPersonneTagTable } from './invitation-personne-tag.table';

const accessTableName = sql.identifier('private_utilisateur_droit');
const roleColumn = sql.identifier(utilisateurCollectiviteAccessTable.role.name);
const isActiveColumn = sql.identifier(
  utilisateurCollectiviteAccessTable.isActive.name
);
// Rangs croissants : `collectiviteRoleEnumValues` va de `lecture` à `admin`.
const roleRanks = sql`array[${sql.join(
  collectiviteRoleEnumValues.map((role) => sql`${role}`),
  sql`, `
)}]::text[]`;
const keepHighestActiveRole = sql`case
  when ${accessTableName}.${isActiveColumn}
    and array_position(${roleRanks}, ${accessTableName}.${roleColumn}::text)
      > array_position(${roleRanks}, excluded.${roleColumn}::text)
  then ${accessTableName}.${roleColumn}
  else excluded.${roleColumn}
end`;

@Injectable()
export class InvitationService {
  private readonly logger = new Logger(InvitationService.name);

  constructor(
    private readonly databaseService: DatabaseService,
    private readonly personneTagService: PersonneTagService,
    private readonly listMembresService: ListMembresService,
    private readonly roleUpdateService: UpdateUserRoleService
  ) {}

  async createInvitation(
    invitation: CreateInvitationInput,
    user: AuthenticatedUser
  ): Promise<
    Result<
      {
        id: string;
        acceptanceToken: string;
      } | null,
      CreateInvitationError
    >
  > {
    try {
      // Vérifie si l'utilisateur invité existe déjà à partir de son adresse mail
      const [invitedUser] = await this.databaseService.db
        .select()
        .from(dcpTable)
        // Comparaison insensible à la casse : l'email d'entrée est normalisé,
        // pas forcément celui que `dcp` a hérité de `auth.users`.
        .where(eq(sql`lower(${dcpTable.email})`, invitation.email))
        .limit(1);

      if (invitedUser) {
        // Si l'utilisateur existe déjà, vérifie s'il est déjà attaché à la collectivité
        const isMember = await this.listMembresService.isActiveMember({
          userId: invitedUser.id,
          collectiviteId: invitation.collectiviteId,
        });
        // S'il est déjà attaché, erreur, sinon, on le rattache ou le réactive
        if (isMember) {
          return failure(
            CreateInvitationErrorEnum.USER_ALREADY_MEMBER,
            new Error(
              `L'utilisateur ${invitation.email} est déjà associé à la collectivité ${invitation.collectiviteId}`
            )
          );
        }
      }

      if (
        invitation.tagIds?.length &&
        !this.personneTagService.canInviteWithTags(user)
      ) {
        return failure(CreateInvitationErrorEnum.UNAUTHORIZED);
      }

      const invitationAdded = await this.databaseService.db.transaction(
        async (trx) => {
          const tagIds = invitation.tagIds ?? [];
          const tagsToAdd = tagIds.length
            ? await lockPersonneTags(trx, invitation.collectiviteId, tagIds)
            : [];
          if (tagsToAdd.length !== new Set(tagIds).size) {
            return failure(CreateInvitationErrorEnum.TAG_NOT_FOUND);
          }

          if (tagsToAdd.length) {
            const existingInvitationTags = await trx
              .select({
                tagId: invitationPersonneTagTable.tagId,
                tagNom: invitationPersonneTagTable.tagNom,
              })
              .from(invitationPersonneTagTable)
              .innerJoin(
                invitationTable,
                eq(invitationTable.id, invitationPersonneTagTable.invitationId)
              )
              .where(
                and(
                  inArray(invitationPersonneTagTable.tagId, tagIds),
                  eq(invitationTable.collectiviteId, invitation.collectiviteId),
                  eq(invitationTable.pending, true),
                  eq(invitationTable.active, true)
                )
              );

            if (existingInvitationTags.length > 0) {
              const conflictingTags = existingInvitationTags
                .map((tag) => tag.tagNom)
                .join(', ');
              return failure(
                CreateInvitationErrorEnum.PENDING_TAG_CONFLICT,
                new Error(
                  `Les tags suivants sont déjà utilisés par d'autres invitations en attente : ${conflictingTags}`
                )
              );
            }
          }

          if (invitedUser) {
            if (tagsToAdd.length) {
              const converted =
                await this.personneTagService.convertInvitedTags(
                  {
                    userId: invitedUser.id,
                    tagIds,
                    collectiviteId: invitation.collectiviteId,
                    rattachementKeys: invitation.rattachementKeys ?? [],
                  },
                  { user, tx: trx }
                );
              if (!converted.success) return converted;
            }

            // Ajoute ou met à jour l'utilisateur dans la collectivité
            await trx
              .insert(utilisateurCollectiviteAccessTable)
              .values({
                userId: invitedUser.id,
                collectiviteId: invitation.collectiviteId,
                isActive: true,
                role: invitation.role,
                invitationId: null,
              })
              .onConflictDoUpdate({
                target: [
                  utilisateurCollectiviteAccessTable.userId,
                  utilisateurCollectiviteAccessTable.collectiviteId,
                ],
                set: {
                  isActive: true,
                  role: invitation.role,
                  modifiedAt: new Date().toISOString(),
                },
              });

            await this.roleUpdateService.setIsVerified(
              invitedUser.id,
              true,
              trx
            );

            return success(null);
          }

          // Si l'utilisateur n'existe pas, on crée l'invitation
          const [createdInvitation] = await trx
            .insert(invitationTable)
            .values({
              role: invitation.role,
              email: invitation.email,
              collectiviteId: invitation.collectiviteId,
              createdBy: user.id,
            })
            .returning({
              id: invitationTable.id,
              acceptanceToken: invitationTable.acceptanceToken,
            });

          this.logger.log(
            `Crée l'invitation ${createdInvitation.id} pour l'email ${invitation.email}`
          );

          // On associe les tags à l'invitation s'ils existent
          if (tagsToAdd.length) {
            await trx.insert(invitationPersonneTagTable).values(
              tagsToAdd.map((tag) => ({
                tagId: tag.id,
                invitationId: createdInvitation.id,
                tagNom: tag.nom,
              }))
            );
          }

          return success(createdInvitation);
        }
      );
      if (!invitationAdded.success) {
        return invitationAdded;
      }
      return success(invitationAdded.data);
    } catch (error) {
      this.logger.error(
        `Erreur lors de la création de l'invitation: ${getErrorMessage(error)}`
      );
      return failure(
        CreateInvitationErrorEnum.DATABASE_ERROR,
        error instanceof Error ? error : new Error(String(error))
      );
    }
  }

  /**
   * Retourne l'email du destinataire d'une invitation à partir du jeton secret du lien.
   * Utilisé par la page d'atterrissage pour préremplir signup/login sans
   * exposer l'adresse dans l'URL du lien d'invitation.
   */
  async getInvitationEmail(
    acceptanceToken: string
  ): Promise<{ email: string } | null> {
    const [invitation] = await this.databaseService.db
      .select({ email: invitationTable.email })
      .from(invitationTable)
      .where(eq(invitationTable.acceptanceToken, acceptanceToken))
      .limit(1);

    return invitation ?? null;
  }

  async consumeInvitation(acceptanceToken: string, user: AuthenticatedUser) {
    const [invitation] = await this.databaseService.db
      .select({
        id: invitationTable.id,
        collectiviteId: invitationTable.collectiviteId,
        role: invitationTable.role,
        active: invitationTable.active,
        consumed: invitationTable.consumed,
      })
      .from(invitationTable)
      .where(eq(invitationTable.acceptanceToken, acceptanceToken))
      .limit(1);

    if (!invitation) {
      throw new NotFoundException("L'invitation n'existe pas");
    }

    // L'email de l'invitation ne conditionne PAS la consommation : depuis la
    // connexion par fournisseur d'identité, l'email de la session est asserté
    // par le fournisseur et n'a aucune raison d'égaler celui saisi par l'admin
    // (alias, domaine différent, coquille). Le lien opaque à usage unique fait
    // seul preuve — la révocation reste donc le seul garde-fou opposable.
    if (invitation.active === false) {
      this.logger.warn(
        `L'invitation ${invitation.id} est révoquée, consommation refusée pour l'utilisateur ${user.id}`
      );
      throw new ForbiddenException(
        `L'invitation ${invitation.id} a été révoquée`
      );
    }

    // Vérifie que l'invitation n'est pas déjà consommée
    if (invitation.consumed) {
      // Permet d'être robuste à un droit qui aurait été mal crééé
      this.logger.warn(
        `L'invitation ${invitation.id} a déjà été consommée, vérification que le droit n'existe pas déjà associé`
      );

      const permissions = await this.databaseService.db
        .select()
        .from(utilisateurCollectiviteAccessTable)
        .where(
          and(
            eq(
              utilisateurCollectiviteAccessTable.collectiviteId,
              invitation.collectiviteId
            ),
            eq(utilisateurCollectiviteAccessTable.invitationId, invitation.id)
          )
        )
        .limit(1);
      if (permissions.length) {
        this.logger.log(
          `Invitation ${invitation.id} déjà utilisée pour la collectivité ${invitation.collectiviteId} par l'utilisateur ${permissions[0].userId} (id de permission ${permissions[0].id})`
        );
        return;
      } else {
        this.logger.warn(
          `Invitation ${invitation.id} consommée mais permission non trouvée pour la collectivité ${invitation.collectiviteId}`
        );
      }
    }

    try {
      await this.databaseService.db.transaction((trx) =>
        this.applyInvitation(invitation, { user, tx: trx })
      );
    } catch (error) {
      this.logger.error(error);
      this.logger.error(
        `Erreur lors de la gestion de l'invitation: ${getErrorMessage(error)}`
      );
      throw error;
    }
  }

  /**
   * Seul chemin qui écrit le droit d'une invitation, qu'elle soit consommée
   * par son lien ou reprise par l'email du compte : les contrôles (révocation,
   * consommation antérieure) restent à l'appelant.
   */
  async applyInvitation(
    invitation: Pick<
      typeof invitationTable.$inferSelect,
      'id' | 'collectiviteId' | 'role'
    >,
    { user, tx: trx }: { user: AuthenticatedUser; tx: Transaction }
  ): Promise<void> {
    const userId = user.id;
    await trx
      .update(invitationTable)
      .set({ acceptedAt: new Date().toISOString() })
      .where(eq(invitationTable.id, invitation.id));

    // Comme pour un transfert direct, on verrouille les tags par id avant le compte.
    // Le nom et la collectivité protègent aussi contre la réutilisation d'un id.
    const tags = await trx
      .select({ id: personneTagTable.id })
      .from(invitationPersonneTagTable)
      .innerJoin(
        personneTagTable,
        and(
          eq(personneTagTable.id, invitationPersonneTagTable.tagId),
          eq(personneTagTable.nom, invitationPersonneTagTable.tagNom),
          eq(personneTagTable.collectiviteId, invitation.collectiviteId)
        )
      )
      .where(eq(invitationPersonneTagTable.invitationId, invitation.id))
      .orderBy(personneTagTable.id)
      .for('update', { of: personneTagTable });
    if (tags.length) {
      getDataOrThrow(
        await this.personneTagService.convertInvitedTags(
          {
            collectiviteId: invitation.collectiviteId,
            tagIds: tags.map((tag) => tag.id),
            userId,
            // Une invitation différée réserve les tags jusqu'à l'acceptation.
            rattachementKeys: null,
          },
          { user, tx: trx }
        )
      );
    }

    await this.roleUpdateService.setIsVerified(userId, true, trx);

    await trx
      .insert(utilisateurCollectiviteAccessTable)
      .values({
        userId,
        collectiviteId: invitation.collectiviteId,
        isActive: true,
        role: invitation.role,
        invitationId: invitation.id,
      })
      .onConflictDoUpdate({
        target: [
          utilisateurCollectiviteAccessTable.userId,
          utilisateurCollectiviteAccessTable.collectiviteId,
        ],
        set: {
          isActive: sql.raw(
            `excluded.${utilisateurCollectiviteAccessTable.isActive.name}`
          ),
          // Ouvrir le lien d'une invitation de rang inférieur ne doit pas
          // rétrograder un membre actif : on garde le plus haut des deux.
          role: keepHighestActiveRole,
          invitationId: sql.raw(
            `excluded.${utilisateurCollectiviteAccessTable.invitationId.name}`
          ),
        },
      });
  }

  /**
   * Supprime une invitation en cours (pending) pour un email et une collectivité donnés.
   *
   * @param email - L'email de l'invitation à supprimer
   * @param collectiviteId - L'ID de la collectivité
   * @returns true si l'invitation a été supprimée, false si aucune invitation correspondante n'a été trouvée
   */
  async deletePendingInvitation(
    email: string,
    collectiviteId: number
  ): Promise<boolean> {
    // Vérifie si une invitation en cours existe pour cet email et cette collectivité
    const [invitation] = await this.databaseService.db
      .select()
      .from(invitationTable)
      .where(
        and(
          eq(invitationTable.email, email),
          eq(invitationTable.collectiviteId, collectiviteId),
          eq(invitationTable.pending, true)
        )
      )
      .limit(1);

    if (!invitation) {
      this.logger.log(
        `Aucune invitation en cours trouvée pour l'email ${email} et la collectivité ${collectiviteId}`
      );
      return false;
    }

    // Désactive l'invitation (équivalent à active = false dans la fonction PostgreSQL)
    await this.databaseService.db
      .update(invitationTable)
      .set({ active: false })
      .where(
        and(
          eq(invitationTable.email, email),
          eq(invitationTable.collectiviteId, collectiviteId)
        )
      );

    this.logger.log(
      `Invitation supprimée pour l'email ${email} et la collectivité ${collectiviteId}`
    );

    return true;
  }
}
