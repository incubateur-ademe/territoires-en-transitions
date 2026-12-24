import { Injectable, Logger } from '@nestjs/common';
import { render } from '@react-email/components';
import { collectiviteTable } from '@tet/backend/collectivites/shared/models/collectivite.table';
import { areEmailNotificationsEnabled } from '@tet/domain/collectivites';
import {
  getErrorMessage,
  Notification,
  NotificationInsert,
  NotificationStatusEnum,
  NotifiedOn,
} from '@tet/domain/utils';
import { and, eq, inArray, lt, sql } from 'drizzle-orm';
import { DateTime, DurationLike } from 'luxon';
import { DatabaseService } from '../database/database.service';
import { Transaction } from '../database/transaction.utils';
import { EmailService } from '../email/email.service';
import { failure, Result, success } from '../result.type';
import { CommonErrorEnum } from '../trpc/common-errors';
import {
  NotificationContentGenerator,
  NotificationSource,
} from './models/notification-template.dto';
import { notificationTable } from './models/notification.table';

const MAX_SEND_RETRIES = 5;

@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);
  private registeredGenerator: Partial<
    Record<NotifiedOn, NotificationContentGenerator>
  > = {};

  constructor(
    private readonly databaseService: DatabaseService,
    private readonly emailService: EmailService
  ) {}

  /**
   * Enregistre un générateur de contenu de notification
   */
  registerContentGenerator(
    notifiedOn: NotifiedOn,
    generator: NotificationContentGenerator
  ) {
    this.registeredGenerator[notifiedOn] = generator;
  }

  async createPendingNotification(
    collectiviteId: number,
    notification: NotificationInsert,
    delayBeforeSending?: DurationLike
  ): Promise<
    Result<Notification | null, typeof CommonErrorEnum.DATABASE_ERROR>
  > {
    const result = await this.createPendingNotifications(
      collectiviteId,
      [notification],
      delayBeforeSending
    );
    return result.success
      ? { success: true, data: result.data[0] ?? null }
      : result;
  }

  async getDisabledCollectiviteIds(
    collectiviteIds: number[],
    tx?: Transaction
  ): Promise<Result<Set<number>, typeof CommonErrorEnum.DATABASE_ERROR>> {
    if (!collectiviteIds.length) return success(new Set<number>());
    try {
      const rows = await (tx ?? this.databaseService.db)
        .select({
          id: collectiviteTable.id,
          preferences: collectiviteTable.preferences,
        })
        .from(collectiviteTable)
        .where(inArray(collectiviteTable.id, [...new Set(collectiviteIds)]));
      const disabled = rows.filter(
        ({ preferences }) => !areEmailNotificationsEnabled(preferences)
      );
      return success(new Set(disabled.map(({ id }) => id)));
    } catch (error) {
      return failure(CommonErrorEnum.DATABASE_ERROR, error as Error);
    }
  }

  private async isDisabled(source: NotificationSource, tx?: Transaction) {
    if (typeof source !== 'number') return success(false);
    const result = await this.getDisabledCollectiviteIds([source], tx);
    return result.success ? success(result.data.has(source)) : result;
  }

  async createPendingNotifications(
    source: NotificationSource,
    notifications: NotificationInsert[],
    delayBeforeSending?: DurationLike,
    tx?: Transaction
  ): Promise<Result<Notification[], typeof CommonErrorEnum.DATABASE_ERROR>> {
    if (!notifications.length) return success([]);
    const disabled = await this.isDisabled(source, tx);
    if (!disabled.success) return disabled;
    if (disabled.data) return success([]);
    const now = DateTime.now();
    const sendAfter = (delayBeforeSending ? now.plus(delayBeforeSending) : now)
      .toUTC()
      .toString();
    try {
      notifications.forEach((notification) => {
        notification.status = NotificationStatusEnum.PENDING;
        notification.sendAfter = sendAfter;
      });
      const createdNotifications = await (tx ?? this.databaseService.db)
        .insert(notificationTable)
        .values(notifications)
        .returning();
      return { success: true, data: createdNotifications };
    } catch (error) {
      this.logger.error(
        `Error creating pending notifications: ${getErrorMessage(error)}`
      );
      return { success: false, error: 'DATABASE_ERROR' };
    }
  }

  /**
   * Charge et envoi les notifications
   */
  async sendPendingNotifications() {
    try {
      const pendingNotifications = await this.getPendingNotificationsToSend();
      if (pendingNotifications.length > 0) {
        this.logger.log(`Sending ${pendingNotifications.length} notifications`);
        await Promise.all(
          pendingNotifications.map((notification) =>
            this.sendNotification(notification)
          )
        );
      } else {
        this.logger.log(`Nothing to send`);
      }
    } catch (error) {
      this.logger.log(
        `sendPendingNotifications error: ${JSON.stringify(error)}`
      );
    }
  }

  private async recordPreparationFailure(
    notification: Notification,
    errorMessage: string
  ) {
    await this.databaseService.db
      .update(notificationTable)
      .set({
        status:
          notification.retries < MAX_SEND_RETRIES - 1
            ? NotificationStatusEnum.PENDING
            : NotificationStatusEnum.FAILED,
        retries: notification.retries + 1,
        errorMessage,
      })
      .where(eq(notificationTable.id, notification.id));
  }

  private async cancelPendingNotification(notification: Notification) {
    // Une nouvelle affectation peut avoir rejoint le groupe pendant la préparation.
    await this.databaseService.db
      .delete(notificationTable)
      .where(
        and(
          eq(notificationTable.id, notification.id),
          eq(notificationTable.status, NotificationStatusEnum.PENDING),
          eq(notificationTable.notificationData, notification.notificationData)
        )
      );
  }

  private async sendNotification(notification: Notification) {
    const contentGenerator = this.registeredGenerator[notification.notifiedOn];
    if (!contentGenerator) return;
    const result = await contentGenerator(notification);
    if (!result.success)
      return this.recordPreparationFailure(notification, result.error);
    if (!result.data) return this.cancelPendingNotification(notification);

    const { sendToEmail, subject, content, source } = result.data;
    const html = await render(content);
    const disabled = await this.isDisabled(source);
    if (!disabled.success)
      return this.recordPreparationFailure(notification, disabled.error);
    if (disabled.data) return this.cancelPendingNotification(notification);

    // essaye d'envoyer le mail
    const sendMailResult = await this.emailService.sendEmail({
      to: sendToEmail,
      subject,
      html,
    });

    // met à jour la notification dans la base
    await this.databaseService.db
      .update(notificationTable)
      .set(
        sendMailResult.success
          ? {
              status: NotificationStatusEnum.SENT,
              sentToEmail: sendToEmail,
              sentAt: DateTime.now().toUTC().toSQL(),
            }
          : {
              status:
                sendMailResult.error.status === 'pending' &&
                notification.retries < MAX_SEND_RETRIES - 1
                  ? NotificationStatusEnum.PENDING
                  : NotificationStatusEnum.FAILED,
              sentToEmail: sendToEmail,
              retries: notification.retries + 1,
              errorMessage: sendMailResult.error.errorMessage,
            }
      )
      .where(eq(notificationTable.id, notification.id));
  }

  /**
   * Charge les notifications à envoyer, c-à-d celles dont :
   * - le statut est "pending"
   * - et le nombre de retries maximum n'est pas atteint
   * - et qui ont été ajouté depuis plus d'un certain délai
   */
  private getPendingNotificationsToSend() {
    const now = DateTime.now().toUTC().toString();
    this.logger.log(
      `Getting pending notifications with sendAfter before: ${now}`
    );

    return this.databaseService.db
      .select()
      .from(notificationTable)
      .where(
        and(
          eq(notificationTable.status, NotificationStatusEnum.PENDING),
          lt(notificationTable.retries, MAX_SEND_RETRIES),
          lt(
            sql`COALESCE(${notificationTable.sendAfter}, ${notificationTable.createdAt})`,
            now
          )
        )
      );
  }
}
