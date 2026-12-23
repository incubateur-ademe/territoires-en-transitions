import { Injectable, Logger } from '@nestjs/common';
import { collectiviteTable } from '@tet/backend/collectivites/shared/models/collectivite.table';
import GetDemarcheUrlService from '@tet/backend/demarches/shared/get-demarche-url.service';
import { demarcheTable } from '@tet/backend/demarches/shared/models/demarche.table';
import { ListUsersService } from '@tet/backend/users/users/list-users/list-users.service';
import { DatabaseService } from '@tet/backend/utils/database/database.service';
import { Transaction } from '@tet/backend/utils/database/transaction.utils';
import { formatDate } from '@tet/backend/utils/notifications/components/format-date.utils';
import { GetNotificationContentResult } from '@tet/backend/utils/notifications/models/notification-template.dto';
import { NotificationsService } from '@tet/backend/utils/notifications/notifications.service';
import { failure, Result, success } from '@tet/backend/utils/result.type';
import { CommonErrorEnum } from '@tet/backend/utils/trpc/common-errors';
import {
  Notification,
  NotificationInsert,
  NotificationStatusEnum,
  NotifiedOnEnum,
} from '@tet/domain/utils';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { PcaetInstructeursRepository } from '../../shared/pcaet-instructeurs.repository';
import { ListDestinatairesDemarcheService } from '../list-destinataires-demarche.service';
import { pcaetNotificationLabels as labels } from '../notifications.labels';
import { NotifyDemarchePublieeEmail } from './notify-demarche-publiee.email';
import { NotifyDemarchePublieeProps } from './notify-demarche-publiee.props';

const demarchePublieeNotificationDataSchema = z.object({
  demarcheId: z.number().int().positive(),
  collectiviteId: z.number().int().positive(),
  /** La saisine du service dont le destinataire est membre. */
  copieDemandeAvisId: z.number().int().positive(),
});

type DemarchePublieeNotificationData = z.infer<
  typeof demarchePublieeNotificationDataSchema
>;

type DemarchePublieeNotificationInsert = Omit<
  NotificationInsert,
  'notificationData'
> & {
  notificationData: DemarchePublieeNotificationData;
};

@Injectable()
export class NotifyDemarchePublieeService {
  private readonly logger = new Logger(NotifyDemarchePublieeService.name);

  constructor(
    private readonly notificationsService: NotificationsService,
    private readonly listDestinatairesService: ListDestinatairesDemarcheService,
    private readonly instructeursRepository: PcaetInstructeursRepository,
    private readonly getDemarcheUrlService: GetDemarcheUrlService,
    private readonly listUsersService: ListUsersService,
    private readonly databaseService: DatabaseService
  ) {
    this.notificationsService.registerContentGenerator(
      NotifiedOnEnum['DEMARCHES.PCAET.DEMARCHE_PUBLIEE'],
      (notification: Notification) => this.getContent(notification)
    );
  }

  /**
   * Prévient la DREAL et la DGEC qu'un PCAET est adopté.
   *
   * Y compris pour un dépôt hors plateforme : les services ont instruit le
   * projet ailleurs, mais l'adoption, elle, est une nouvelle.
   *
   * L'échec est rendu, pas avalé : dans la transaction de publication, une
   * insertion ratée annule la transaction au `COMMIT` sans lever d'erreur. Le
   * taire ferait passer pour publiée une démarche qui ne l'est pas.
   */
  async creerNotifications(
    {
      demarcheId,
      collectiviteId,
      createdBy,
    }: { demarcheId: number; collectiviteId: number; createdBy: string },
    tx?: Transaction
  ): Promise<Result<void, typeof CommonErrorEnum.DATABASE_ERROR>> {
    const enCopie = await this.listDestinatairesService.listEnCopie(
      { demarcheId, services: ['dreal', 'dgec'] },
      tx
    );
    if (enCopie.length === 0) {
      return success(undefined);
    }

    const notifications = enCopie.map(
      ({ userId, demandeAvisId }): DemarchePublieeNotificationInsert => ({
        entityId: String(demarcheId),
        status: NotificationStatusEnum.PENDING,
        sendTo: userId,
        notifiedOn: NotifiedOnEnum['DEMARCHES.PCAET.DEMARCHE_PUBLIEE'],
        notificationData: {
          demarcheId,
          collectiviteId,
          copieDemandeAvisId: demandeAvisId,
        },
        createdBy,
      })
    );

    const result = await this.notificationsService.createPendingNotifications(
      collectiviteId,
      notifications,
      undefined,
      tx
    );
    if (!result.success) {
      this.logger.error(
        `Notifications de publication de la démarche ${demarcheId} non créées : ${result.error}`
      );
      return failure(result.error, result.cause);
    }
    return success(undefined);
  }

  private async getContent(
    notification: Notification
  ): Promise<GetNotificationContentResult> {
    const parsed = demarchePublieeNotificationDataSchema.safeParse(
      notification.notificationData
    );
    if (!parsed.success) {
      return { success: false, error: 'PARSING_NOTIFICATION_DATA_ERROR' };
    }
    const { demarcheId, collectiviteId, copieDemandeAvisId } = parsed.data;

    const [demarche] = await this.databaseService.db
      .select({
        titre: demarcheTable.titre,
        adoptedAt: demarcheTable.adoptedAt,
        collectiviteNom: collectiviteTable.nom,
      })
      .from(demarcheTable)
      .innerJoin(
        collectiviteTable,
        eq(collectiviteTable.id, demarcheTable.collectiviteId)
      )
      .where(eq(demarcheTable.id, demarcheId))
      .limit(1);
    if (!demarche) {
      return { success: false, error: 'DEMARCHE_NOT_FOUND' };
    }

    const destinataire = await this.listUsersService.getUserBasicInfo({
      userId: notification.sendTo,
    });
    if (!destinataire) {
      return { success: false, error: 'USER_NOT_FOUND' };
    }

    const destinataireServiceNom =
      await this.instructeursRepository.getServiceNom(copieDemandeAvisId);
    if (destinataireServiceNom === null) {
      return { success: false, error: 'DEMANDE_AVIS_NOT_FOUND' };
    }

    const props: NotifyDemarchePublieeProps = {
      sendToEmail: destinataire.email,
      subject: labels.demarchePubliee(demarche.collectiviteNom),
      collectiviteNom: demarche.collectiviteNom,
      demarcheTitre: demarche.titre,
      dateAdoption: formatDate(demarche.adoptedAt),
      destinataireServiceNom,
      url: this.getDemarcheUrlService.getDossierInstructionUrl({
        collectiviteInstruiteId: collectiviteId,
        demandeAvisId: copieDemandeAvisId,
      }),
    };

    return {
      success: true,
      data: {
        source: collectiviteId,
        sendToEmail: props.sendToEmail,
        subject: props.subject,
        content: NotifyDemarchePublieeEmail(props),
      },
    };
  }
}
