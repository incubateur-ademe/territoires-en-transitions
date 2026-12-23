import { Heading, Section, Text } from '@react-email/components';
import { CTAButton } from '@tet/backend/utils/notifications/components/cta.button';
import { EmailContainer } from '@tet/backend/utils/notifications/components/email-container';
import { Footer } from '@tet/backend/utils/notifications/components/footer';
import { formatDate } from '@tet/backend/utils/notifications/components/format-date.utils';
import * as React from 'react';
import { notifyPiloteLabels as labels } from './notify-pilote.labels';
import { NotifyPiloteProps } from './notify-pilote.props';

/** Génère le contenu de la notification envoyée quand un pilote est attribué à une fiche */
export const NotifyPiloteEmail = (
  props: NotifyPiloteProps
): React.ReactNode => {
  const {
    assignedTo,
    assignedBy,
    assignedAction,
    sendToEmail,
    unsubscribeUrl,
  } = props;

  const {
    sousActionTitre,
    actionTitre,
    actionDateFin,
    planNom,
    actionUrl,
    isSousAction,
  } = assignedAction;

  const fiche = labels.fiche(isSousAction);
  const dateFin = formatDate(actionDateFin);

  return (
    <EmailContainer>
      <Text>{labels.bonjour(assignedTo)}</Text>
      <Text>{fiche.affectation(assignedBy)}</Text>
      <Heading as="h3">{fiche.details}</Heading>
      <ul>
        <li>
          <b>{fiche.titre}</b> :{' '}
          {(isSousAction ? sousActionTitre : actionTitre) || labels.sansTitre}
        </li>
        {isSousAction && actionTitre && (
          <li>
            <b>{labels.actionParente}</b> : {actionTitre}
          </li>
        )}
        {planNom && (
          <li>
            <b>{labels.plan}</b> : {planNom}
          </li>
        )}
        {dateFin && (
          <li>
            <b>{labels.dateFin}</b> : {dateFin}
          </li>
        )}
      </ul>

      <Section className="my-8 text-center">
        <CTAButton href={actionUrl}>{fiche.voir}</CTAButton>
      </Section>

      <Footer toEmail={sendToEmail} unsubscribeUrl={unsubscribeUrl} />
    </EmailContainer>
  );
};

// exemple pour react-email-preview (en dev)
NotifyPiloteEmail.PreviewProps = {
  assignedTo: "<prénom de l'assigné>",
  assignedBy: "<prénom de l'assigneur>",
  assignedAction: {
    planNom: '<nom du plan>',
    actionTitre: "<nom de l'action>",
    actionDateFin: '2025-11-20T17:02:19.958Z',
    actionUrl: 'https://app.territoiresentransitions.fr',
    sousActionTitre: '<nom de la sous-action>',
    isSousAction: true,
  },
  sendToEmail: "<email de l'assigné>",
  unsubscribeUrl: 'https://app.territoiresentransitions.fr',
};

export default NotifyPiloteEmail;
