import { INestApplication } from '@nestjs/common';
import { render } from '@react-email/components';
import { CollectivitePreferencesRepository } from '@tet/backend/collectivites/collectivite-preferences/collectivite-preferences.repository';
import { addTestCollectiviteAndUser } from '@tet/backend/collectivites/collectivites/collectivites.test-fixture';
import {
  getAuthUserFromUserCredentials,
  getDisposableTestApp,
  getTestDatabase,
} from '@tet/backend/test';
import { AuthenticatedUser } from '@tet/backend/users/models/auth.models';
import { UserPreferencesService } from '@tet/backend/users/preferences/user-preferences.service';
import {
  addTestUser,
  setUserCollectiviteRole,
} from '@tet/backend/users/users/users.test-fixture';
import { DatabaseService } from '@tet/backend/utils/database/database.service';
import { NotificationContentGenerator } from '@tet/backend/utils/notifications/models/notification-template.dto';
import { notificationTable } from '@tet/backend/utils/notifications/models/notification.table';
import { NotificationsService } from '@tet/backend/utils/notifications/notifications.service';
import { TrpcRouter } from '@tet/backend/utils/trpc/trpc.router';
import { Collectivite, collectiviteTypeEnum } from '@tet/domain/collectivites';
import { CollectiviteRole } from '@tet/domain/users';
import { NotificationStatusEnum, NotifiedOnEnum } from '@tet/domain/utils';
import { eq, inArray, sql } from 'drizzle-orm';
import assert from 'node:assert';
import { describe, expect, test, vi } from 'vitest';
import { createFiche } from '../fiches.test-fixture';
import { ficheActionPiloteTable } from '../shared/models/fiche-action-pilote.table';

