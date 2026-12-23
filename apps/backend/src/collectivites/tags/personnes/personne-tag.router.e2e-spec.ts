import { INestApplication } from '@nestjs/common';
import { REFERENTIEL_NOT_WRITABLE_MESSAGE } from '@tet/backend/collectivites/collectivite-referentiel-mode/referentiel-mode-guard.errors';
import {
  addTestCollectivite,
  addTestCollectiviteAndUser,
} from '@tet/backend/collectivites/collectivites/collectivites.test-fixture';
import { personneTagTable } from '@tet/backend/collectivites/tags/personnes/personne-tag.table';
import { demarchePiloteTable } from '@tet/backend/demarches/shared/models/demarche-pilote.table';
import { demarcheTable } from '@tet/backend/demarches/shared/models/demarche.table';
import { indicateurDefinitionTable } from '@tet/backend/indicateurs/indicateur/indicateur-definition.table';
import { indicateurPiloteTable } from '@tet/backend/indicateurs/shared/models/indicateur-pilote.table';
import { actionPiloteTable } from '@tet/backend/referentiels/models/action-pilote.table';
import { ficheActionPiloteTable } from '@tet/backend/plans/fiches/shared/models/fiche-action-pilote.table';
import { ficheActionReferentTable } from '@tet/backend/plans/fiches/shared/models/fiche-action-referent.table';
import { createPlan } from '@tet/backend/plans/fiches/fiches.test-fixture';
import { ficheActionSharingTable } from '@tet/backend/plans/fiches/share-fiches/fiche-action-sharing.table';
import { ficheActionTable } from '@tet/backend/plans/fiches/shared/models/fiche-action.table';
import { planPiloteTable } from '@tet/backend/plans/fiches/shared/models/plan-pilote.table';
import { planReferentTable } from '@tet/backend/plans/fiches/shared/models/plan-referent.table';
import {
  getAuthUserFromUserCredentials,
  getTestApp,
  getTestDatabase,
  getTestRouter,
} from '@tet/backend/test';
import { AuthenticatedUser } from '@tet/backend/users/models/auth.models';
import { addTestUser } from '@tet/backend/users/users/users.test-fixture';
import { DatabaseService } from '@tet/backend/utils/database/database.service';
import { TrpcRouter } from '@tet/backend/utils/trpc/trpc.router';
import { Collectivite, TagEnum } from '@tet/domain/collectivites';
import { DemarcheTypeEnum } from '@tet/domain/demarches';
import { CollectiviteRole } from '@tet/domain/users';
import { and, eq, getTableName, inArray, sql } from 'drizzle-orm';
import { onTestFinished, vi } from 'vitest';
import { invitationTable } from '../../membres/invitation.table';
import { PersonneTagService } from './personne-tag.service';
import { transferredTables } from './rattachements.repository';

