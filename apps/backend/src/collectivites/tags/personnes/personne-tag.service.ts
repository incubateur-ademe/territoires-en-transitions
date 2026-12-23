import { Injectable } from '@nestjs/common';
import { CollectivitePreferencesRepository } from '@tet/backend/collectivites/collectivite-preferences/collectivite-preferences.repository';
import { PermissionService } from '@tet/backend/users/authorizations/permission.service';
import { DatabaseService } from '@tet/backend/utils/database/database.service';
import { Transaction } from '@tet/backend/utils/database/transaction.utils';
import { ServiceSecondArg } from '@tet/backend/utils/nest/service-second-arg.utils';
import { failure, Result, success } from '@tet/backend/utils/result.type';
import { TransactionManager } from '@tet/backend/utils/transaction/transaction-manager.service';
import { defaultCollectivitePreferences } from '@tet/domain/collectivites';
import { isDemarchePcaetAmontModifiable } from '@tet/domain/demarches';
import {
  isReferentielOperationAllowed,
  PermissionOperation,
  PermissionOperationEnum,
  ResourceType,
} from '@tet/domain/users';
import { and, eq, inArray, sql } from 'drizzle-orm';
import { invitationTable } from '../../membres/invitation.table';
import { invitationPersonneTagTable } from '../../membres/mutate-invitations/invitation-personne-tag.table';
import { ConvertToUserError } from './convert-to-user.errors';
import { ListPersonneTagsOutput } from './list-personne-tags.output';
import { personneTagTable } from './personne-tag.table';
import {
  ListRattachementsInput,
  MutateRattachementsInput,
  Target,
} from './rattachements.input';
import {
  Rattachement,
  RattachementsRepository,
} from './rattachements.repository';

type Conversion = Omit<
  Extract<MutateRattachementsInput, { operation: 'merge' }>,
  'keys'
>;

const writePermissions = {
  fichePilote: 'plans.fiches.update',
  ficheReferent: 'plans.fiches.update',
  planPilote: 'plans.mutate',
  planReferent: 'plans.mutate',
  indicateur: 'indicateurs.indicateurs.update',
  demarche: 'demarches.pcaet.mutate',
  mesure: 'referentiels.mutate',
} as const satisfies Record<Rattachement['type'], PermissionOperation>;

@Injectable()
export class PersonneTagService {
  constructor(
    private readonly databaseService: DatabaseService,
    private readonly permissionService: PermissionService,
    private readonly transactionManager: TransactionManager,
    private readonly preferences: CollectivitePreferencesRepository,
    private readonly repository: RattachementsRepository
  ) {}