describe("Notifications envoyées lors de la mise à jour d'une fiche action", () => {
  let app: INestApplication;
  let databaseService: DatabaseService;
  let router: TrpcRouter;
  let collectivite: Collectivite;
  let editorUser: AuthenticatedUser;
  let generateNotificationContent: NotificationContentGenerator;
  let userPreferencesService: UserPreferencesService;

  const testUsers: Array<{ userId: string; cleanup: () => Promise<void> }> = [];
  const testFicheIds: number[] = [];

  beforeAll(async () => {
    // Exerce le callback enregistré au démarrage, comme lors de l'envoi.
    const registerGenerator = vi.spyOn(
      NotificationsService.prototype,
      'registerContentGenerator'
    );
    try {
      app = await getDisposableTestApp({});
      const generator = registerGenerator.mock.calls.find(
        ([notifiedOn]) => notifiedOn === NotifiedOnEnum.UPDATE_FICHE_PILOTE
      )?.[1];
      if (!generator) {
        throw new Error('Générateur de notification pilote non enregistré');
      }
      generateNotificationContent = generator;
    } finally {
      registerGenerator.mockRestore();
    }
    databaseService = await getTestDatabase(app);
    router = await app.get(TrpcRouter);
    userPreferencesService = app.get(UserPreferencesService);

    const testCollectiviteAndUserResult = await addTestCollectiviteAndUser(
      databaseService,
      {
        user: {
          role: CollectiviteRole.EDITION,
        },
      }
    );

    collectivite = testCollectiviteAndUserResult.collectivite;
    editorUser = getAuthUserFromUserCredentials(
      testCollectiviteAndUserResult.user
    );
  });

  afterAll(async () => {
    await app.close();
  });

  afterEach(async () => {
    // Nettoyer les notifications associées aux utilisateurs de test
    for (const user of testUsers) {
      await databaseService.db
        .delete(notificationTable)
        .where(eq(notificationTable.sendTo, user.userId));
    }

    // Nettoyer les pilotes de test
    if (testFicheIds.length > 0) {
      await databaseService.db
        .delete(ficheActionPiloteTable)
        .where(inArray(ficheActionPiloteTable.ficheId, testFicheIds));
    }

    // Nettoyer les utilisateurs de test
    for (const user of testUsers) {
      await user.cleanup();
    }

    testUsers.length = 0;
    testFicheIds.length = 0;
  });

  /**
   * Crée un utilisateur de test avec un email
   */
  async function createTestUser() {
    const { cleanup, user } = await addTestUser(databaseService, {
      collectiviteId: collectivite.id,
    });

    testUsers.push({ userId: user.id, cleanup });
    return user;
  }

  /**
   * Vérifie les notifications dans la base pour une fiche
   */
  async function getNotificationsForFiche(ficheId: number) {
    return await databaseService.db
      .select()
      .from(notificationTable)
      .where(
        sql`${notificationTable.notificationData}->'ficheIds' @> '${sql.raw(
          JSON.stringify([ficheId])
        )}'::jsonb`
      );
  }

  /**
   * Vérifie les notifications dans la base pour un utilisateur
   */
  async function getNotificationsForUser(userId: string) {
    return await databaseService.db
      .select()
      .from(notificationTable)
      .where(eq(notificationTable.sendTo, userId));
  }

  test('insère des notifications pour les nouveaux pilotes', async () => {
    const caller = router.createCaller({ user: editorUser });

    // crée des utilisateurs de test
    const user1 = await createTestUser();
    const user2 = await createTestUser();

    // crée une fiche
    const ficheId = await createFiche({
      caller,
      ficheInput: { collectiviteId: collectivite.id },
    });
    testFicheIds.push(ficheId);

    // ajoute des pilotes à la fiche
    await caller.plans.fiches.update({
      ficheId,
      ficheFields: {
        pilotes: [{ userId: user1.id }, { userId: user2.id }],
      },
      isNotificationEnabled: true,
    });

    // vérifie que les notifications ont été créées automatiquement par update-fiche
    const notifications = await getNotificationsForFiche(ficheId);
    expect(notifications).toHaveLength(2);
    expect(notifications).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          entityId: null,
          status: NotificationStatusEnum.PENDING,
          sendTo: user1.id,
          sentAt: null,
          sentToEmail: null,
          errorMessage: null,
          createdBy: editorUser.id,
          createdAt: expect.any(String),
          notifiedOn: NotifiedOnEnum.UPDATE_FICHE_PILOTE,
          notificationData: { ficheIds: [ficheId], piloteId: user1.id },
        }),
        expect.objectContaining({
          entityId: null,
          status: NotificationStatusEnum.PENDING,
          sendTo: user2.id,
          sentAt: null,
          sentToEmail: null,
          errorMessage: null,
          createdBy: editorUser.id,
          createdAt: expect.any(String),
          notifiedOn: NotifiedOnEnum.UPDATE_FICHE_PILOTE,
          notificationData: { ficheIds: [ficheId], piloteId: user2.id },
        }),
      ])
    );
  });

  test('ne crée pas de doublons si les notifications existent déjà', async () => {
    const caller = router.createCaller({ user: editorUser });

    const user1 = await createTestUser();
    const user2 = await createTestUser();

    // crée une fiche et attache des pilotes
    const ficheId = await createFiche({
      caller,
      ficheInput: { collectiviteId: collectivite.id },
    });
    testFicheIds.push(ficheId);
    await caller.plans.fiches.update({
      ficheId,
      ficheFields: {
        pilotes: [{ userId: user1.id }, { userId: user2.id }],
      },
      isNotificationEnabled: true,
    });

    // vérifie que les notifications ont été créées automatiquement par plans.fiches.update
    const notifications = await getNotificationsForFiche(ficheId);
    expect(notifications).toHaveLength(2);

    // Deuxième appel avec la même fiche - ne doit pas créer de doublons
    await caller.plans.fiches.update({
      ficheId,
      ficheFields: {
        pilotes: [{ userId: user1.id }, { userId: user2.id }],
      },
      isNotificationEnabled: true,
    });

    // vérifie qu'il n'y a toujours que 2 notifications
    const notifications2 = await getNotificationsForFiche(ficheId);
    expect(notifications2).toHaveLength(2);
    expect(notifications2).toEqual(notifications);
  });

  test('supprime les notifications pending pour les pilotes qui ne sont plus assignés', async () => {
    const caller = router.createCaller({ user: editorUser });

    const user1 = await createTestUser();
    const user2 = await createTestUser();
    const user3 = await createTestUser();

    const ficheId = await createFiche({
      caller,
      ficheInput: { collectiviteId: collectivite.id },
    });
    testFicheIds.push(ficheId);

    // ajoute user1 et user2 comme pilotes
    await caller.plans.fiches.update({
      ficheId,
      ficheFields: {
        pilotes: [{ userId: user1.id }, { userId: user2.id }],
      },
      isNotificationEnabled: true,
    });

    // vérifie que les notifications existent
    let notifications = await getNotificationsForFiche(ficheId);
    expect(notifications).toHaveLength(2);

    // ajoute manuellement une notification pour user3 (qui ne sera plus assigné)
    await databaseService.db.insert(notificationTable).values({
      sendTo: user3.id,
      // Sans le délai des autres pilotes, un worker de test peut déjà l'envoyer.
      sendAfter: notifications[0].sendAfter,
      status: NotificationStatusEnum.PENDING,
      notifiedOn: NotifiedOnEnum.UPDATE_FICHE_PILOTE,
      notificationData: { ficheIds: [ficheId], piloteId: user3.id },
    });

    // retire user2 et user3, garde seulement user1
    await caller.plans.fiches.update({
      ficheId,
      ficheFields: {
        pilotes: [{ userId: user1.id }],
      },
      isNotificationEnabled: true,
    });

    // vérifie que les notifications pour user2 et user3 ont été supprimées
    notifications = await getNotificationsForFiche(ficheId);
    expect(notifications).toHaveLength(1);
    expect(notifications[0].sendTo).toBe(user1.id);
  });

  test('supprime toutes les notifications pending si plus aucun pilote affecté', async () => {
    const caller = router.createCaller({ user: editorUser });

    const user1 = await createTestUser();
    const user2 = await createTestUser();

    const ficheId = await createFiche({
      caller,
      ficheInput: { collectiviteId: collectivite.id },
    });
    testFicheIds.push(ficheId);

    // ajoute des pilotes
    await caller.plans.fiches.update({
      ficheId,
      ficheFields: {
        pilotes: [{ userId: user1.id }, { userId: user2.id }],
      },
      isNotificationEnabled: true,
    });

    // vérifie que les notifications existent
    let notifications = await getNotificationsForFiche(ficheId);
    expect(notifications).toHaveLength(2);

    // retire tous les pilotes
    await caller.plans.fiches.update({
      ficheId,
      ficheFields: {
        pilotes: [],
      },
      isNotificationEnabled: true,
    });

    // vérifie que toutes les notifications ont été supprimées
    notifications = await getNotificationsForFiche(ficheId);
    expect(notifications).toHaveLength(0);
  });

  test('gère correctement l’ajout de nouveaux pilotes après suppression', async () => {
    const caller = router.createCaller({ user: editorUser });

    const user1 = await createTestUser();
    const user2 = await createTestUser();
    const user3 = await createTestUser();

    const ficheId = await createFiche({
      caller,
      ficheInput: { collectiviteId: collectivite.id },
    });
    testFicheIds.push(ficheId);

    // ajoute user1 comme pilote
    await caller.plans.fiches.update({
      ficheId,
      ficheFields: {
        pilotes: [{ userId: user1.id }],
      },
      isNotificationEnabled: true,
    });

    // retire user1 et ajoute user2 et user3
    await caller.plans.fiches.update({
      ficheId,
      ficheFields: {
        pilotes: [{ userId: user2.id }, { userId: user3.id }],
      },
      isNotificationEnabled: true,
    });

    // vérifie que les notifications pour user2 et user3 ont été créées
    const notifications = await getNotificationsForFiche(ficheId);
    expect(notifications).toHaveLength(2);
    expect(notifications.map((n) => n.sendTo).sort()).toEqual(
      [user2.id, user3.id].sort()
    );
  });

  test('met à jour une notification existante au lieu d’en créer une nouvelle', async () => {
    const caller = router.createCaller({ user: editorUser });

    const user1 = await createTestUser();

    // crée deux fiches
    const ficheId1 = await createFiche({
      caller,
      ficheInput: { collectiviteId: collectivite.id },
    });
    testFicheIds.push(ficheId1);

    const ficheId2 = await createFiche({
      caller,
      ficheInput: { collectiviteId: collectivite.id },
    });
    testFicheIds.push(ficheId2);

    // assigne user1 à fiche1
    await caller.plans.fiches.update({
      ficheId: ficheId1,
      ficheFields: {
        pilotes: [{ userId: user1.id }],
      },
      isNotificationEnabled: true,
    });

    // vérifie qu'une notification existe pour user1 avec fiche1
    let notifications = await getNotificationsForUser(user1.id);
    expect(notifications).toHaveLength(1);
    expect(notifications[0].notificationData).toEqual({
      ficheIds: [ficheId1],
      piloteId: user1.id,
    });
    expect(notifications[0].entityId).toBeNull();

    // assigne user1 à fiche2
    await caller.plans.fiches.update({
      ficheId: ficheId2,
      ficheFields: {
        pilotes: [{ userId: user1.id }],
      },
      isNotificationEnabled: true,
    });

    // vérifie qu'une seule notification existe toujours pour user1 avec les deux fiches
    notifications = await getNotificationsForUser(user1.id);
    expect(notifications).toHaveLength(1);
    expect(notifications[0].notificationData).toEqual({
      ficheIds: expect.arrayContaining([ficheId1, ficheId2]),
      piloteId: user1.id,
    });
    expect(notifications[0].entityId).toBeNull();
  });

  test("un pilote commun ne reçoit que les fiches autorisées, même si la préférence change après l'assignation", async ({
    onTestFinished,
  }) => {
    const pilote = await createTestUser();
    const demo = await addTestCollectiviteAndUser(databaseService, {
      collectivite: { type: collectiviteTypeEnum.TEST },
      user: { role: CollectiviteRole.EDITION },
    });
    onTestFinished(demo.cleanup);
    await setUserCollectiviteRole(databaseService, {
      collectiviteId: demo.collectivite.id,
      userId: pilote.id,
      role: CollectiviteRole.EDITION,
    });
    const assigner = async (
      user: AuthenticatedUser,
      collectiviteId: number,
      titre: string
    ) => {
      const ficheId = await createFiche({
        caller: router.createCaller({ user }),
        ficheInput: { collectiviteId, titre, pilotes: [{ userId: pilote.id }] },
      });
      testFicheIds.push(ficheId);
      return ficheId;
    };
    const editorDemo = getAuthUserFromUserCredentials(demo.user);
    const demoId = await assigner(
      editorDemo,
      demo.collectivite.id,
      'Première démo'
    );
    const [demoOnly] = await getNotificationsForUser(pilote.id);
    const realId = await assigner(editorUser, collectivite.id, 'Fiche réelle');
    const [avant] = await getNotificationsForUser(pilote.id);
    expect(avant.notificationData).toMatchObject({
      ficheIds: [demoId, realId],
    });
    await app
      .get(CollectivitePreferencesRepository)
      .updatePreferences(demo.collectivite.id, {
        notifications: { emailEnabled: false },
      });
    await assigner(editorDemo, demo.collectivite.id, 'Seconde démo');
    expect(await getNotificationsForUser(pilote.id)).toEqual([avant]);
    expect(await generateNotificationContent(demoOnly)).toEqual({
      success: true,
      data: null,
    });
    const result = await generateNotificationContent(avant);
    if (!result.success) throw new Error(result.error);
    assert(result.data);
    const html = await render(result.data.content);
    expect(html).toContain('Fiche réelle');
    expect(html).not.toContain('Première démo');
    expect(html).not.toContain(`${demo.user.prenom} ${demo.user.nom}`);
  });

  test('regroupe plusieurs fiches dans une seule notification', async () => {
    const caller = router.createCaller({ user: editorUser });

    const user1 = await createTestUser();

    // crée trois fiches
    const ficheId1 = await createFiche({
      caller,
      ficheInput: { collectiviteId: collectivite.id },
    });
    testFicheIds.push(ficheId1);

    const ficheId2 = await createFiche({
      caller,
      ficheInput: { collectiviteId: collectivite.id },
    });
    testFicheIds.push(ficheId2);

    const ficheId3 = await createFiche({
      caller,
      ficheInput: { collectiviteId: collectivite.id },
    });
    testFicheIds.push(ficheId3);

    // assigne user1 à fiche1 → notification créée
    await caller.plans.fiches.update({
      ficheId: ficheId1,
      ficheFields: {
        pilotes: [{ userId: user1.id }],
      },
      isNotificationEnabled: true,
    });

    let notifications = await getNotificationsForUser(user1.id);
    expect(notifications).toHaveLength(1);
    expect(notifications[0].notificationData).toEqual({
      ficheIds: [ficheId1],
      piloteId: user1.id,
    });

    // assigne user1 à fiche2 → notification mise à jour avec [fiche1, fiche2]
    await caller.plans.fiches.update({
      ficheId: ficheId2,
      ficheFields: {
        pilotes: [{ userId: user1.id }],
      },
      isNotificationEnabled: true,
    });

    notifications = await getNotificationsForUser(user1.id);
    expect(notifications).toHaveLength(1);
    expect(notifications[0].notificationData).toEqual({
      ficheIds: expect.arrayContaining([ficheId1, ficheId2]),
      piloteId: user1.id,
    });

    // assigne user1 à fiche3 → notification mise à jour avec [fiche1, fiche2, fiche3]
    await caller.plans.fiches.update({
      ficheId: ficheId3,
      ficheFields: {
        pilotes: [{ userId: user1.id }],
      },
      isNotificationEnabled: true,
    });

    notifications = await getNotificationsForUser(user1.id);
    expect(notifications).toHaveLength(1);
    expect(notifications[0].notificationData).toEqual({
      ficheIds: expect.arrayContaining([ficheId1, ficheId2, ficheId3]),
      piloteId: user1.id,
    });
  });

  test("l'édition groupée des fiches regroupe les notifications par pilote", async () => {
    const caller = router.createCaller({ user: editorUser });

    const user1 = await createTestUser();
    const user2 = await createTestUser();

    // crée trois fiches
    const ficheId1 = await createFiche({
      caller,
      ficheInput: { collectiviteId: collectivite.id },
    });
    testFicheIds.push(ficheId1);

    const ficheId2 = await createFiche({
      caller,
      ficheInput: { collectiviteId: collectivite.id },
    });
    testFicheIds.push(ficheId2);

    const ficheId3 = await createFiche({
      caller,
      ficheInput: { collectiviteId: collectivite.id },
    });
    testFicheIds.push(ficheId3);

    // assigne user1 à fiche1 et fiche2 en mode "bulk" et user2 à fiche3
    await caller.plans.fiches.bulkEdit({
      collectiviteId: collectivite.id,
      ficheIds: [ficheId1, ficheId2],
      pilotes: { add: [{ userId: user1.id }] },
      isNotificationEnabled: true,
    });

    await caller.plans.fiches.update({
      ficheId: ficheId3,
      ficheFields: {
        pilotes: [{ userId: user2.id }],
      },
      isNotificationEnabled: true,
    });

    // vérifie que user1 a une seule notification avec les deux fiches
    const notificationsUser1 = await getNotificationsForUser(user1.id);
    expect(notificationsUser1).toHaveLength(1);
    expect(notificationsUser1[0].notificationData).toEqual({
      ficheIds: expect.arrayContaining([ficheId1, ficheId2]),
      piloteId: user1.id,
    });

    // vérifie que user2 a une seule notification avec fiche3
    const notificationsUser2 = await getNotificationsForUser(user2.id);
    expect(notificationsUser2).toHaveLength(1);
    expect(notificationsUser2[0].notificationData).toEqual({
      ficheIds: [ficheId3],
      piloteId: user2.id,
    });
  });

  test("l'édition groupée des fiches ne crée pas de doublons des notifications", async () => {
    const caller = router.createCaller({ user: editorUser });

    const user1 = await createTestUser();

    // crée deux fiches
    const ficheId1 = await createFiche({
      caller,
      ficheInput: { collectiviteId: collectivite.id },
    });
    testFicheIds.push(ficheId1);

    const ficheId2 = await createFiche({
      caller,
      ficheInput: { collectiviteId: collectivite.id },
    });
    testFicheIds.push(ficheId2);

    // assigne user1 à fiche1 (crée une notification)
    await caller.plans.fiches.update({
      ficheId: ficheId1,
      ficheFields: {
        pilotes: [{ userId: user1.id }],
      },
      isNotificationEnabled: true,
    });

    // vérifie qu'une notification existe pour user1 avec fiche1
    let notifications = await getNotificationsForUser(user1.id);
    expect(notifications).toHaveLength(1);
    expect(notifications[0].notificationData).toEqual({
      ficheIds: [ficheId1],
      piloteId: user1.id,
    });

    // assigne user1 à fiche2 également
    await caller.plans.fiches.bulkEdit({
      collectiviteId: collectivite.id,
      ficheIds: [ficheId1, ficheId2],
      pilotes: { add: [{ userId: user1.id }] },
      isNotificationEnabled: true,
    });

    // vérifie qu'il n'y a toujours qu'une seule notification pour user1 avec les deux fiches
    notifications = await getNotificationsForUser(user1.id);
    expect(notifications).toHaveLength(1);
    expect(notifications[0].notificationData).toEqual({
      ficheIds: expect.arrayContaining([ficheId1, ficheId2]),
      piloteId: user1.id,
    });
  });

  test("l'édition groupée des fiches nettoie les notifications pour les pilotes retirés", async () => {
    const caller = router.createCaller({ user: editorUser });

    const user1 = await createTestUser();
    const user2 = await createTestUser();

    // crée deux fiches
    const ficheId1 = await createFiche({
      caller,
      ficheInput: { collectiviteId: collectivite.id },
    });
    testFicheIds.push(ficheId1);

    const ficheId2 = await createFiche({
      caller,
      ficheInput: { collectiviteId: collectivite.id },
    });
    testFicheIds.push(ficheId2);

    // assigne user1 et user2 à fiche1, user1 à fiche2
    await caller.plans.fiches.update({
      ficheId: ficheId1,
      ficheFields: {
        pilotes: [{ userId: user1.id }, { userId: user2.id }],
      },
      isNotificationEnabled: true,
    });

    await caller.plans.fiches.update({
      ficheId: ficheId2,
      ficheFields: {
        pilotes: [{ userId: user1.id }],
      },
      isNotificationEnabled: true,
    });

    // vérifie que les notifications existent
    let notificationsUser1 = await getNotificationsForUser(user1.id);
    let notificationsUser2 = await getNotificationsForUser(user2.id);
    expect(notificationsUser1).toHaveLength(1);
    expect(notificationsUser1[0].notificationData).toEqual({
      ficheIds: [ficheId1, ficheId2],
      piloteId: user1.id,
    });
    expect(notificationsUser2).toHaveLength(1);
    expect(notificationsUser2[0].notificationData).toEqual({
      ficheIds: [ficheId1],
      piloteId: user2.id,
    });

    // retire user1 de fiche1 et fiche2
    await caller.plans.fiches.bulkEdit({
      collectiviteId: collectivite.id,
      ficheIds: [ficheId1, ficheId2],
      pilotes: { remove: [{ userId: user1.id }] },
      isNotificationEnabled: true,
    });

    // vérifie que la notification pour user1 a été nettoyée
    notificationsUser1 = await getNotificationsForUser(user1.id);
    expect(notificationsUser1).toHaveLength(0);

    // vérifie que user2 a toujours sa notification avec fiche1
    notificationsUser2 = await getNotificationsForUser(user2.id);
    expect(notificationsUser2).toHaveLength(1);
    expect(notificationsUser2[0].notificationData).toEqual({
      ficheIds: expect.arrayContaining([ficheId1]),
      piloteId: user2.id,
    });
  });

  test('génère le contenu multi-fiches avec le bon template', async () => {
    const caller = router.createCaller({ user: editorUser });

    const user1 = await createTestUser();

    // crée deux fiches
    const ficheId1 = await createFiche({
      caller,
      ficheInput: {
        collectiviteId: collectivite.id,
        titre: 'Rénover les écoles',
      },
    });
    testFicheIds.push(ficheId1);

    const ficheId2 = await createFiche({
      caller,
      ficheInput: {
        collectiviteId: collectivite.id,
        titre: 'Développer les pistes cyclables',
      },
    });
    testFicheIds.push(ficheId2);

    // assigne user1 aux deux fiches
    await caller.plans.fiches.update({
      ficheId: ficheId1,
      ficheFields: {
        pilotes: [{ userId: user1.id }],
      },
      isNotificationEnabled: true,
    });

    await caller.plans.fiches.update({
      ficheId: ficheId2,
      ficheFields: {
        pilotes: [{ userId: user1.id }],
      },
      isNotificationEnabled: true,
    });

    // récupère la notification
    const notifications = await getNotificationsForUser(user1.id);
    expect(notifications).toHaveLength(1);
    const notification = notifications[0];

    // vérifie que le générateur de contenu génère le bon template
    const contentResult = await generateNotificationContent(notification);
    expect(contentResult.success).toBe(true);
    if (contentResult.success) {
      assert(contentResult.data);
      expect(contentResult.data.subject).toBe(
        'Vous avez été assigné(e) à plusieurs actions sur Territoires en Transitions'
      );
      expect(contentResult.data.sendToEmail).toBe(user1.email);
      const html = await render(contentResult.data.content);
      expect(html).toContain('Rénover les écoles');
      expect(html).toContain('Développer les pistes cyclables');
    }
  });

  describe('Incidence des préférences utilisateur', () => {
    test('filtre les actions lors de la génération du contenu si isNotifyPiloteActionEnabled est désactivé', async () => {
      const caller = router.createCaller({ user: editorUser });

      const user1 = await createTestUser();
      const user1Auth = getAuthUserFromUserCredentials(user1);

      // crée une fiche (action, pas de parentId) et assigne user1 comme pilote
      const ficheId = await createFiche({
        caller,
        ficheInput: { collectiviteId: collectivite.id },
      });
      testFicheIds.push(ficheId);

      await caller.plans.fiches.update({
        ficheId,
        ficheFields: {
          pilotes: [{ userId: user1.id }],
        },
        isNotificationEnabled: true,
      });

      // vérifie qu'une notification a été créée
      const notifications = await getNotificationsForUser(user1.id);
      expect(notifications).toHaveLength(1);

      // désactive les notifications pour les actions
      await userPreferencesService.updateUserPreferences(user1Auth, {
        utils: {
          notifications: {
            isNotifyPiloteActionEnabled: false,
            isNotifyPiloteSousActionEnabled: true,
          },
        },
      });

      // vérifie que le générateur de contenu retourne une erreur car toutes les fiches sont filtrées
      const contentResult = await generateNotificationContent(notifications[0]);
      expect(contentResult.success).toBe(false);
      if (!contentResult.success) {
        expect(contentResult.error).toContain(
          'Echec de préparation des données'
        );
      }
    });

    test('filtre les sous-actions lors de la génération du contenu si isNotifyPiloteSousActionEnabled est désactivé', async () => {
      const caller = router.createCaller({ user: editorUser });

      const user1 = await createTestUser();
      const user1Auth = getAuthUserFromUserCredentials(user1);

      // crée une fiche parente
      const parentFicheId = await createFiche({
        caller,
        ficheInput: { collectiviteId: collectivite.id },
      });
      testFicheIds.push(parentFicheId);

      // crée une sous-action (fiche avec parentId)
      const sousActionId = await createFiche({
        caller,
        ficheInput: { collectiviteId: collectivite.id },
      });
      testFicheIds.push(sousActionId);

      // définit la sous-action avec parentId
      await caller.plans.fiches.update({
        ficheId: sousActionId,
        ficheFields: {
          parentId: parentFicheId,
        },
        isNotificationEnabled: false, // pas de notification lors de la création du parentId
      });

      // assigne user1 comme pilote de la sous-action
      await caller.plans.fiches.update({
        ficheId: sousActionId,
        ficheFields: {
          pilotes: [{ userId: user1.id }],
        },
        isNotificationEnabled: true,
      });

      // vérifie qu'une notification a été créée
      const notifications = await getNotificationsForUser(user1.id);
      expect(notifications).toHaveLength(1);

      // désactive les notifications pour les sous-actions
      await userPreferencesService.updateUserPreferences(user1Auth, {
        utils: {
          notifications: {
            isNotifyPiloteActionEnabled: true,
            isNotifyPiloteSousActionEnabled: false,
          },
        },
      });

      // vérifie que le générateur de contenu retourne une erreur car toutes les fiches sont filtrées
      const contentResult = await generateNotificationContent(notifications[0]);
      expect(contentResult.success).toBe(false);
      if (!contentResult.success) {
        expect(contentResult.error).toContain(
          'Echec de préparation des données'
        );
      }
    });

    test('retourne une erreur lors de la génération du contenu si les deux préférences sont désactivées', async () => {
      const caller = router.createCaller({ user: editorUser });

      const user1 = await createTestUser();
      const user1Auth = getAuthUserFromUserCredentials(user1);

      // crée une fiche (action) et assigne user1 comme pilote
      const ficheId = await createFiche({
        caller,
        ficheInput: { collectiviteId: collectivite.id },
      });
      testFicheIds.push(ficheId);

      await caller.plans.fiches.update({
        ficheId,
        ficheFields: {
          pilotes: [{ userId: user1.id }],
        },
        isNotificationEnabled: true,
      });

      // vérifie qu'une notification a été créée
      const notifications = await getNotificationsForUser(user1.id);
      expect(notifications).toHaveLength(1);

      // désactive toutes les notifications
      await userPreferencesService.updateUserPreferences(user1Auth, {
        utils: {
          notifications: {
            isNotifyPiloteActionEnabled: false,
            isNotifyPiloteSousActionEnabled: false,
          },
        },
      });

      // vérifie que le générateur de contenu retourne une erreur
      const contentResult = await generateNotificationContent(notifications[0]);
      expect(contentResult.success).toBe(false);
      if (!contentResult.success) {
        expect(contentResult.error).toContain(
          'Notification pilote désactivée globalement'
        );
      }
    });

    test('filtre les fiches selon les préférences lors de la génération du contenu', async () => {
      const caller = router.createCaller({ user: editorUser });

      const user1 = await createTestUser();
      const user1Auth = getAuthUserFromUserCredentials(user1);

      // crée une action et une sous-action
      const actionId = await createFiche({
        caller,
        ficheInput: {
          collectiviteId: collectivite.id,
          titre: 'Action conservée',
        },
      });
      testFicheIds.push(actionId);

      const parentFicheId = await createFiche({
        caller,
        ficheInput: {
          collectiviteId: collectivite.id,
          titre: 'Action parente filtrée',
        },
      });
      testFicheIds.push(parentFicheId);

      const sousActionId = await createFiche({
        caller,
        ficheInput: {
          collectiviteId: collectivite.id,
          titre: 'Sous-action filtrée',
        },
      });
      testFicheIds.push(sousActionId);

      // définit la sous-action
      await caller.plans.fiches.update({
        ficheId: sousActionId,
        ficheFields: {
          parentId: parentFicheId,
        },
        isNotificationEnabled: false,
      });

      // assigne user1 à l'action et à la sous-action
      await caller.plans.fiches.update({
        ficheId: actionId,
        ficheFields: {
          pilotes: [{ userId: user1.id }],
        },
        isNotificationEnabled: true,
      });

      await caller.plans.fiches.update({
        ficheId: sousActionId,
        ficheFields: {
          pilotes: [{ userId: user1.id }],
        },
        isNotificationEnabled: true,
      });

      // vérifie qu'une notification a été créée avec les deux fiches
      const notifications = await getNotificationsForUser(user1.id);
      expect(notifications).toHaveLength(1);
      expect(notifications[0].notificationData).toEqual({
        ficheIds: expect.arrayContaining([actionId, sousActionId]),
        piloteId: user1.id,
      });

      // désactive uniquement les notifications pour les sous-actions
      await userPreferencesService.updateUserPreferences(user1Auth, {
        utils: {
          notifications: {
            isNotifyPiloteActionEnabled: true,
            isNotifyPiloteSousActionEnabled: false,
          },
        },
      });

      // vérifie que le générateur de contenu filtre la sous-action
      const contentResult = await generateNotificationContent(notifications[0]);
      expect(contentResult.success).toBe(true);
      if (contentResult.success) {
        assert(contentResult.data);
        // vérifie que le sujet correspond à une seule action (pas "plusieurs actions")
        expect(contentResult.data.subject).toBe(
          'Vous avez été assigné(e) à une action sur Territoires en Transitions'
        );
        // vérifie que le contenu ne mentionne que l'action, pas la sous-action
        const html = await render(contentResult.data.content);
        expect(html).toContain('Action conservée');
        expect(html).not.toContain('Sous-action filtrée');
        expect(html).not.toContain('Action parente filtrée');
      }
    });

    test('crée une notification pour une action même si les sous-actions sont désactivées', async () => {
      const caller = router.createCaller({ user: editorUser });

      const user1 = await createTestUser();
      const user1Auth = getAuthUserFromUserCredentials(user1);

      // désactive uniquement les notifications pour les sous-actions
      await userPreferencesService.updateUserPreferences(user1Auth, {
        utils: {
          notifications: {
            isNotifyPiloteActionEnabled: true,
            isNotifyPiloteSousActionEnabled: false,
          },
        },
      });

      // crée une fiche (action, pas de parentId)
      const ficheId = await createFiche({
        caller,
        ficheInput: { collectiviteId: collectivite.id },
      });
      testFicheIds.push(ficheId);

      // assigne user1 comme pilote
      await caller.plans.fiches.update({
        ficheId,
        ficheFields: {
          pilotes: [{ userId: user1.id }],
        },
        isNotificationEnabled: true,
      });

      // vérifie qu'une notification a été créée
      const notifications = await getNotificationsForUser(user1.id);
      expect(notifications).toHaveLength(1);
      expect(notifications[0].notificationData).toEqual({
        ficheIds: [ficheId],
        piloteId: user1.id,
      });
    });

    test('prépare la notification de sous-action avec son parent même si les actions sont désactivées', async () => {
      const caller = router.createCaller({ user: editorUser });

      const user1 = await createTestUser();
      const user1Auth = getAuthUserFromUserCredentials(user1);

      // désactive uniquement les notifications pour les actions
      await userPreferencesService.updateUserPreferences(user1Auth, {
        utils: {
          notifications: {
            isNotifyPiloteActionEnabled: false,
            isNotifyPiloteSousActionEnabled: true,
          },
        },
      });

      // crée une fiche parente
      const parentFicheId = await createFiche({
        caller,
        ficheInput: {
          collectiviteId: collectivite.id,
          titre: 'Rénover les bâtiments',
        },
      });
      testFicheIds.push(parentFicheId);

      // crée une sous-action
      const sousActionId = await createFiche({
        caller,
        ficheInput: {
          collectiviteId: collectivite.id,
          titre: 'Isoler la mairie',
        },
      });
      testFicheIds.push(sousActionId);

      // définit la sous-action avec parentId
      await caller.plans.fiches.update({
        ficheId: sousActionId,
        ficheFields: {
          parentId: parentFicheId,
        },
        isNotificationEnabled: false,
      });

      // assigne user1 comme pilote de la sous-action
      await caller.plans.fiches.update({
        ficheId: sousActionId,
        ficheFields: {
          pilotes: [{ userId: user1.id }],
        },
        isNotificationEnabled: true,
      });

      // vérifie qu'une notification a été créée
      const notifications = await getNotificationsForUser(user1.id);
      expect(notifications).toHaveLength(1);
      expect(notifications[0].notificationData).toEqual({
        ficheIds: [sousActionId],
        piloteId: user1.id,
      });

      const contentResult = await generateNotificationContent(notifications[0]);
      expect(contentResult.success).toBe(true);
      if (contentResult.success) {
        assert(contentResult.data);
        expect(contentResult.data.sendToEmail).toBe(user1.email);
        expect(contentResult.data.subject).toBe(
          'Vous avez été assigné(e) à une sous-action sur Territoires en Transitions'
        );
        const html = await render(contentResult.data.content);
        expect(html).toContain('Rénover les bâtiments');
        expect(html).toContain('Isoler la mairie');
        expect(html).toContain(
          `/collectivite/${collectivite.id}/actions/${parentFicheId}/sous-actions`
        );
      }
    });
  });
});
