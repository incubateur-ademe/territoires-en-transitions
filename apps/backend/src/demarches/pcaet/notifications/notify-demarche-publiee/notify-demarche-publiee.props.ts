import { NotificationTemplate } from '@tet/backend/utils/notifications/models/notification-template.dto';

export interface NotifyDemarchePublieeProps extends NotificationTemplate {
  collectiviteNom: string;
  demarcheTitre: string;
  /** La date de la délibération d'adoption, celle qui fait foi. */
  dateAdoption: string;
  /** Le service dont le destinataire est membre. */
  destinataireServiceNom: string;
  /** Le dossier d'instruction du service. */
  url: string;
}
