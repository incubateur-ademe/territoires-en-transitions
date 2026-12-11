import { Section, Text } from '@react-email/components';
import { CTAButton } from '@tet/backend/utils/notifications/components/cta.button';
import { EmailContainer } from '@tet/backend/utils/notifications/components/email-container';
import { Footer } from '@tet/backend/utils/notifications/components/footer';
import * as React from 'react';
import { NotifyDemarchePublieeProps } from './notify-demarche-publiee.props';

/**
 * L'adoption d'un PCAET, annoncée à la DREAL et à la DGEC. La collectivité,
 * qui vient de publier, n'a pas à en être prévenue.
 */
export const NotifyDemarchePublieeEmail = (
  props: NotifyDemarchePublieeProps
): React.ReactNode => {
  const {
    collectiviteNom,
    demarcheTitre,
    dateAdoption,
    destinataireServiceNom,
    url,
    sendToEmail,
  } = props;

  return (
    <EmailContainer>
      <Text>Bonjour,</Text>

      <Text>
        {collectiviteNom} a adopté son PCAET <b>{demarcheTitre}</b>, par
        délibération du {dateAdoption}, et l&apos;a publié sur la plateforme.
      </Text>

      <Text>
        Le dossier final, dont la délibération d&apos;adoption, est consultable
        sur la plateforme.
      </Text>

      <Section className="my-8 text-center">
        <CTAButton href={url}>Consulter le dossier →</CTAButton>
      </Section>

      <Footer
        toEmail={sendToEmail}
        raison={`Vous recevez ce message car vous êtes membre de ${destinataireServiceNom} sur Territoiresentransitions.fr`}
      />
    </EmailContainer>
  );
};

// exemple pour react-email-preview (en dev)
NotifyDemarchePublieeEmail.PreviewProps = {
  collectiviteNom: 'CC du Pays du Mont-Blanc',
  demarcheTitre: 'PCAET 2025-2031',
  dateAdoption: '29/09/2026',
  destinataireServiceNom: 'DGEC',
  url: 'https://app.territoiresentransitions.fr',
  sendToEmail: 'agent@developpement-durable.gouv.fr',
};

export default NotifyDemarchePublieeEmail;
