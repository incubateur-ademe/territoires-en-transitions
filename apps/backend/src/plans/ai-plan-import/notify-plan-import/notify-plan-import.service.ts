import { Injectable, Logger } from '@nestjs/common';
import GetPlanUrlService from '@tet/backend/plans/utils/get-plan-url.service';
import { ListUsersService } from '@tet/backend/users/users/list-users/list-users.service';
import { GetNotificationContentResult } from '@tet/backend/utils/notifications/models/notification-template.dto';
import { NotificationsService } from '@tet/backend/utils/notifications/notifications.service';
import { failure, success } from '@tet/backend/utils/result.type';
import {
  Notification,
  NotificationStatusEnum,
  NotifiedOnEnum,
} from '@tet/domain/utils';
import { z } from 'zod';
import NotifyPlanImportedEmail from './notify-plan-imported.email';
import { NotifyPlanImportFailedEmail } from './notify-plan-import-failed.email';
import { notifyPlanImportLabels } from './notify-plan-import.labels';
import { formatPlanRecap, planRecapSchema } from './plan-recap';

/** Format du champ `notificationData`. */
const planImportedNotificationDataSchema = z.object({
  collectiviteId: z.number(),
  planId: z.number(),
  planName: z.string(),
  // Absent des notifications créées avant l'ajout du récapitulatif.
  recap: planRecapSchema.optional(),
});

type PlanImportedNotificationData = z.infer<
  typeof planImportedNotificationDataSchema
>;

const planImportFailedNotificationDataSchema = z.object({
  collectiviteId: z.number(),
  jobId: z.uuid(),
  planName: z.string(),
});

type PlanImportFailedNotificationData = z.infer<
  typeof planImportFailedNotificationDataSchema
>;

/** Prévient l'auteur de l'issue de son import, via les notifications en attente. */
@Injectable()
export class NotifyPlanImportService {
  private readonly logger = new Logger(NotifyPlanImportService.name);

  constructor(
    private readonly notificationsService: NotificationsService,
    private readonly listUsersService: ListUsersService,
    private readonly getPlanUrlService: GetPlanUrlService
  ) {
    this.notificationsService.registerContentGenerator(
      NotifiedOnEnum['PLANS.AI_IMPORT.PLAN_IMPORTED'],
      (notification) => this.getNotificationContent(notification)
    );
    this.notificationsService.registerContentGenerator(
      NotifiedOnEnum['PLANS.AI_IMPORT.FAILED'],
      (notification) => this.getFailedNotificationContent(notification)
    );
  }

  async notifyPlanImported({
    createdBy,
    ...notificationData
  }: PlanImportedNotificationData & { createdBy: string }) {
    const created = await this.notificationsService.createPendingNotification(
      notificationData.collectiviteId,
      {
        createdBy,
        status: NotificationStatusEnum.PENDING,
        sendTo: createdBy,
        entityId: String(notificationData.planId),
        notifiedOn: NotifiedOnEnum['PLANS.AI_IMPORT.PLAN_IMPORTED'],
        notificationData,
      }
    );
    if (!created.success) {
      this.logger.error(
        `Notification du plan importé ${notificationData.planId} impossible : ${created.error}`
      );
    }
    return created;
  }

  async notifyImportFailed({
    createdBy,
    ...notificationData
  }: PlanImportFailedNotificationData & { createdBy: string }) {
    const created = await this.notificationsService.createPendingNotification(
      notificationData.collectiviteId,
      {
        createdBy,
        status: NotificationStatusEnum.PENDING,
        sendTo: createdBy,
        entityId: notificationData.jobId,
        notifiedOn: NotifiedOnEnum['PLANS.AI_IMPORT.FAILED'],
        notificationData,
      }
    );
    if (!created.success) {
      this.logger.error(
        `Notification de l'import échoué ${notificationData.jobId} impossible : ${created.error}`
      );
    }
    return created;
  }

  async getFailedNotificationContent(
    notification: Notification
  ): Promise<GetNotificationContentResult> {
    const parsed = planImportFailedNotificationDataSchema.safeParse(
      notification.notificationData
    );
    if (!parsed.success) return failure('PARSING_NOTIFICATION_DATA_ERROR');
    const recipient = await this.listUsersService.getUserBasicInfo({
      userId: notification.sendTo,
    });
    if (!recipient) return failure('USER_NOT_FOUND');
    const { collectiviteId, jobId, planName } = parsed.data;
    return success({
      source: collectiviteId,
      sendToEmail: recipient.email,
      subject: notifyPlanImportLabels.objetEchec(planName),
      content: NotifyPlanImportFailedEmail({
        planName,
        sendToEmail: recipient.email,
        importUrl: this.getPlanUrlService.getPlanImportUrl({
          collectiviteId,
          jobId,
        }),
      }),
    });
  }

  async getNotificationContent(
    notification: Notification
  ): Promise<GetNotificationContentResult> {
    const parsed = planImportedNotificationDataSchema.safeParse(
      notification.notificationData
    );
    if (!parsed.success) {
      this.logger.error(
        `Données de notification illisibles : ${JSON.stringify(parsed.error)}`
      );
      return failure('PARSING_NOTIFICATION_DATA_ERROR');
    }
    const { collectiviteId, planId, planName, recap } = parsed.data;

    const recipient = await this.listUsersService.getUserBasicInfo({
      userId: notification.sendTo,
    });
    if (!recipient) {
      return failure('USER_NOT_FOUND');
    }

    const sendToEmail = recipient.email;
    const subject = notifyPlanImportLabels.objetSucces(planName);
    return success({
      source: collectiviteId,
      sendToEmail,
      subject,
      content: NotifyPlanImportedEmail({
        sendToEmail,
        subject,
        planName,
        planRecap: recap ? formatPlanRecap(recap) : undefined,
        planUrl: this.getPlanUrlService.getPlanUrl({ collectiviteId, planId }),
      }),
    });
  }
}