  async listPersonneTags(
    collectiviteId: number,
    tagIds: number[]
  ): Promise<ListPersonneTagsOutput[]> {
    const conditionCol = eq(personneTagTable.collectiviteId, collectiviteId);
    const conditionId = inArray(personneTagTable.id, tagIds);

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
          eq(invitationTable.pending, true),
          eq(invitationTable.active, true),
          eq(invitationTable.collectiviteId, collectiviteId)
        )
      )
      .where(tagIds.length > 0 ? and(conditionCol, conditionId) : conditionCol)
      .groupBy(personneTagTable.id, personneTagTable.nom);
  }

  async listAnciensMembres(collectiviteId: number, context: ServiceSecondArg) {
    const allowed = await this.canManage(collectiviteId, context);
    if (!allowed.success) return allowed;
    return success(
      await this.repository.listAnciensMembres(collectiviteId, context.tx)
    );
  }

  private canManage(collectiviteId: number, { user, tx }: ServiceSecondArg) {
    return this.permissionService.isAllowed(
      user,
      PermissionOperationEnum['COLLECTIVITES.TAGS.MANAGE_PERSONNES'],
      ResourceType.COLLECTIVITE,
      { collectiviteId },
      tx
    );
  }

  private async checkPersonnes(
    { collectiviteId, source }: ListRattachementsInput,
    target: Target | null,
    { user, tx }: ServiceSecondArg
  ): Promise<Result<void, ConvertToUserError>> {
    const allowed = await this.canManage(collectiviteId, { user, tx });
    if (!allowed.success) return failure('UNAUTHORIZED');

    const tagIds = 'tagIds' in source ? [...new Set(source.tagIds)] : [];
    const userIds = 'userId' in source ? [source.userId] : [];
    if (target && 'tagId' in target) {
      if (tagIds.includes(target.tagId)) return failure('SAME_PERSONNE');
      tagIds.push(target.tagId);
    }
    if (target && 'userId' in target) {
      if (userIds.includes(target.userId)) return failure('SAME_PERSONNE');
      userIds.push(target.userId);
    }
    const found = await this.repository.findPersonnes(
      collectiviteId,
      tagIds,
      userIds,
      tx
    );
    if (found.tags.length !== tagIds.length)
      return failure('TAG_COLLECTIVITE_MISMATCH');
    if (tx && found.tags.some((tag) => !tag.available))
      return failure('INVITATION_PENDING');
    const missing = userIds.find(
      (id) =>
        !found.users.some(
          (u) =>
            u.id === id &&
            (u.active || ('userId' in source && source.userId === id))
        )
    );
    if (missing)
      return failure(
        'USER_NOT_MEMBER',
        new Error(
          `L'utilisateur ${missing} n'est pas rattaché à la collectivité ${collectiviteId}.`
        )
      );
    return success(undefined);
  }

  async listRattachements(
    input: ListRattachementsInput,
    context: ServiceSecondArg
  ): Promise<Result<Rattachement[], ConvertToUserError>> {
    const checked = await this.checkPersonnes(input, null, context);
    if (!checked.success) return checked;
    return success(await this.repository.list(input, context.tx));
  }

  async convertTagsToUser(
    {
      collectiviteId,
      tagIds,
      userId,
    }: { collectiviteId: number; tagIds: number[]; userId: string },
    context: ServiceSecondArg
  ) {
    return this.mutateRattachements(
      {
        operation: 'merge',
        collectiviteId,
        source: { tagIds },
        target: { userId },
      },
      context
    );
  }

  async mutateRattachements(
    input: MutateRattachementsInput | Conversion,
    { user, tx }: ServiceSecondArg
  ): Promise<Result<void, ConvertToUserError>> {
    return this.transactionManager.executeSingle<void, ConvertToUserError>(
      async (transaction) => {
        const { collectiviteId, source, operation } = input;
        const target = operation === 'delete' ? null : input.target;
        const checked = await this.checkPersonnes(input, target, {
          user,
          tx: transaction,
        });
        if (!checked.success) return checked;

        const items = await this.repository.list(input, transaction);
        const keys = 'keys' in input ? new Set(input.keys) : null;
        const selected = keys
          ? items.filter((item) => keys.has(item.key))
          : items;
        if (
          (keys && selected.length !== keys.size) ||
          (operation !== 'transfer' && selected.length !== items.length)
        ) {
          return failure('RATTACHEMENTS_CHANGED');
        }
        const writable = await this.canWrite(collectiviteId, selected, {
          user,
          tx: transaction,
        });
        if (!writable.success) return writable;

        await this.repository.replace(
          input,
          selected,
          target,
          user.id,
          transaction
        );
        if (operation !== 'transfer') {
          const deleted = await this.repository.deleteUnused(
            collectiviteId,
            [...new Set(source.tagIds)],
            transaction
          );
          if (!deleted) return failure('RATTACHEMENTS_INACCESSIBLES');
        }
        return success(undefined);
      },
      tx
    );
  }

  private async canWrite(
    collectiviteId: number,
    items: Rattachement[],
    { user, tx }: ServiceSecondArg
  ): Promise<Result<void, ConvertToUserError>> {
    // Les fiches sont détenues ou partagées ici. Le rôle d'édition couvre les deux,
    // mais une clé peut limiter les opérations de son propriétaire.
    for (const operation of new Set(
      items.map((item) => writePermissions[item.type])
    )) {
      if (!this.permissionService.isApiKeyAllowed(user, operation).success) {
        return failure('UNAUTHORIZED');
      }
    }
    const referentiels = new Set(
      items.flatMap((item) => (item.referentielId ? [item.referentielId] : []))
    );
    for (const referentielId of referentiels) {
      const writable = await this.permissionService.isAllowed(
        user,
        PermissionOperationEnum['REFERENTIELS.MUTATE'],
        ResourceType.REFERENTIEL,
        { collectiviteId, referentielId },
        tx
      );
      if (!writable.success) return writable;
    }
    if (
      items.some(
        (item) => item.status && !isDemarchePcaetAmontModifiable(item.status)
      )
    ) {
      return this.permissionService.isAllowed(
        user,
        PermissionOperationEnum['DEMARCHES.PCAET.MUTATE_PILOTES_ANY_STATUS'],
        ResourceType.COLLECTIVITE,
        { collectiviteId },
        tx
      );
    }
    return success(undefined);
  }

  canInviteWithTags(user: ServiceSecondArg['user']) {
    // Les rattachements et le statut des démarches peuvent évoluer avant l'acceptation.
    const required: PermissionOperation[] = [
      'collectivites.tags.manage_personnes',
      'demarches.pcaet.mutate_pilotes_any_status',
      ...Object.values(writePermissions),
    ];
    return required.every(
      (operation) =>
        this.permissionService.isApiKeyAllowed(user, operation).success
    );
  }

  // L'invitation a déjà été autorisée par l'admin. Le nouveau membre peut être en lecture seule.
  async convertInvitedTags(
    {
      collectiviteId,
      tagIds,
      userId,
      rattachementKeys,
    }: {
      collectiviteId: number;
      tagIds: number[];
      userId: string;
      rattachementKeys: string[] | null;
    },
    { user, tx }: ServiceSecondArg & { tx: Transaction }
  ): Promise<Result<void, 'RATTACHEMENTS_CHANGED' | 'DATABASE_ERROR'>> {
    const input = { collectiviteId, source: { tagIds } };
    await this.repository.lockComptes([userId], tx);
    const items = await this.repository.list(input, tx);
    if (rattachementKeys !== null) {
      const expected = new Set(rattachementKeys);
      if (
        items.length !== expected.size ||
        items.some((item) => !expected.has(item.key))
      )
        return failure('RATTACHEMENTS_CHANGED');
    }
    let writable = items;
    if (items.some((item) => item.referentielId)) {
      const prefs = await this.preferences.getPreferencesByCollectiviteId(
        collectiviteId,
        { tx }
      );
      if (!prefs.success) return failure('DATABASE_ERROR', prefs.cause);
      writable = items.filter(
        (item) =>
          !item.referentielId ||
          isReferentielOperationAllowed(
            'referentiels.mutate',
            item.referentielId,
            (prefs.data ?? defaultCollectivitePreferences).referentiels
          )
      );
    }
    await this.repository.replace(input, writable, { userId }, user.id, tx);
    // Une mesure en lecture seule ou une fiche qui n'est plus partagée garde son tag.
    await this.repository.deleteUnused(collectiviteId, tagIds, tx);
    return success(undefined);
  }
}
