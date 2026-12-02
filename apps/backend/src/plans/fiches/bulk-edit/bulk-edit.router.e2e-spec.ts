import { INestApplication } from '@nestjs/common';
import { addTestCollectiviteAndUser } from '@tet/backend/collectivites/collectivites/collectivites.test-fixture';
import { libreTagTable } from '@tet/backend/collectivites/tags/libre-tag.table';
import {
  getAuthUserFromUserCredentials,
  getTestApp,
  getTestDatabase,
  getTestRouter,
} from '@tet/backend/test';
import { AuthenticatedUser } from '@tet/backend/users/models/auth.models';
import { addTestUser } from '@tet/backend/users/users/users.test-fixture';
import { DatabaseService } from '@tet/backend/utils/database/database.service';
import { AppRouter, TrpcRouter } from '@tet/backend/utils/trpc/trpc.router';
import { PrioriteEnum, StatutEnum } from '@tet/domain/plans';
import { CollectiviteRole } from '@tet/domain/users';
import { inferProcedureInput } from '@trpc/server';
import { inArray, sql } from 'drizzle-orm';
import { createFiche } from '../fiches.test-fixture';
import { ficheActionLibreTagTable } from '../shared/models/fiche-action-libre-tag.table';
import { ficheActionPiloteTable } from '../shared/models/fiche-action-pilote.table';
import { ficheActionReferentTable } from '../shared/models/fiche-action-referent.table';
import { ficheActionServiceTagTable } from '../shared/models/fiche-action-service-tag.table';
import { ficheActionTable } from '../shared/models/fiche-action.table';

type Input = inferProcedureInput<AppRouter['plans']['fiches']['bulkEdit']>;

const COLLECTIVITE_ID = 1;

const generateFicheIds = async (
  caller: ReturnType<TrpcRouter['createCaller']>
) => {
  return await Promise.all(
    Array.from({ length: 3 }, () =>
      createFiche({ caller, ficheInput: { collectiviteId: COLLECTIVITE_ID } })
    )
  );
};

function fetchFiches(db: DatabaseService, ficheIds: number[]) {
  return db.db
    .select()
    .from(ficheActionTable)
    .where(inArray(ficheActionTable.id, ficheIds));
}

function getFichesWithPilotes(db: DatabaseService, ficheIds: number[]) {
  return db.db
    .select({
      ficheId: ficheActionPiloteTable.ficheId,
      tagIds: sql`array_remove(array_agg(${ficheActionPiloteTable.tagId}), NULL)`,
      userIds: sql`array_remove(array_agg(${ficheActionPiloteTable.userId}), NULL)`,
    })
    .from(ficheActionPiloteTable)
    .where(inArray(ficheActionPiloteTable.ficheId, ficheIds))
    .groupBy(ficheActionPiloteTable.ficheId);
}

function getFichesWithLibreTags(db: DatabaseService, ficheIds: number[]) {
  return db.db
    .select({
      ficheId: ficheActionLibreTagTable.ficheId,
      libreTagIds: sql`array_remove(array_agg(${ficheActionLibreTagTable.libreTagId}), NULL)`,
    })
    .from(ficheActionLibreTagTable)
    .where(inArray(ficheActionLibreTagTable.ficheId, ficheIds))
    .groupBy(ficheActionLibreTagTable.ficheId);
}

function getFichesWithReferents(db: DatabaseService, ficheIds: number[]) {
  return db.db
    .select({
      ficheId: ficheActionReferentTable.ficheId,
      tagIds: sql`array_remove(array_agg(${ficheActionReferentTable.tagId}), NULL)`,
      userIds: sql`array_remove(array_agg(${ficheActionReferentTable.userId}), NULL)`,
    })
    .from(ficheActionReferentTable)
    .where(inArray(ficheActionReferentTable.ficheId, ficheIds))
    .groupBy(ficheActionReferentTable.ficheId);
}

