import {
  collectiviteTypeEnum,
  type CollectiviteType,
} from '../../../collectivites';
import { isDgec } from '../pcaet-referent.rules';
import {
  PcaetAvancementStatusEnum,
  type PcaetAvancementPublic,
  type PcaetAvancementStatus,
} from './pcaet-avancement-public.schema';

export type PcaetAvancementDate = 'transmittedAt' | 'adoptedAt';

export const getDateRequiseAvancement = (
  status: PcaetAvancementStatus
): PcaetAvancementDate | null => {
  if (status === PcaetAvancementStatusEnum.TRANSMIS_POUR_AVIS) {
    return 'transmittedAt';
  }
  if (status === PcaetAvancementStatusEnum.ADOPTE) return 'adoptedAt';
  return null;
};

export const toAvancementPublic = ({
  status,
  date,
}: {
  status: PcaetAvancementStatus;
  date: string | null;
}): PcaetAvancementPublic | null => {
  const dateRequise = getDateRequiseAvancement(status);
  if (dateRequise && !date) return null;
  return {
    status,
    transmittedAt: dateRequise === 'transmittedAt' ? date : null,
    adoptedAt: dateRequise === 'adoptedAt' ? date : null,
  };
};

export const getDateAvancement = ({
  status,
  transmittedAt,
  adoptedAt,
}: PcaetAvancementPublic): string | null => {
  const dateRequise = getDateRequiseAvancement(status);
  if (dateRequise === 'transmittedAt') return transmittedAt;
  if (dateRequise === 'adoptedAt') return adoptedAt;
  return null;
};

export const estServiceAvancementPublic = (service: {
  type: CollectiviteType;
  siren: string | null;
}): boolean => isDgec(service) || service.type === collectiviteTypeEnum.DREAL;
