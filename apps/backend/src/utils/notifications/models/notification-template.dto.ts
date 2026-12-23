import { Result } from '@tet/backend/utils/result.type';
import { type Notification } from '@tet/domain/utils';
import { ReactNode } from 'react';

/**  Interface commune aux notifications */
export interface NotificationTemplate {
  sendToEmail: string;
  subject: string;
}

// L'identifiant désigne la collectivité à l'origine de l'événement. Les fiches
// sont filtrées une à une et les alertes antivirus restent obligatoires.
export type NotificationSource = number | 'fiches' | 'antivirus';

export type GetNotificationContent = NotificationTemplate & {
  source: NotificationSource;
  content: ReactNode;
};

export type GetNotificationContentResult = Result<
  GetNotificationContent,
  string
>;

export type NotificationContentGenerator = (
  notification: Notification
) => Promise<Result<GetNotificationContent | null, string>>;