function getFichesWithServices(db: DatabaseService, ficheIds: number[]) {
  return db.db
    .select({
      ficheId: ficheActionServiceTagTable.ficheId,
      serviceTagIds: sql`array_remove(array_agg(${ficheActionServiceTagTable.serviceTagId}), NULL)`,
    })
    .from(ficheActionServiceTagTable)
    .where(inArray(ficheActionServiceTagTable.ficheId, ficheIds))
    .groupBy(ficheActionServiceTagTable.ficheId);
}

describe('BulkEditRouter', () => {
  let app: INestApplication;
  let router: TrpcRouter;
  let testUser: AuthenticatedUser;
  let noAccessUser: AuthenticatedUser;
  let db: DatabaseService;

  beforeAll(async () => {
    app = await getTestApp();
    router = await getTestRouter(app);
    db = await getTestDatabase(app);

    const testUserResult = await addTestUser(db, {
      collectiviteId: COLLECTIVITE_ID,
      role: CollectiviteRole.ADMIN,
    });
    testUser = getAuthUserFromUserCredentials(testUserResult.user);

    const noAccessResult = await addTestUser(db);
    noAccessUser = getAuthUserFromUserCredentials(noAccessResult.user);
  });

  afterAll(async () => {
    await app.close();
  });

  test('authenticated, bulk edit `statut`', async () => {
    const caller = router.createCaller({ user: testUser });
    const ficheIds = await generateFicheIds(caller);
    const input1: Input = {
      collectiviteId: COLLECTIVITE_ID,
      ficheIds,
      statut: StatutEnum.EN_RETARD,
    };

    const result = await caller.plans.fiches.bulkEdit(input1);

    expect(result).toBeUndefined();

    // Verify that all fiches have been updated
    const fiches1 = await fetchFiches(db, ficheIds);
    for (const fiche of fiches1) {
      expect(fiche.statut).toBe(input1.statut);
    }

    // Change again the statut value
    const input2: Input = {
      collectiviteId: COLLECTIVITE_ID,
      ficheIds,
      statut: null,
    };

    await caller.plans.fiches.bulkEdit(input2);

    // Verify that all fiches have been updated
    const fiches2 = await fetchFiches(db, ficheIds);
    for (const fiche of fiches2) {
      expect(fiche.statut).toBe(input2.statut);
    }
  });

  test('bulk edit `statut` applique la règle jauge et statut à chaque fiche', async () => {
    const caller = router.createCaller({ user: testUser });
    const insertFiche = async (
      fiche: Pick<typeof ficheActionTable.$inferInsert, 'statut' | 'jauge'>
    ) => {
      const [{ id }] = await db.db
        .insert(ficheActionTable)
        .values({ collectiviteId: COLLECTIVITE_ID, titre: 'Action', ...fiche })
        .returning({ id: ficheActionTable.id });
      return id;
    };

    const enCoursId = await insertFiche({
      statut: StatutEnum.EN_COURS,
      jauge: 60,
    });
    const realiseId = await insertFiche({
      statut: StatutEnum.REALISE,
      jauge: 100,
    });
    const aVenirId = await insertFiche({
      statut: StatutEnum.A_VENIR,
      jauge: 0,
    });
    const ficheIds = [enCoursId, realiseId, aVenirId];
    onTestFinished(async () => {
      await db.db
        .delete(ficheActionTable)
        .where(inArray(ficheActionTable.id, ficheIds));
    });

    const getFiches = async () =>
      Object.fromEntries(
        (await fetchFiches(db, ficheIds)).map((fiche) => [
          fiche.id,
          { statut: fiche.statut, jauge: fiche.jauge },
        ])
      );

    await caller.plans.fiches.bulkEdit({
      collectiviteId: COLLECTIVITE_ID,
      ficheIds,
      statut: StatutEnum.REALISE,
    });
    expect(await getFiches()).toEqual({
      [enCoursId]: { statut: StatutEnum.REALISE, jauge: 100 },
      [realiseId]: { statut: StatutEnum.REALISE, jauge: 100 },
      [aVenirId]: { statut: StatutEnum.REALISE, jauge: 100 },
    });

    await caller.plans.fiches.bulkEdit({
      collectiviteId: COLLECTIVITE_ID,
      ficheIds: [enCoursId, realiseId],
      statut: StatutEnum.EN_RETARD,
    });
    expect(await getFiches()).toMatchObject({
      [enCoursId]: { statut: StatutEnum.EN_RETARD, jauge: 95 },
      [realiseId]: { statut: StatutEnum.EN_RETARD, jauge: 95 },
    });

    await caller.plans.fiches.bulkEdit({
      collectiviteId: COLLECTIVITE_ID,
      ficheIds: [enCoursId, realiseId],
      statut: StatutEnum.A_VENIR,
    });
    expect(await getFiches()).toMatchObject({
      [enCoursId]: { statut: StatutEnum.A_VENIR, jauge: 0 },
      [realiseId]: { statut: StatutEnum.A_VENIR, jauge: 0 },
    });
  });

  test('authenticated, bulk edit `personnePilotes`', async () => {
    const caller = router.createCaller({ user: testUser });
    const ficheIds = await generateFicheIds(caller);
    const input: Input = {
      collectiviteId: COLLECTIVITE_ID,
      ficheIds,
      pilotes: {
        add: [{ tagId: 1 }, { userId: testUser.id }],
      },
    } satisfies Input;

    const result = await caller.plans.fiches.bulkEdit(input);
    expect(result).toBeUndefined();

    // Verify that all fiches have been updated with tags and users
    const fiches = await getFichesWithPilotes(db, ficheIds);

    for (const fiche of fiches) {
      expect(fiche.tagIds).toContain(input.pilotes?.add?.[0]?.tagId);
      expect(fiche.userIds).toContain(input.pilotes?.add?.[1]?.userId);
    }

    // Add again the same pilotes to check there is no conflict error
    await caller.plans.fiches.bulkEdit(input);
    expect(result).toBeUndefined();

    // Remove one pilote and add another one
    const input2: Input = {
      collectiviteId: COLLECTIVITE_ID,
      ficheIds,
      pilotes: {
        add: [{ tagId: 3 }],
        remove: [
          { tagId: input.pilotes?.add?.[0]?.tagId },
          { userId: testUser.id },
        ],
      },
    };

    await caller.plans.fiches.bulkEdit(input2);
    expect(result).toBeUndefined();

    // Verify that all fiches have been updated with tags and users
    const updatedFiches = await getFichesWithPilotes(db, ficheIds);

    for (const fiche of updatedFiches) {
      expect(fiche.tagIds).toContain(input2.pilotes?.add?.[0]?.tagId);

      expect(fiche.userIds).not.toContain(input.pilotes?.add?.[1]?.userId);
      expect(fiche.tagIds).not.toContain(input2.pilotes?.remove?.[0]?.tagId);
    }

    // Delete inserted or existing pilotes after test
    onTestFinished(async () => {
      await db.db
        .delete(ficheActionPiloteTable)
        .where(inArray(ficheActionPiloteTable.ficheId, ficheIds));
      // Recreate pilotes from test data
      await db.db
        .insert(ficheActionPiloteTable)
        .values([
          { ficheId: 1, userId: null, tagId: 1, createdBy: testUser.id },
          {
            ficheId: 1,
            userId: testUser.id,
            tagId: null,
            createdBy: testUser.id,
          },
          { ficheId: 2, userId: null, tagId: 1, createdBy: testUser.id },
          { ficheId: 3, userId: null, tagId: 3, createdBy: testUser.id },
          { ficheId: 4, userId: null, tagId: 3, createdBy: testUser.id },
        ])
        .onConflictDoNothing();
    });
  });

  test('authenticated, bulk edit `libreTags`', async () => {
    const caller = router.createCaller({ user: testUser });
    const ficheIds = await generateFicheIds(caller);
    function createLibreTagIds() {
      return db.db
        .insert(libreTagTable)
        .values([
          {
            collectiviteId: COLLECTIVITE_ID,
            nom: 'tag-1',
          },
          {
            collectiviteId: COLLECTIVITE_ID,
            nom: 'tag-2',
          },
        ])
        .returning()
        .then((tags) => tags.map((tag) => tag.id));
    }

    const tagIds = await createLibreTagIds();

    const input: Input = {
      collectiviteId: COLLECTIVITE_ID,
      ficheIds,
      libreTags: {
        add: [{ id: tagIds[0] }],
      },
    };

    const result = await caller.plans.fiches.bulkEdit(input);
    expect(result).toBeUndefined();

    // Verify that all fiches have been updated with libreTags
    const fiches = await getFichesWithLibreTags(db, ficheIds);

    for (const fiche of fiches) {
      expect(fiche.libreTagIds).toContain(input.libreTags?.add?.[0]?.id);
    }

    // Add again the same libreTags to check there is no conflict error
    await caller.plans.fiches.bulkEdit(input);
    expect(result).toBeUndefined();

    // Remove one pilote and add another one
    const input2: Input = {
      collectiviteId: COLLECTIVITE_ID,
      ficheIds,
      libreTags: {
        add: [{ id: tagIds[1] }],
        remove: [{ id: input.libreTags?.add?.[0]?.id ?? 0 }],
      },
    };

    await caller.plans.fiches.bulkEdit(input2);
    expect(result).toBeUndefined();

    // Verify that all fiches have been updated with libreTags
    const updatedFiches = await getFichesWithLibreTags(db, ficheIds);

    for (const fiche of updatedFiches) {
      expect(fiche.libreTagIds).toContain(input2.libreTags?.add?.[0]?.id);
      expect(fiche.libreTagIds).not.toContain(input.libreTags?.add?.[0]?.id);
    }

    // Delete inserted or existing pilotes after test
    onTestFinished(async () => {
      await db.db
        .delete(ficheActionLibreTagTable)
        .where(inArray(ficheActionLibreTagTable.ficheId, ficheIds));

      await db.db
        .delete(libreTagTable)
        .where(inArray(libreTagTable.id, tagIds));
    });
  });

  test('authenticated, bulk edit `priorite`', async () => {
    const caller = router.createCaller({ user: testUser });
    const ficheIds = await generateFicheIds(caller);
    const input1: Input = {
      collectiviteId: COLLECTIVITE_ID,
      ficheIds,
      priorite: PrioriteEnum.ÉLEVÉ,
    };

    const result = await caller.plans.fiches.bulkEdit(input1);
    expect(result).toBeUndefined();

    // Verify that all fiches have been updated
    const fiches1 = await fetchFiches(db, ficheIds);
    for (const fiche of fiches1) {
      expect(fiche.priorite).toBe(input1.priorite);
    }

    // Change again the statut value
    const input2: Input = {
      collectiviteId: COLLECTIVITE_ID,
      ficheIds,
      priorite: null,
    };

    await caller.plans.fiches.bulkEdit(input2);

    // Verify that all fiches have been updated
    const fiches2 = await fetchFiches(db, ficheIds);
    for (const fiche of fiches2) {
      expect(fiche.priorite).toBe(input2.priorite);
    }
  });

  test('authenticated, bulk edit `dateFin`', async () => {
    const caller = router.createCaller({ user: testUser });
    const ficheIds = await generateFicheIds(caller);
    const input1: Input = {
      collectiviteId: COLLECTIVITE_ID,
      ficheIds,
      dateFin: '2024-12-25',
    };

    const result = await caller.plans.fiches.bulkEdit(input1);
    expect(result).toBeUndefined();

    // Verify that all fiches have been updated
    const fiches1 = await fetchFiches(db, ficheIds);
    for (const fiche of fiches1) {
      expect(new Date(fiche.dateFin as string)).toEqual(
        new Date(input1.dateFin as string)
      );
    }

    // Change again the statut value
    const input2: Input = {
      collectiviteId: COLLECTIVITE_ID,
      ficheIds,
      dateFin: null,
    };

    await caller.plans.fiches.bulkEdit(input2);

    // Verify that all fiches have been updated
    const fiches2 = await fetchFiches(db, ficheIds);
    for (const fiche of fiches2) {
      expect(fiche.dateFin).toBe(input2.dateFin);
    }
  });

  test('authenticated, bulk edit `ameliorationContinue`', async () => {
    const caller = router.createCaller({ user: testUser });
    const ficheIds = await generateFicheIds(caller);
    const input1: Input = {
      collectiviteId: COLLECTIVITE_ID,
      ficheIds,
      ameliorationContinue: true,
    };

    const result = await caller.plans.fiches.bulkEdit(input1);
    expect(result).toBeUndefined();

    // Verify that all fiches have been updated
    const fiches1 = await fetchFiches(db, ficheIds);
    for (const fiche of fiches1) {
      expect(fiche.ameliorationContinue).toBe(input1.ameliorationContinue);
    }

    // Change again the statut value
    const input2: Input = {
      collectiviteId: COLLECTIVITE_ID,
      ficheIds,
      ameliorationContinue: null,
    };

    await caller.plans.fiches.bulkEdit(input2);

    // Verify that all fiches have been updated
    const fiches2 = await fetchFiches(db, ficheIds);
    for (const fiche of fiches2) {
      expect(fiche.ameliorationContinue).toBe(input2.ameliorationContinue);
    }
  });

  test('authenticated, bulk edit `referents` (élus référents)', async () => {
    const caller = router.createCaller({ user: testUser });
    const ficheIds = await generateFicheIds(caller);
    const input: Input = {
      collectiviteId: COLLECTIVITE_ID,
      ficheIds,
      referents: {
        add: [{ tagId: 1 }, { userId: testUser.id }],
      },
    } satisfies Input;

    const result = await caller.plans.fiches.bulkEdit(input);
    expect(result).toBeUndefined();

    // Verify that all fiches have been updated with referents
    const fiches = await getFichesWithReferents(db, ficheIds);

    for (const fiche of fiches) {
      expect(fiche.tagIds).toContain(input.referents?.add?.[0]?.tagId);
      expect(fiche.userIds).toContain(input.referents?.add?.[1]?.userId);
    }

    // Add again the same referents to check there is no conflict error
    await caller.plans.fiches.bulkEdit(input);
    expect(result).toBeUndefined();

    // Remove one referent and add another one
    const input2: Input = {
      collectiviteId: COLLECTIVITE_ID,
      ficheIds,
      referents: {
        add: [{ tagId: 3 }],
        remove: [
          { tagId: input.referents?.add?.[0]?.tagId },
          { userId: testUser.id },
        ],
      },
    };

    await caller.plans.fiches.bulkEdit(input2);
    expect(result).toBeUndefined();

    // Verify that all fiches have been updated with referents
    const updatedFiches = await getFichesWithReferents(db, ficheIds);

    for (const fiche of updatedFiches) {
      expect(fiche.tagIds).toContain(input2.referents?.add?.[0]?.tagId);
      expect(fiche.userIds).not.toContain(input.referents?.add?.[1]?.userId);
      expect(fiche.tagIds).not.toContain(input2.referents?.remove?.[0]?.tagId);
    }

    // Delete inserted or existing referents after test
    onTestFinished(async () => {
      await db.db
        .delete(ficheActionReferentTable)
        .where(inArray(ficheActionReferentTable.ficheId, ficheIds));
    });
  });

  test('authenticated, bulk edit `services` (directions pilotes)', async () => {
    const caller = router.createCaller({ user: testUser });
    const ficheIds = await generateFicheIds(caller);

    // Use existing service_tag ids (1 and 2 should exist in test data)
    const input: Input = {
      collectiviteId: COLLECTIVITE_ID,
      ficheIds,
      services: {
        add: [{ id: 1 }],
      },
    } satisfies Input;

    const result = await caller.plans.fiches.bulkEdit(input);
    expect(result).toBeUndefined();

    // Verify that all fiches have been updated with services
    const fiches = await getFichesWithServices(db, ficheIds);

    for (const fiche of fiches) {
      expect(fiche.serviceTagIds).toContain(input.services?.add?.[0]?.id);
    }

    // Add again the same services to check there is no conflict error
    await caller.plans.fiches.bulkEdit(input);
    expect(result).toBeUndefined();

    // Remove one service and add another one
    const input2: Input = {
      collectiviteId: COLLECTIVITE_ID,
      ficheIds,
      services: {
        add: [{ id: 2 }],
        remove: [{ id: input.services?.add?.[0]?.id ?? 0 }],
      },
    };

    await caller.plans.fiches.bulkEdit(input2);
    expect(result).toBeUndefined();

    // Verify that all fiches have been updated with services
    const updatedFiches = await getFichesWithServices(db, ficheIds);

    for (const fiche of updatedFiches) {
      expect(fiche.serviceTagIds).toContain(input2.services?.add?.[0]?.id);
      expect(fiche.serviceTagIds).not.toContain(input.services?.add?.[0]?.id);
    }

    // Delete inserted or existing services after test
    onTestFinished(async () => {
      await db.db
        .delete(ficheActionServiceTagTable)
        .where(inArray(ficheActionServiceTagTable.ficheId, ficheIds));
    });
  });

  test('bulk editing a shared fiche from the recipient collectivité preserves its owner', async () => {
    const owner = await addTestCollectiviteAndUser(db, {
      user: { role: CollectiviteRole.ADMIN },
    });
    const recipient = await addTestCollectiviteAndUser(db, {
      user: { role: CollectiviteRole.EDITION },
    });
    const ownerCaller = router.createCaller({
      user: getAuthUserFromUserCredentials(owner.user),
    });
    const recipientCaller = router.createCaller({
      user: getAuthUserFromUserCredentials(recipient.user),
    });
    const ficheId = await createFiche({
      caller: ownerCaller,
      ficheInput: { collectiviteId: owner.collectivite.id },
    });
    await ownerCaller.plans.fiches.update({
      ficheId,
      ficheFields: {
        restreint: true,
        sharedWithCollectivites: [{ id: recipient.collectivite.id }],
      },
      isNotificationEnabled: false,
    });

    await recipientCaller.plans.fiches.bulkEdit({
      collectiviteId: recipient.collectivite.id,
      ficheIds: [ficheId],
      statut: StatutEnum.EN_RETARD,
    });

    const [fiche] = await fetchFiches(db, [ficheId]);
    expect(fiche).toMatchObject({
      collectiviteId: owner.collectivite.id,
      statut: StatutEnum.EN_RETARD,
    });
  });

  test('bulk editing a selection with an unreadable fiche rejects the whole batch', async () => {
    const owner = await addTestCollectiviteAndUser(db, {
      user: { role: CollectiviteRole.ADMIN },
    });
    const recipient = await addTestCollectiviteAndUser(db, {
      user: { role: CollectiviteRole.EDITION },
    });
    const ownerCaller = router.createCaller({
      user: getAuthUserFromUserCredentials(owner.user),
    });
    const recipientCaller = router.createCaller({
      user: getAuthUserFromUserCredentials(recipient.user),
    });
    const sharedFicheId = await createFiche({
      caller: ownerCaller,
      ficheInput: { collectiviteId: owner.collectivite.id },
    });
    await ownerCaller.plans.fiches.update({
      ficheId: sharedFicheId,
      ficheFields: {
        sharedWithCollectivites: [{ id: recipient.collectivite.id }],
      },
      isNotificationEnabled: false,
    });
    const hiddenFicheId = await createFiche({
      caller: ownerCaller,
      ficheInput: { collectiviteId: owner.collectivite.id, restreint: true },
    });

    await expect(() =>
      recipientCaller.plans.fiches.bulkEdit({
        collectiviteId: recipient.collectivite.id,
        ficheIds: [sharedFicheId, hiddenFicheId],
        statut: StatutEnum.EN_RETARD,
      })
    ).rejects.toThrowError(/droits insuffisants/i);

    const fiches = await fetchFiches(db, [sharedFicheId, hiddenFicheId]);
    expect(fiches.map((f) => f.statut)).not.toContain(StatutEnum.EN_RETARD);
  });

  test('bulk editing a readable but non-editable shared fiche rejects the batch', async () => {
    const owner = await addTestCollectiviteAndUser(db, {
      user: { role: CollectiviteRole.ADMIN },
    });
    const recipient = await addTestCollectiviteAndUser(db, {
      user: { role: CollectiviteRole.LECTURE },
    });
    const ownerCaller = router.createCaller({
      user: getAuthUserFromUserCredentials(owner.user),
    });
    const recipientCaller = router.createCaller({
      user: getAuthUserFromUserCredentials(recipient.user),
    });
    const ficheId = await createFiche({
      caller: ownerCaller,
      ficheInput: { collectiviteId: owner.collectivite.id },
    });
    await ownerCaller.plans.fiches.update({
      ficheId,
      ficheFields: {
        restreint: true,
        sharedWithCollectivites: [{ id: recipient.collectivite.id }],
      },
      isNotificationEnabled: false,
    });

    // The recipient can read the fiche, so it reaches the sharing check.
    const { data: readable } = await recipientCaller.plans.fiches.listFiches({
      collectiviteId: recipient.collectivite.id,
      filters: { ficheIds: [ficheId] },
    });
    expect(readable.map((f) => f.id)).toEqual([ficheId]);

    await expect(() =>
      recipientCaller.plans.fiches.bulkEdit({
        collectiviteId: recipient.collectivite.id,
        ficheIds: [ficheId],
        statut: StatutEnum.EN_RETARD,
        sharedWithCollectivites: {
          remove: [{ id: recipient.collectivite.id }],
        },
      })
    ).rejects.toThrowError(/droits insuffisants/i);

    const fiche = await ownerCaller.plans.fiches.get({ id: ficheId });
    expect(fiche.statut).not.toBe(StatutEnum.EN_RETARD);
    expect(fiche.sharedWithCollectivites?.map((c) => c.id)).toEqual([
      recipient.collectivite.id,
    ]);
  });

  test('authenticated, without access to some fiches', async () => {
    const callerTestUser = router.createCaller({ user: testUser });

    const callerYuluDudu = router.createCaller({ user: noAccessUser });

    const ficheIds = await generateFicheIds(callerTestUser);

    const input: Input = {
      collectiviteId: COLLECTIVITE_ID,
      ficheIds,
      statut: StatutEnum.EN_RETARD,
    };

    await expect(() =>
      callerYuluDudu.plans.fiches.bulkEdit(input)
    ).rejects.toThrowError(/droits insuffisants/i);
  });

  test('authenticated, with limited edition access', async () => {
    const caller = router.createCaller({ user: testUser });
    const ficheIds = await generateFicheIds(caller);
    const { user, cleanup } = await addTestUser(db, {
      collectiviteId: COLLECTIVITE_ID,
      role: CollectiviteRole.EDITION_FICHES_INDICATEURS,
    });
    onTestFinished(async () => {
      await cleanup();
    });
    const limitedEditionUser = getAuthUserFromUserCredentials(user);
    const limitedEditionCaller = router.createCaller({
      user: limitedEditionUser,
    });

    const input: Input = {
      collectiviteId: COLLECTIVITE_ID,
      ficheIds,
      statut: StatutEnum.EN_RETARD,
    };

    await expect(() =>
      limitedEditionCaller.plans.fiches.bulkEdit(input)
    ).rejects.toThrowError(/droits insuffisants/i);
  });

  test('not authenticated', async () => {
    const callerTestUser = router.createCaller({ user: testUser });
    const ficheIds = await generateFicheIds(callerTestUser);

    const callerNull = router.createCaller({ user: null });

    const input: Input = {
      collectiviteId: COLLECTIVITE_ID,
      ficheIds,
      statut: StatutEnum.EN_RETARD,
    };

    await expect(() =>
      callerNull.plans.fiches.bulkEdit(input)
    ).rejects.toThrowError(/not authenticated/i);
  });
});
