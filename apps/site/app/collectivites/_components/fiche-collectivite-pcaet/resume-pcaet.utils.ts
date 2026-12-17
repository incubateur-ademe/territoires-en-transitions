import { makePagePcaetUrl } from '@/site/app/collectivites/_components/page-pcaet/page-pcaet-onglets.utils';
import {
  CollectivitePcaetObligationEnum,
  PcaetStatutPublicEnum,
  ResumePcaetCouvertureEnum,
  type ResumePcaetCollectivite,
} from '@tet/domain/demarches';

export const getResumePcaetAccentClassName = ({
  statut,
  pcaet,
  obligation,
}: ResumePcaetCollectivite) => {
  if (pcaet) {
    return pcaet.couverture === ResumePcaetCouvertureEnum.COUVRANTE
      ? 'bg-success-2'
      : 'bg-primary-9';
  }
  if (statut === PcaetStatutPublicEnum.ADOPTE) return 'bg-primary-9';
  if (statut === PcaetStatutPublicEnum.DEMARCHE_EN_COURS) {
    return 'bg-[#F4A100]';
  }
  return obligation === CollectivitePcaetObligationEnum.OBLIGATOIRE
    ? 'bg-error-1'
    : 'bg-grey-3';
};

export const getResumePcaetHref = ({ pcaet }: ResumePcaetCollectivite) =>
  pcaet
    ? makePagePcaetUrl({ porteur: pcaet.porteur, pcaetId: pcaet.id })
    : null;

export const getResumePcaetPrecedentHref = ({
  precedent,
}: ResumePcaetCollectivite) =>
  precedent?.pcaetId && precedent.porteur
    ? makePagePcaetUrl({
        porteur: precedent.porteur,
        pcaetId: precedent.pcaetId,
      })
    : null;
