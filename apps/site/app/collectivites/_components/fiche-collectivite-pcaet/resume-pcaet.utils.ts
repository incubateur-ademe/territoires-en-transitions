import { makePagePcaetUrl } from '@/site/app/collectivites/_components/page-pcaet/page-pcaet-onglets.utils';
import {
  CollectivitePcaetObligationEnum,
  ResumePcaetCouvertureEnum,
  type ResumePcaetCollectivite,
} from '@tet/domain/demarches';

export const getResumePcaetAccentClassName = ({
  pcaet,
  obligation,
}: ResumePcaetCollectivite) => {
  if (pcaet) {
    return pcaet.couverture === ResumePcaetCouvertureEnum.COUVRANTE
      ? 'bg-success-2'
      : 'bg-primary-9';
  }
  return obligation === CollectivitePcaetObligationEnum.OBLIGATOIRE
    ? 'bg-error-1'
    : 'bg-grey-3';
};

export const getResumePcaetHref = ({ pcaet }: ResumePcaetCollectivite) =>
  pcaet
    ? makePagePcaetUrl({ porteur: pcaet.porteur, pcaetId: pcaet.id })
    : null;
