import { StatutTrajectoireSnbc3 } from '@tet/domain/indicateurs';

type TrajectoireState =
  | 'loading'
  | 'failed'
  | 'computed'
  | 'notComputed'
  | 'notAvailable'
  | 'regionNotSupported'
  | 'reservedToEpci';

type SettledTrajectoireState = Exclude<TrajectoireState, 'loading' | 'failed'>;

export type BlockedPriorisationAccess =
  | 'reservedToEpci'
  | 'missingTrajectoire'
  | 'trajectoireNotAvailable'
  | 'regionNotSupported'
  | 'missingActions';

export type PriorisationAccess = BlockedPriorisationAccess | 'open';

export const toTrajectoireState = ({
  hasTrajectoire,
  isLoadingError,
  isTrajectoireNotComputed,
  isTrajectoireNotAvailable,
  isRegionNotSupported,
  isCollectiviteNotEpci,
  snbc3,
}: {
  hasTrajectoire: boolean;
  isLoadingError: boolean;
  isTrajectoireNotComputed: boolean;
  /** SNBC 3 : EPCI absent du millésime importé, rien à calculer. */
  isTrajectoireNotAvailable: boolean;
  /** SNBC 3 : EPCI des DROM, sans pourcentages régionaux SGPE. */
  isRegionNotSupported: boolean;
  isCollectiviteNotEpci: boolean;
  snbc3?: { status: StatutTrajectoireSnbc3; leviersDisponibles?: boolean };
}): TrajectoireState => {
  if (snbc3) {
    switch (snbc3.status) {
      case StatutTrajectoireSnbc3.DROITS_INSUFFISANTS:
        return 'failed';
      case StatutTrajectoireSnbc3.ABSENT_DU_MILLESIME:
        return 'notAvailable';
      case StatutTrajectoireSnbc3.COMMUNE_NON_SUPPORTEE:
      case StatutTrajectoireSnbc3.SUPRA_NON_SUPPORTE:
        return 'reservedToEpci';
      case StatutTrajectoireSnbc3.DISPONIBLE:
        if (snbc3.leviersDisponibles === false) return 'regionNotSupported';
    }
  }
  if (hasTrajectoire) {
    return 'computed';
  }
  if (!isLoadingError) {
    return 'loading';
  }
  if (isTrajectoireNotComputed) {
    return 'notComputed';
  }
  if (isTrajectoireNotAvailable) {
    return 'notAvailable';
  }
  if (isRegionNotSupported) {
    return 'regionNotSupported';
  }
  if (isCollectiviteNotEpci) {
    return 'reservedToEpci';
  }
  return 'failed';
};

export const toPriorisationAccess = ({
  hasMobilisation,
  trajectoireState,
}: {
  hasMobilisation: boolean;
  trajectoireState: SettledTrajectoireState;
}): PriorisationAccess => {
  if (trajectoireState === 'reservedToEpci') {
    return 'reservedToEpci';
  }
  if (trajectoireState === 'notComputed') {
    return 'missingTrajectoire';
  }
  if (trajectoireState === 'notAvailable') {
    return 'trajectoireNotAvailable';
  }
  if (trajectoireState === 'regionNotSupported') {
    return 'regionNotSupported';
  }
  if (!hasMobilisation) {
    return 'missingActions';
  }
  return 'open';
};