describe('Test PersonneTagService', () => {
  let app: INestApplication;
  let router: TrpcRouter;
  let adminUser: AuthenticatedUser;
  let adminUserId: string;
  let databaseService: DatabaseService;
  let collectivite: Collectivite;

  // Tags
  let tag1Id: number;
  // tag2Id est créé uniquement pour avoir 4 tags dans la collectivité (non référencé ensuite)
  let _tag2Id: number;
  let tag3Id: number;
  let _tag4Id: number;

  // Fiches
  let ficheIds: number[];

  beforeAll(async () => {
    app = await getTestApp();
    router = await getTestRouter(app);
    databaseService = await getTestDatabase(app);

    // Create collectivite with admin user
    const testResult = await addTestCollectiviteAndUser(databaseService, {
      user: { role: CollectiviteRole.ADMIN },
    });
    collectivite = testResult.collectivite;
    adminUser = getAuthUserFromUserCredentials(testResult.user);
    adminUserId = testResult.user.id;

    const caller = router.createCaller({ user: adminUser });

    // Create 4 personne tags
    const [t1] = await databaseService.db
      .insert(personneTagTable)
      .values({ nom: 'Lou Piote Test', collectiviteId: collectivite.id })
      .returning();
    const [t2] = await databaseService.db
      .insert(personneTagTable)
      .values({ nom: 'Mia Réfé Test', collectiviteId: collectivite.id })
      .returning();
    const [t3] = await databaseService.db
      .insert(personneTagTable)
      .values({ nom: 'Harry Cot Test', collectiviteId: collectivite.id })
      .returning();
    const [t4] = await databaseService.db
      .insert(personneTagTable)
      .values({ nom: 'Zéli Tag Test', collectiviteId: collectivite.id })
      .returning();
    tag1Id = t1.id;
    _tag2Id = t2.id;
    tag3Id = t3.id;
    _tag4Id = t4.id;

    // Create 6 fiches
    const fiches = await Promise.all(
      Array.from({ length: 6 }, (_, i) =>
        caller.plans.fiches.create({
          fiche: {
            collectiviteId: collectivite.id,
            titre: `Fiche personne-tag test ${i + 1}`,
          },
        })
      )
    );
    ficheIds = fiches.map((f) => f.id);

    // Setup pilotes: admin on fiche1, tag1 on fiche1+fiche2, tag3 on fiche3+fiche4
    await databaseService.db.insert(ficheActionPiloteTable).values([
      { ficheId: ficheIds[0], userId: adminUserId, createdBy: adminUserId },
      { ficheId: ficheIds[0], tagId: tag1Id, createdBy: adminUserId },
      { ficheId: ficheIds[1], tagId: tag1Id, createdBy: adminUserId },
      { ficheId: ficheIds[2], tagId: tag3Id, createdBy: adminUserId },
      { ficheId: ficheIds[3], tagId: tag3Id, createdBy: adminUserId },
    ]);

    // Setup referents: tag3 on fiche1,fiche5,fiche6; tag1 on fiche4; admin on fiche2
    await databaseService.db.insert(ficheActionReferentTable).values([
      { ficheId: ficheIds[0], tagId: tag3Id, createdBy: adminUserId },
      { ficheId: ficheIds[1], userId: adminUserId, createdBy: adminUserId },
      { ficheId: ficheIds[3], tagId: tag1Id, createdBy: adminUserId },
      { ficheId: ficheIds[4], tagId: tag3Id, createdBy: adminUserId },
      { ficheId: ficheIds[5], tagId: tag3Id, createdBy: adminUserId },
    ]);
  });

  afterAll(async () => {
    await app.close();
  });

  test('Appelle liste en tant que visiteur', async () => {
    const caller = router.createCaller({ user: adminUser });
    await expect(
      caller.collectivites.tags.personnes.list({
        collectiviteId: 99999,
      })
    ).resolves.toBeDefined();
  });

  test('Appelle list', async () => {
    const caller = router.createCaller({ user: adminUser });
    const invitationEmail = `personne-tag-list-${crypto.randomUUID()}@test.fr`;

    // Crée explicitement deux tags personnes pour la collectivité de test via le router
    const createdTag1 = await caller.collectivites.tags.create({
      tagType: TagEnum.Personne,
      nom: 'Test Tag 1',
      collectiviteId: collectivite.id,
    });
    const createdTag2 = await caller.collectivites.tags.create({
      tagType: TagEnum.Personne,
      nom: 'Test Tag 2',
      collectiviteId: collectivite.id,
    });
    const tagIds = [createdTag1.id, createdTag2.id];

    // Crée une invitation via le router, avec les tags associés
    const invitationId = await caller.collectivites.membres.invitations.create({
      collectiviteId: collectivite.id,
      email: invitationEmail,
      role: CollectiviteRole.EDITION,
      tagIds,
    });

    onTestFinished(async () => {
      if (invitationId) {
        await databaseService.db
          .delete(invitationTable)
          .where(eq(invitationTable.id, invitationId));
      }

      await Promise.all(
        tagIds.map((tagId) =>
          caller.collectivites.tags.delete({
            tagType: TagEnum.Personne,
            collectiviteId: collectivite.id,
            id: tagId,
          })
        )
      );
    });

    // Récupère les personne_tag créés pour la collectivité de test
    const result = await caller.collectivites.tags.personnes.list({
      collectiviteId: collectivite.id,
      tagIds,
    });

    // Retourne les 2 personne_tags créés pour la collectivité de test
    expect(result.length).toBe(2);

    // Est-ce qu'il y a bien 2 tags ayant une invitation ?
    expect(result.filter((tag) => tag.email).length).toBe(2);

    await expect(
      caller.collectivites.tags.personnes.mutateRattachements({
        operation: 'delete',
        collectiviteId: collectivite.id,
        source: { tagIds: [createdTag1.id] },
        keys: [],
      })
    ).rejects.toMatchObject({ code: 'CONFLICT' });

    await expect(
      caller.collectivites.tags.update({
        tagType: TagEnum.Personne,
        collectiviteId: collectivite.id,
        id: createdTag1.id,
        nom: 'Autre nom',
      })
    ).rejects.toMatchObject({
      code: 'CONFLICT',
      message: 'INVITATION_PENDING',
    });

    // Si on annule l'invitation, le tag ne doit plus avoir d'invitation associée
    await caller.collectivites.membres.invitations.deletePending({
      email: invitationEmail,
      collectiviteId: collectivite.id,
    });
    const resultAfter = await caller.collectivites.tags.personnes.list({
      collectiviteId: collectivite.id,
      tagIds: [tagIds[0]],
    });
    // Le tag ne doit plus avoir d'invitation associée
    expect(resultAfter.length).toBe(1);
    expect(resultAfter[0].email).toBeNull();
  });

  test('Appelle toUser sans avoir les droits', async () => {
    const caller = router.createCaller({ user: adminUser });
    await expect(
      caller.collectivites.tags.personnes.convertToUser({
        collectiviteId: 99999,
        userId: adminUserId,
        tagIds: [tag1Id, tag3Id],
      })
    ).rejects.toThrowError();
  });

  test("convertToUser renvoie BAD_REQUEST quand l'utilisateur n'est pas membre", async () => {
    const caller = router.createCaller({ user: adminUser });
    const outsider = await addTestUser(databaseService, {
      collectiviteId: null,
    });
    const tag = await caller.collectivites.tags.create({
      tagType: TagEnum.Personne,
      nom: 'Convert outsider tag',
      collectiviteId: collectivite.id,
    });

    onTestFinished(async () => {
      await outsider.cleanup();
      await caller.collectivites.tags.delete({
        tagType: TagEnum.Personne,
        collectiviteId: collectivite.id,
        id: tag.id,
      });
    });

    await expect(
      caller.collectivites.tags.personnes.convertToUser({
        collectiviteId: collectivite.id,
        userId: outsider.user.id,
        tagIds: [tag.id],
      })
    ).rejects.toMatchObject({
      code: 'BAD_REQUEST',
      message: `L'utilisateur ${outsider.user.id} n'est pas rattaché à la collectivité ${collectivite.id}.`,
    });
  });

  test('convertToUser renvoie BAD_REQUEST si le tag appartient à une autre collectivité', async () => {
    const caller = router.createCaller({ user: adminUser });
    const otherCollectivite = await addTestCollectiviteAndUser(
      databaseService,
      {
        user: { role: CollectiviteRole.ADMIN },
      }
    );
    const otherCaller = router.createCaller({
      user: getAuthUserFromUserCredentials(otherCollectivite.user),
    });

    const otherTag = await otherCaller.collectivites.tags.create({
      tagType: TagEnum.Personne,
      nom: 'Convert other collectivite tag',
      collectiviteId: otherCollectivite.collectivite.id,
    });

    onTestFinished(async () => {
      await otherCollectivite.cleanup();
    });

    await expect(
      caller.collectivites.tags.personnes.convertToUser({
        collectiviteId: collectivite.id,
        userId: adminUserId,
        tagIds: [otherTag.id],
      })
    ).rejects.toMatchObject({
      code: 'BAD_REQUEST',
      message: 'Un tag est introuvable dans cette collectivité.',
    });
    await expect(
      caller.collectivites.tags.personnes.mutateRattachements({
        operation: 'merge',
        collectiviteId: collectivite.id,
        source: { tagIds: [tag1Id] },
        target: { tagId: otherTag.id },
        keys: [],
      })
    ).rejects.toMatchObject({ code: 'BAD_REQUEST' });
  });

  test('un contributeur peut créer un tag mais pas gérer les rattachements de la collectivité', async () => {
    const collectiviteId = collectivite.id;
    const { user, cleanup } = await addTestUser(databaseService, {
      collectiviteId,
      role: CollectiviteRole.EDITION_FICHES_INDICATEURS,
    });
    const { tags } = router.createCaller({
      user: getAuthUserFromUserCredentials(user),
    }).collectivites;
    const tag = await tags.create({
      collectiviteId,
      tagType: TagEnum.Personne,
      nom: 'Tag du contributeur',
    });
    const source = { tagIds: [tag.id] };
    onTestFinished(async () => {
      await databaseService.db
        .delete(personneTagTable)
        .where(eq(personneTagTable.id, tag.id));
      await cleanup();
    });
    await expect(
      tags.personnes.convertToUser({
        collectiviteId,
        ...source,
        userId: user.id,
      })
    ).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(
      tags.personnes.listRattachements({ collectiviteId, source })
    ).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(
      tags.delete({ collectiviteId, tagType: TagEnum.Personne, id: tag.id })
    ).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });

  test('une clé limitée aux tags ne peut pas transférer un rôle sur une fiche partagée', async () => {
    const { db } = databaseService;
    const other = await addTestCollectivite(databaseService);
    const collectiviteId = collectivite.id;
    const [fiche] = await db
      .insert(ficheActionTable)
      .values({
        collectiviteId: other.collectivite.id,
        titre: 'Fiche partagée',
      })
      .returning();
    await db
      .insert(ficheActionSharingTable)
      .values({ ficheId: fiche.id, collectiviteId, createdBy: adminUserId });
    await db
      .insert(ficheActionReferentTable)
      .values({ ficheId: fiche.id, tagId: tag1Id, createdBy: adminUserId });
    const caller = router.createCaller({
      user: {
        ...adminUser,
        jwtPayload: {
          ...adminUser.jwtPayload,
          client_id: 'tags',
          permissions: ['collectivites.tags.manage_personnes'],
        },
      },
    });
    const transfer = {
      collectiviteId,
      source: { tagIds: [tag1Id] },
      target: { userId: adminUserId },
      operation: 'transfer' as const,
      keys: [`ficheReferent:${fiche.id}`],
    };
    await expect(
      caller.collectivites.tags.personnes.mutateRattachements(transfer)
    ).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await router
      .createCaller({ user: adminUser })
      .collectivites.tags.personnes.mutateRattachements(transfer);
  });

  test("un référentiel en lecture seule bloque la conversion explicite mais pas l'invitation", async () => {
    const { collectivite, user } = await addTestCollectiviteAndUser(
      databaseService,
      {
        collectivite: {
          preferences: {
            referentiels: {
              cae: { display: true, mode: 'readonly' },
              eci: { display: true, mode: 'write' },
              te: { display: true, mode: 'write' },
            },
          },
        },
        user: { role: CollectiviteRole.ADMIN },
      }
    );
    const collectiviteId = collectivite.id;
    const caller = router.createCaller({
      user: getAuthUserFromUserCredentials(user),
    });
    const tag = await caller.collectivites.tags.create({
      collectiviteId,
      tagType: TagEnum.Personne,
      nom: 'Service',
    });
    await databaseService.db
      .insert(actionPiloteTable)
      .values({ collectiviteId, actionId: 'cae_5.1.1.1.3', tagId: tag.id });
    const tagIds = [tag.id];
    await expect(
      caller.collectivites.tags.personnes.convertToUser({
        collectiviteId,
        tagIds,
        userId: user.id,
      })
    ).rejects.toThrow(REFERENTIEL_NOT_WRITABLE_MESSAGE);
    const invite = await addTestUser(databaseService, { collectiviteId: null });
    const invitation = await caller.collectivites.membres.invitations.create({
      collectiviteId,
      email: invite.user.email,
      role: CollectiviteRole.LECTURE,
      tagIds,
      rattachementKeys: ['mesure:cae_5.1.1.1.3'],
    });
    expect(invitation).toBeNull();
    expect(
      await caller.collectivites.tags.personnes.listRattachements({
        collectiviteId,
        source: { tagIds },
      })
    ).toHaveLength(1);
  });

  test("le transfert après le départ d'un membre préserve la même mesure pilotée dans une autre collectivité", async () => {
    const { db } = databaseService;
    const collectiviteId = collectivite.id;
    const other = await addTestCollectivite(databaseService);
    const membre = await addTestUser(databaseService, { collectiviteId });
    const actionId = 'cae_5.1.1.1.3';
    const source = { userId: membre.user.id };
    const target = { userId: adminUserId };
    const {
      membres,
      tags: { personnes },
    } = router.createCaller({ user: adminUser }).collectivites;
    await db.insert(actionPiloteTable).values([
      { collectiviteId, actionId, ...source },
      { collectiviteId: other.collectivite.id, actionId, ...source },
    ]);
    onTestFinished(async () => {
      await other.cleanup();
      await db
        .delete(actionPiloteTable)
        .where(
          and(
            eq(actionPiloteTable.collectiviteId, collectiviteId),
            eq(actionPiloteTable.actionId, actionId),
            inArray(actionPiloteTable.userId, [source.userId, target.userId])
          )
        );
      await membre.cleanup();
    });

    await membres.remove({ collectiviteId, ...source });
    expect(
      await personnes.listAnciensMembres({ collectiviteId })
    ).toMatchObject([source]);
    await personnes.mutateRattachements({
      collectiviteId,
      source,
      target,
      operation: 'transfer',
      keys: [`mesure:${actionId}`],
    });
    expect(
      await personnes.listRattachements({ collectiviteId, source })
    ).toEqual([]);
    expect(
      await db
        .select()
        .from(actionPiloteTable)
        .where(eq(actionPiloteTable.userId, source.userId))
    ).toMatchObject([{ collectiviteId: other.collectivite.id, actionId }]);
    expect(
      await personnes.listRattachements({ collectiviteId, source: target })
    ).toContainEqual(expect.objectContaining({ type: 'mesure', id: actionId }));
    expect(await personnes.listAnciensMembres({ collectiviteId })).toEqual([]);
    await expect(
      personnes.mutateRattachements({
        collectiviteId,
        source: target,
        target: source,
        operation: 'transfer',
        keys: [`mesure:${actionId}`],
      })
    ).rejects.toMatchObject({ code: 'BAD_REQUEST' });
  });

  test('un éditeur répartit les rôles entre compte et tag, puis fusionne sans doublon', async () => {
    const collectiviteId = collectivite.id;
    const { user } = await addTestUser(databaseService, {
      collectiviteId,
      role: CollectiviteRole.EDITION,
    });
    const { tags } = router.createCaller({
      user: getAuthUserFromUserCredentials(user),
    }).collectivites;
    const { db } = databaseService;
    const [tag, target] = await db
      .insert(personneTagTable)
      .values([
        { collectiviteId, nom: 'Camille' },
        { collectiviteId, nom: 'CAMILLE' },
      ])
      .returning();
    const [fiche] = await db
      .insert(ficheActionTable)
      .values({ collectiviteId, titre: 'Rénovation' })
      .returning();
    const [enfant] = await db
      .insert(ficheActionTable)
      .values({ collectiviteId, parentId: fiche.id, titre: 'Diagnostic' })
      .returning();
    await db.insert(ficheActionPiloteTable).values([
      { ficheId: fiche.id, tagId: tag.id, createdBy: user.id },
      { ficheId: enfant.id, tagId: tag.id, createdBy: user.id },
      { ficheId: fiche.id, tagId: target.id, createdBy: user.id },
    ]);
    await db
      .insert(ficheActionReferentTable)
      .values({ ficheId: enfant.id, tagId: tag.id, createdBy: user.id });
    const [indicateur] = await db
      .insert(indicateurDefinitionTable)
      .values({
        collectiviteId,
        titre: 'Surface',
        unite: 'm²',
        createdBy: user.id,
      })
      .returning();
    await db
      .insert(indicateurPiloteTable)
      .values({ collectiviteId, indicateurId: indicateur.id, tagId: tag.id });
    await db
      .insert(actionPiloteTable)
      .values({ collectiviteId, actionId: 'cae_5.1.1.1.3', tagId: tag.id });

    const source = { tagIds: [tag.id] };
    const compte = { userId: user.id };
    const list = (personne: typeof source | typeof compte) =>
      tags.personnes.listRattachements({ collectiviteId, source: personne });
    const items = await list(source);
    expect(items).toHaveLength(5);
    expect(items).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          type: 'fichePilote',
          titre: 'Rénovation',
          sousAction: false,
        }),
        expect.objectContaining({
          type: 'fichePilote',
          titre: 'Diagnostic',
          sousAction: true,
        }),
        expect.objectContaining({ type: 'ficheReferent', titre: 'Diagnostic' }),
        expect.objectContaining({ type: 'indicateur', titre: 'Surface' }),
        expect.objectContaining({ type: 'mesure', id: 'cae_5.1.1.1.3' }),
      ])
    );
    const keys = items
      .filter(
        (item) =>
          item.type === 'indicateur' ||
          item.type === 'mesure' ||
          (item.type === 'fichePilote' && item.sousAction)
      )
      .map((item) => item.key);
    await tags.personnes.mutateRattachements({
      collectiviteId,
      source,
      target: compte,
      operation: 'transfer',
      keys,
    });
    expect((await list(compte)).map((item) => item.key).sort()).toEqual(
      keys.sort()
    );
    const remaining = await list(source);
    expect(remaining.map((item) => item.type).sort()).toEqual([
      'fichePilote',
      'ficheReferent',
    ]);

    const merge = {
      collectiviteId,
      source,
      target: { tagId: target.id },
      operation: 'merge' as const,
    };
    await expect(
      tags.personnes.mutateRattachements({
        ...merge,
        keys: items.map((item) => item.key),
      })
    ).rejects.toMatchObject({ code: 'CONFLICT' });
    expect(await list(source)).toHaveLength(2);
    await tags.personnes.mutateRattachements({
      ...merge,
      keys: remaining.map((item) => item.key),
    });
    expect(
      await tags.personnes.list({ collectiviteId, tagIds: source.tagIds })
    ).toEqual([]);
    await tags.personnes.mutateRattachements({
      collectiviteId,
      source: compte,
      target: { tagId: target.id },
      operation: 'transfer',
      keys,
    });
    expect(await list(compte)).toEqual([]);
    const merged = await list({ tagIds: [target.id] });
    expect(merged).toHaveLength(5);
    await expect(
      tags.delete({ collectiviteId, tagType: TagEnum.Personne, id: target.id })
    ).rejects.toMatchObject({ code: 'CONFLICT', message: 'TAG_IN_USE' });
    await tags.personnes.mutateRattachements({
      collectiviteId,
      source: { tagIds: [target.id] },
      operation: 'delete',
      keys: merged.map((item) => item.key),
    });
    expect(
      await tags.personnes.list({ collectiviteId, tagIds: [target.id] })
    ).toEqual([]);
    expect(
      await db
        .select()
        .from(ficheActionTable)
        .where(eq(ficheActionTable.id, fiche.id))
    ).toHaveLength(1);
  });

  test('convertToUser', async () => {
    const caller = router.createCaller({ user: adminUser });

    // Crée explicitement deux tags personnes pour la collectivité de test via le router
    const tag1 = await caller.collectivites.tags.create({
      tagType: TagEnum.Personne,
      nom: 'Convert Tag 1',
      collectiviteId: collectivite.id,
    });
    const tag2 = await caller.collectivites.tags.create({
      tagType: TagEnum.Personne,
      nom: 'Convert Tag 2',
      collectiviteId: collectivite.id,
    });

    // Crée deux fiches actions pour la collectivité 1
    const [fiche1] = await databaseService.db
      .insert(ficheActionTable)
      .values({ collectiviteId: collectivite.id, titre: 'Fiche convert 1' })
      .returning();
    const [fiche2] = await databaseService.db
      .insert(ficheActionTable)
      .values({ collectiviteId: collectivite.id, titre: 'Fiche convert 2' })
      .returning();

    // Ajoute des pilotes et référents basés sur les tags créés
    await databaseService.db.insert(ficheActionPiloteTable).values([
      { ficheId: fiche1.id, tagId: tag1.id, createdBy: adminUser.id },
      { ficheId: fiche2.id, tagId: tag2.id, createdBy: adminUser.id },
    ]);
    await databaseService.db.insert(ficheActionReferentTable).values([
      { ficheId: fiche1.id, tagId: tag1.id, createdBy: adminUser.id },
      { ficheId: fiche2.id, tagId: tag2.id, createdBy: adminUser.id },
    ]);

    // Vérifie avant la transformation qu'il y a bien 2 pilotes tag pour nos tags
    const pilotesBefore = await databaseService.db
      .select()
      .from(ficheActionPiloteTable);
    const tagPilotesBefore = pilotesBefore.filter(
      (p) => p.tagId === tag1.id || p.tagId === tag2.id
    ).length;
    expect(tagPilotesBefore).toBe(2);
    const referentsBefore = await databaseService.db
      .select()
      .from(ficheActionReferentTable);
    const tagReferentsBefore = referentsBefore.filter(
      (r) => r.tagId === tag1.id || r.tagId === tag2.id
    ).length;
    expect(tagReferentsBefore).toBe(2);

    // Lance la transformation pour nos tags
    await caller.collectivites.tags.personnes.convertToUser({
      collectiviteId: collectivite.id,
      userId: adminUserId,
      tagIds: [tag1.id, tag2.id],
    });

    // Vérifie après la transformation
    const pilotesAfter = await databaseService.db
      .select()
      .from(ficheActionPiloteTable);

    // Il n'y a plus de pilotes tag pour nos tags
    const tagPilotesAfter = pilotesAfter.filter(
      (p) => p.tagId === tag1.id || p.tagId === tag2.id
    ).length;
    expect(tagPilotesAfter).toBe(0);

    // Les fiches ont maintenant un pilote utilisateur correspondant à yoloDodoUser
    const userPilotesForUser = pilotesAfter.filter(
      (p) =>
        p.userId === adminUserId &&
        (p.ficheId === fiche1.id || p.ficheId === fiche2.id)
    ).length;
    expect(userPilotesForUser).toBe(2);
    const referentsAfter = await databaseService.db
      .select()
      .from(ficheActionReferentTable);
    const tagReferentsAfter = referentsAfter.filter(
      (r) => r.tagId === tag1.id || r.tagId === tag2.id
    ).length;
    expect(tagReferentsAfter).toBe(0);
    const userReferentsForUser = referentsAfter.filter(
      (r) =>
        r.userId === adminUserId &&
        (r.ficheId === fiche1.id || r.ficheId === fiche2.id)
    ).length;
    expect(userReferentsForUser).toBe(2);
    const tagsAfter = await databaseService.db
      .select()
      .from(personneTagTable)
      .where(inArray(personneTagTable.id, [tag1.id, tag2.id]));
    expect(tagsAfter.length).toBe(0);

    onTestFinished(async () => {
      try {
        await databaseService.db
          .delete(ficheActionPiloteTable)
          .where(
            inArray(ficheActionPiloteTable.ficheId, [fiche1.id, fiche2.id])
          );
        await databaseService.db
          .delete(ficheActionReferentTable)
          .where(
            inArray(ficheActionReferentTable.ficheId, [fiche1.id, fiche2.id])
          );
        await databaseService.db
          .delete(ficheActionTable)
          .where(inArray(ficheActionTable.id, [fiche1.id, fiche2.id]));
        await databaseService.db
          .delete(personneTagTable)
          .where(inArray(personneTagTable.id, [tag1.id, tag2.id]));
      } catch (error) {
        console.error('Erreur lors de la suppression:', error);
      }
    });
  });

  test('convertToUser transfère les pilotes de démarche et les pilotes et référents de plan', async () => {
    const caller = router.createCaller({ user: adminUser });

    const [tag, otherTag] = await Promise.all(
      ['Convert Tag démarche plan', 'Convert Tag démarche plan bis'].map(
        (nom) =>
          caller.collectivites.tags.create({
            tagType: TagEnum.Personne,
            nom,
            collectiviteId: collectivite.id,
          })
      )
    );
    const [demarche] = await databaseService.db
      .insert(demarcheTable)
      .values({
        collectiviteId: collectivite.id,
        type: DemarcheTypeEnum.PCAET,
        titre: 'PCAET convert',
      })
      .returning();
    const [plan1, plan2] = await Promise.all(
      ['Plan convert 1', 'Plan convert 2'].map((nom) =>
        createPlan({
          caller,
          planData: { nom, collectiviteId: collectivite.id },
        })
      )
    );

    onTestFinished(async () => {
      await databaseService.db
        .delete(demarcheTable)
        .where(eq(demarcheTable.id, demarche.id));
      await databaseService.db
        .delete(personneTagTable)
        .where(inArray(personneTagTable.id, [tag.id, otherTag.id]));
    });

    await databaseService.db.insert(demarchePiloteTable).values({
      demarcheId: demarche.id,
      tagId: tag.id,
      createdBy: adminUserId,
    });
    await databaseService.db.insert(planPiloteTable).values([
      { planId: plan1.id, tagId: tag.id, createdBy: adminUserId },
      { planId: plan1.id, tagId: otherTag.id, createdBy: adminUserId },
      { planId: plan2.id, tagId: tag.id, createdBy: adminUserId },
      { planId: plan2.id, userId: adminUserId, createdBy: adminUserId },
      { planId: plan2.id, userId: adminUserId, createdBy: adminUserId },
    ]);
    await databaseService.db.insert(planReferentTable).values({
      planId: plan1.id,
      tagId: tag.id,
      createdBy: adminUserId,
    });

    await caller.collectivites.tags.personnes.convertToUser({
      collectiviteId: collectivite.id,
      userId: adminUserId,
      tagIds: [tag.id, otherTag.id],
    });

    const demarchePilotes = await databaseService.db
      .select({
        userId: demarchePiloteTable.userId,
        tagId: demarchePiloteTable.tagId,
      })
      .from(demarchePiloteTable)
      .where(eq(demarchePiloteTable.demarcheId, demarche.id));
    expect(demarchePilotes).toEqual([{ userId: adminUserId, tagId: null }]);

    const planPilotes = await databaseService.db
      .select({
        planId: planPiloteTable.planId,
        userId: planPiloteTable.userId,
        tagId: planPiloteTable.tagId,
      })
      .from(planPiloteTable)
      .where(inArray(planPiloteTable.planId, [plan1.id, plan2.id]));
    expect(planPilotes).toHaveLength(2);
    expect(planPilotes).toEqual(
      expect.arrayContaining([
        { planId: plan1.id, userId: adminUserId, tagId: null },
        { planId: plan2.id, userId: adminUserId, tagId: null },
      ])
    );

    const planReferents = await databaseService.db
      .select({
        userId: planReferentTable.userId,
        tagId: planReferentTable.tagId,
      })
      .from(planReferentTable)
      .where(eq(planReferentTable.planId, plan1.id));
    expect(planReferents).toEqual([{ userId: adminUserId, tagId: null }]);
  });

  test("deux transferts concurrents ne laissent qu'un rôle par compte et par fiche", async () => {
    const { db } = databaseService;
    const collectiviteId = collectivite.id;
    const caller = router.createCaller({ user: adminUser });
    const [fiche] = await db
      .insert(ficheActionTable)
      .values({ collectiviteId, titre: 'Rôles simultanés' })
      .returning();
    const tags = await db
      .insert(personneTagTable)
      .values(
        ['Variante A', 'Variante B'].map((nom) => ({ collectiviteId, nom }))
      )
      .returning();
    onTestFinished(async () => {
      await db
        .delete(ficheActionReferentTable)
        .where(eq(ficheActionReferentTable.ficheId, fiche.id));
      await db
        .delete(ficheActionTable)
        .where(eq(ficheActionTable.id, fiche.id));
      await db.delete(personneTagTable).where(
        inArray(
          personneTagTable.id,
          tags.map((tag) => tag.id)
        )
      );
    });
    await db.insert(ficheActionReferentTable).values(
      tags.map(({ id }) => ({
        ficheId: fiche.id,
        tagId: id,
        createdBy: adminUserId,
      }))
    );
    const transfer = (tagId: number) => ({
      collectiviteId,
      operation: 'transfer' as const,
      source: { tagIds: [tagId] },
      target: { userId: adminUserId },
      keys: [`ficheReferent:${fiche.id}`],
    });

    let second: Promise<unknown> = Promise.resolve();
    try {
      await db.transaction(async (tx) => {
        const first = await app
          .get(PersonneTagService)
          .mutateRattachements(transfer(tags[0].id), { user: adminUser, tx });
        expect(first.success).toBe(true);
        let finished = false;
        second = caller.collectivites.tags.personnes
          .mutateRattachements(transfer(tags[1].id))
          .catch((error: unknown) => error)
          .finally(() => {
            finished = true;
          });
        // La première écriture reste invisible jusqu'à ce que le second transfert attende ou termine.
        await vi.waitFor(
          async () => {
            const { rows } = await tx.execute(sql`
              select pid from pg_locks
              where not granted and pg_backend_pid() = any(pg_blocking_pids(pid))
          `);
            expect(finished || rows.length > 0).toBe(true);
          },
          { timeout: 3000, interval: 20 }
        );
      });
    } finally {
      await second;
    }
    await expect(second).resolves.toBeUndefined();

    const referents = await db
      .select({ userId: ficheActionReferentTable.userId })
      .from(ficheActionReferentTable)
      .where(eq(ficheActionReferentTable.ficheId, fiche.id));
    expect(referents).toEqual([{ userId: adminUserId }]);
  });

  test('Toutes les tables qui référencent personne_tag sont transférées', async () => {
    const referencingTables = await databaseService.db.execute<{
      table_name: string;
    }>(sql`
      select conrelid::regclass::text as table_name
      from pg_constraint
      where contype = 'f' and confrelid = 'public.personne_tag'::regclass
    `);

    expect(referencingTables.rows.map((row) => row.table_name).sort()).toEqual(
      transferredTables.map(({ table }) => getTableName(table)).sort()
    );
  });
});
