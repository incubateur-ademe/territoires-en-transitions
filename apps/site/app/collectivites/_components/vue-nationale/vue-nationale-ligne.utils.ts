import { convertNameToSlug } from '@/site/src/utils/convertNameToSlug';
import { natureCollectiviteToLabel } from '@/site/src/utils/labels';
import type { CollectiviteNatureType } from '@tet/domain/collectivites';
import {
  getLibelleLienPcaet,
  natureSupraPcaetLabels,
  PcaetStatutPublicEnum,
  type VueNationalePcaetLigne,
} from '@tet/domain/demarches';

export const getNatureLabel = (nature: CollectiviteNatureType): string =>
  natureCollectiviteToLabel[nature] ?? natureSupraPcaetLabels[nature] ?? nature;

export const getFicheUrl = ({ code, nom }: { code: string; nom: string }) =>
  `/collectivites/${code}/${convertNameToSlug(nom)}`;

export const getLienPcaet = ({
  code,
  nom,
  statut,
  porteur,
}: VueNationalePcaetLigne): { href: string; libelle: string } | null => {
  if (statut !== PcaetStatutPublicEnum.ADOPTE) return null;
  if (porteur?.code) {
    return {
      href: `${getFicheUrl({ code: porteur.code, nom: porteur.nom })}/pcaet`,
      libelle: getLibelleLienPcaet(porteur),
    };
  }
  return {
    href: `${getFicheUrl({ code, nom })}/pcaet`,
    libelle: 'Voir le PCAET',
  };
};
