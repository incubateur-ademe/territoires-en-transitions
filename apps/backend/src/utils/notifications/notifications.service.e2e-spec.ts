import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { AppModule } from '@tet/backend/app.module';
import { addTestCollectiviteAndUser } from '@tet/backend/collectivites/collectivites/collectivites.test-fixture';
import { CollectivitePreferencesRepository } from '@tet/backend/collectivites/collectivite-preferences/collectivite-preferences.repository';
import { NotifyReportService } from '@tet/backend/plans/reports/generate-plan-report-pptx/notify-report.service';
import { getTestDatabase } from '@tet/backend/test';
import { addTestUser } from '@tet/backend/users/users/users.test-fixture';
import { DatabaseService } from '@tet/backend/utils/database/database.service';
import { EmailService } from '@tet/backend/utils/email/email.service';
import { Result } from '@tet/backend/utils/result.type';
import { collectiviteTypeEnum } from '@tet/domain/collectivites';
import { CollectiviteRole } from '@tet/domain/users';
import {
  NotificationStatusEnum,
  NotifiedOn,
  NotifiedOnEnum,
  type NotificationStatus,
} from '@tet/domain/utils';
import { eq } from 'drizzle-orm';
import { DateTime } from 'luxon';
import React from 'react';
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  Mock,
  test,
  vi,
} from 'vitest';
import { ContextStoreService } from '../context/context.service';
import { CustomZodValidationPipe } from '../nest/custom-zod-validation.pipe';
import { NotificationContentGenerator } from './models/notification-template.dto';
import { notificationTable } from './models/notification.table';
import { NotificationsService } from './notifications.service';

// Constantes pour les données de test
const TEST_EMAIL = 'test@example.com';
const TEST_SUBJECT = 'Test Subject';
const TEST_CONTENT = 'Test Content';
const DEFAULT_DELAY_MINUTES = 20;

