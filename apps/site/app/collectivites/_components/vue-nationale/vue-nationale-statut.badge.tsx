import {
  etapeDemarcheEnCoursLabels,
  getCategorieCarte,
  PcaetStatutPublicEnum,
  pcaetStatutPublicLabels,
  type CategorieCarte,
  type VueNationalePcaetLigne,
} from '@tet/domain/demarches';
import { Badge } from '@tet/ui';
import classNames from 'classnames';

type StyleStatut = { badge: string; pastille: string };

const STYLES_STATUT: Record<CategorieCarte, StyleStatut> = {
  adopte: {
    badge: 'bg-primary-3 border-primary-3 text-primary-9',
    pastille: 'bg-primary-9',
  },
  demarche_en_cours: {
    badge: 'bg-[#FEF1D8] border-[#FEF1D8] text-[#8F5D00]',
    pastille: 'bg-[#F4A100]',
  },
  archive: {
    badge: 'bg-primary-2 border-primary-2 text-primary-8',
    pastille: 'bg-primary-5',
  },
  obligee_sans_pcaet: {
    badge: 'bg-[#FEECEC] border-[#FEECEC] text-[#B3261E]',
    pastille: 'bg-error-1',
  },
  non_obligee: {
    badge: 'bg-grey-3 border-grey-3 text-grey-8',
    pastille: 'bg-grey-6',
  },
};

const getLibelleStatut = ({
  statut,
  etapeDemarche,
}: Pick<VueNationalePcaetLigne, 'statut' | 'etapeDemarche'>) =>
  statut === PcaetStatutPublicEnum.DEMARCHE_EN_COURS && etapeDemarche
    ? etapeDemarcheEnCoursLabels[etapeDemarche]
    : pcaetStatutPublicLabels[statut];

type Props = {
  ligne: Pick<
    VueNationalePcaetLigne,
    'statut' | 'etapeDemarche' | 'obligation'
  >;
  libelle?: string;
  className?: string;
};

export const VueNationaleStatutBadge = ({
  ligne,
  libelle,
  className,
}: Props) => {
  const style = STYLES_STATUT[getCategorieCarte(ligne)];
  return (
    <Badge
      variant="custom"
      size="sm"
      title={libelle ?? getLibelleStatut(ligne)}
      iconPosition="left"
      icon={
        <span
          aria-hidden
          className={classNames('shrink-0 size-2 rounded-full', style.pastille)}
        />
      }
      className={classNames('gap-1.5 px-2 rounded', style.badge, className)}
    />
  );
};