describe('NotificationsService', () => {
  let app: INestApplication;
  let databaseService: DatabaseService;
  let notificationsService: NotificationsService;
  let emailServiceMock: {
    sendEmail: ReturnType<typeof vi.fn>;
  };
  const testUsers: Array<{ userId: string; cleanup: () => Promise<void> }> = [];

  // Helpers pour créer des données de test
  const createTestUser = async () => {
    const { user, cleanup } = await addTestUser(databaseService);
    const userId = user.id;
    testUsers.push({ userId, cleanup });
    return userId;
  };

  const createSuccessGeneratorMock = (): Mock<NotificationContentGenerator> => {
    return vi.fn<NotificationContentGenerator>().mockResolvedValue({
      success: true,
      data: {
        source: 'fiches',
        sendToEmail: TEST_EMAIL,
        subject: TEST_SUBJECT,
        content: React.createElement('div', null, TEST_CONTENT),
      },
    });
  };

  const createErrorGeneratorMock = (
    errorMessage = 'Erreur de génération'
  ): Mock<NotificationContentGenerator> => {
    return vi.fn<NotificationContentGenerator>().mockResolvedValue({
      success: false,
      error: errorMessage,
    } as { success: false; error: string });
  };

  const generatorCallsForNotificationIds = (
    generatorMock: Mock<NotificationContentGenerator>,
    notificationIds: number[]
  ) => {
    return generatorMock.mock.calls.filter(([notification]) =>
      notificationIds.includes(notification.id)
    );
  };

  const findNotificationById = async (notificationId: number) => {
    return databaseService.db
      .select()
      .from(notificationTable)
      .where(eq(notificationTable.id, notificationId))
      .then((rows) => rows[0]);
  };

  const registerGenerator = (
    generator: NotificationContentGenerator,
    notifiedOn: NotifiedOn = NotifiedOnEnum.UPDATE_FICHE_PILOTE
  ) => {
    notificationsService.registerContentGenerator(notifiedOn, generator);
  };

  const createTestNotification = async (
    userId: string,
    options: {
      entityId: string;
      sendAfter?: DateTime;
      status?: NotificationStatus;
      notifiedOn?: NotifiedOn;
      notificationData?: Record<string, unknown>;
    }
  ) => {
    const {
      entityId,
      status = NotificationStatusEnum.PENDING,
      notifiedOn = NotifiedOnEnum.UPDATE_FICHE_PILOTE,
      notificationData = { test: 'data' },
    } = options;

    const now = DateTime.now();
    const sendAfter = options.sendAfter
      ? options.sendAfter
      : now.minus({ seconds: 1 });
    return await databaseService.db
      .insert(notificationTable)
      .values({
        entityId,
        sendTo: userId,
        sendAfter: sendAfter.toUTC().toSQL(),
        status,
        notifiedOn,
        notificationData,
        createdAt: now.toUTC().toSQL(),
      })
      .returning();
  };

  beforeEach(async () => {
    // Crée un mock pour EmailService
    emailServiceMock = {
      sendEmail: vi.fn().mockResolvedValue({
        success: true,
        data: { messageId: 'test-message-id' },
      } as Result<{ messageId: string }, never>),
    };

    // Crée l'app de test avec le EmailService mocké
    const moduleRefPromise = Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(EmailService)
      .useValue(emailServiceMock);

    const moduleRef = await moduleRefPromise.compile();

    app = moduleRef.createNestApplication();
    const contextStoreService = app.get(ContextStoreService);
    app.useGlobalPipes(new CustomZodValidationPipe(contextStoreService));
    await app.init();

    databaseService = await getTestDatabase(app);
    notificationsService = app.get(NotificationsService);
  });

  afterEach(async () => {
    try {
      // Nettoie d'abord les notifications associées aux utilisateurs de test
      // (doit être fait avant de supprimer les utilisateurs à cause de la contrainte de clé étrangère)
      for (const user of testUsers) {
        try {
          await databaseService.db
            .delete(notificationTable)
            .where(eq(notificationTable.sendTo, user.userId));
        } catch (error) {
          console.error(
            `Erreur lors de la suppression des notifications pour l'utilisateur ${user.userId}:`,
            error
          );
        }
      }

      // Nettoie les utilisateurs de test
      for (const user of testUsers) {
        try {
          await user.cleanup();
        } catch (error) {
          console.error(
            `Erreur lors du cleanup de l'utilisateur ${user.userId}:`,
            error
          );
        }
      }

      testUsers.length = 0;
    } finally {
      await app.close();
    }
  });

  test('désactiver les emails pendant un lot annule le second mail de rapport et empêche les suivants', async () => {
    const { collectivite, user, cleanup } = await addTestCollectiviteAndUser(
      databaseService,
      {
        collectivite: { type: collectiviteTypeEnum.COMMUNE },
        user: { role: CollectiviteRole.EDITION },
      }
    );
    const userId = user.id;
    testUsers.push({ userId, cleanup });
    const reports = app.get(NotifyReportService);
    const event =
      NotifiedOnEnum['PLANS.REPORTS.GENERATE_PLAN_REPORT_COMPLETED'];
    const notify = () =>
      reports.createReportNotification(event, {
        collectiviteId: collectivite.id,
        planId: 1,
        createdBy: userId,
        reportId: crypto.randomUUID(),
        reportName: 'Rapport de démonstration',
      });
    const notifications = () =>
      databaseService.db
        .select()
        .from(notificationTable)
        .where(eq(notificationTable.sendTo, userId));

    await notify();
    await notify();
    const [first, second] = await notifications();
    registerGenerator(async (notification) => {
      if (notification.id === second.id) {
        await expect
          .poll(() => findNotificationById(first.id))
          .toMatchObject({
            status: NotificationStatusEnum.SENT,
          });
        await app
          .get(CollectivitePreferencesRepository)
          .updatePreferences(collectivite.id, {
            notifications: { emailEnabled: false },
          });
      }
      return reports.getCompletedReportNotificationContent(notification);
    }, event);

    await notificationsService.sendPendingNotifications();
    expect(await findNotificationById(second.id)).toBeUndefined();
    expect(
      emailServiceMock.sendEmail.mock.calls.filter(
        ([mail]) => mail.to === user.email
      )
    ).toHaveLength(1);
    expect(await notify()).toEqual({ success: true, data: null });
    expect(await notifications()).toHaveLength(1);
  });

  test('sendPendingNotifications appelle le générateur enregistré pour chaque notification pending', async () => {
    const userId = await createTestUser();
    const generatorMock = createSuccessGeneratorMock();
    registerGenerator(generatorMock);

    const notification1 = await createTestNotification(userId, {
      entityId: 'test-entity-1',
      notificationData: { test: 'data1' },
    });

    const notification2 = await createTestNotification(userId, {
      entityId: 'test-entity-2',
      notificationData: { test: 'data2' },
    });

    await notificationsService.sendPendingNotifications();

    const ownGeneratorCalls = generatorCallsForNotificationIds(generatorMock, [
      notification1[0].id,
      notification2[0].id,
    ]);
    expect(ownGeneratorCalls).toHaveLength(2);
    expect(generatorMock).toHaveBeenCalledWith(
      expect.objectContaining({
        id: notification1[0].id,
        entityId: 'test-entity-1',
        notifiedOn: NotifiedOnEnum.UPDATE_FICHE_PILOTE,
      })
    );
    expect(generatorMock).toHaveBeenCalledWith(
      expect.objectContaining({
        id: notification2[0].id,
        entityId: 'test-entity-2',
        notifiedOn: NotifiedOnEnum.UPDATE_FICHE_PILOTE,
      })
    );

    expect(emailServiceMock.sendEmail).toHaveBeenCalledWith({
      to: TEST_EMAIL,
      subject: TEST_SUBJECT,
      html: expect.stringMatching(/<div>Test Content<\/div>/),
    });
    expect(await findNotificationById(notification1[0].id)).toMatchObject({
      status: NotificationStatusEnum.SENT,
      sentToEmail: TEST_EMAIL,
    });
    expect(await findNotificationById(notification2[0].id)).toMatchObject({
      status: NotificationStatusEnum.SENT,
      sentToEmail: TEST_EMAIL,
    });
  });

  test('sendPendingNotifications ne traite pas les notifications créées récemment (respect du délai)', async () => {
    const userId = await createTestUser();
    const generatorMock = createSuccessGeneratorMock();
    registerGenerator(generatorMock);

    const [recentNotification] = await createTestNotification(userId, {
      entityId: 'test-entity-recent',
      sendAfter: DateTime.now().plus({ minutes: DEFAULT_DELAY_MINUTES }),
    });

    await notificationsService.sendPendingNotifications();

    expect(
      generatorCallsForNotificationIds(generatorMock, [recentNotification.id])
    ).toHaveLength(0);
    expect(await findNotificationById(recentNotification.id)).toMatchObject({
      status: NotificationStatusEnum.PENDING,
      retries: 0,
      sentToEmail: null,
    });
  });

  test("sendPendingNotifications n'envoie pas d'email quand le générateur ne produit pas de contenu", async () => {
    const userId = await createTestUser();

    const [notification] = await createTestNotification(userId, {
      entityId: 'test-entity-no-generator',
    });

    await notificationsService.sendPendingNotifications();

    expect(await findNotificationById(notification.id)).toMatchObject({
      sentToEmail: null,
      sentAt: null,
    });
  });

  test('sendPendingNotifications ignore les notifications si le générateur retourne success: false', async () => {
    const userId = await createTestUser();
    const generatorMock = createErrorGeneratorMock();
    registerGenerator(generatorMock);

    const [notification] = await createTestNotification(userId, {
      entityId: 'test-entity-error',
    });

    await notificationsService.sendPendingNotifications();

    expect(
      generatorCallsForNotificationIds(generatorMock, [notification.id])
    ).toHaveLength(1);
    expect(await findNotificationById(notification.id)).toMatchObject({
      status: NotificationStatusEnum.PENDING,
      retries: 1,
      errorMessage: 'Erreur de génération',
      sentToEmail: null,
    });
  });

  test('sendPendingNotifications met à jour le statut de la notification après envoi réussi', async () => {
    const userId = await createTestUser();
    const generatorMock = createSuccessGeneratorMock();
    registerGenerator(generatorMock);

    const [notification] = await createTestNotification(userId, {
      entityId: 'test-entity-status',
    });

    await notificationsService.sendPendingNotifications();

    const updatedNotification = await databaseService.db
      .select()
      .from(notificationTable)
      .where(eq(notificationTable.id, notification.id))
      .then((rows) => rows[0]);

    expect(updatedNotification.status).toBe(NotificationStatusEnum.SENT);
    expect(updatedNotification.sentToEmail).toBe(TEST_EMAIL);
    expect(updatedNotification.sentAt).not.toBeNull();
  });
});
