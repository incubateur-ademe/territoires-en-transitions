'use client';

import { useQuery } from '@tanstack/react-query';
import { useTRPC } from '@tet/api';
import { useCurrentCollectivite } from '@tet/api/collectivites';
import { collectiviteTypeEnum } from '@tet/domain/collectivites';
import { useMemo } from 'react';
import { useIsTrajectoireSnbc3Enabled } from '@/app/app/pages/collectivite/Trajectoire/trajectoire-snbc3/data/use-is-trajectoire-snbc3-enabled';
import { StatutTrajectoireSnbc3 } from '@tet/domain/indicateurs';
import { hasMobilisation } from './to-levier-cards';
import {
  LevierPriorisation,
  PotentielsReduction,
  toLeviersPriorisation,
  toPotentielsReduction,
} from './to-leviers-priorisation';
import { toPertinencesListInput } from './to-pertinences-list-input';
import {
  PriorisationAccess,
  toPriorisationAccess,
  toTrajectoireState,
} from './to-priorisation-access';

export type LeviersPriorisationQuery =
  | { status: 'loading' }
  | { status: 'error'; retry: () => void }
  | {
      status: 'ready';
      leviers: LevierPriorisation[];
      analyzedFicheCount: number;
      access: PriorisationAccess;
    };

const UNAVAILABLE_POTENTIELS: PotentielsReduction = {
  status: 'indisponible',
};

export const useLeviersPriorisation = (): LeviersPriorisationQuery => {
  const trpc = useTRPC();
  const { collectiviteId, collectiviteType } = useCurrentCollectivite();
  const isSnbc3Enabled = useIsTrajectoireSnbc3Enabled();
  // Même règle que le backend : hors EPCI, pertinences et trajectoire sont
  // refusées, inutile de les demander.
  const isEpci =
    collectiviteType === collectiviteTypeEnum.EPCI ||
    collectiviteType === collectiviteTypeEnum.TEST;

  const pertinencesQuery = useQuery(
    trpc.collectivites.pertinenceLeviers.list.queryOptions(
      toPertinencesListInput(collectiviteId),
      { enabled: isEpci }
    )
  );
  const mobilisationQuery = useQuery(
    trpc.collectivites.analysis.getMobilisation.queryOptions({
      collectiviteId,
      enjeu: 'ges',
    })
  );
  const statutSnbc3Query = useQuery(
    trpc.indicateurs.trajectoires.snbc3.checkStatus.queryOptions(
      { collectiviteId },
      { enabled: isEpci && isSnbc3Enabled === true }
    )
  );
  const useSnbc2 =
    isSnbc3Enabled === false ||
    statutSnbc3Query.error?.data?.errorKey === 'TRAJECTOIRE_SNBC3_NON_OUVERTE';
  const canLoadTrajectoire =
    isEpci &&
    (useSnbc2 ||
      (isSnbc3Enabled === true &&
        statutSnbc3Query.data?.status === StatutTrajectoireSnbc3.DISPONIBLE &&
        statutSnbc3Query.data.leviersDisponibles !== false));
  const trajectoireQuery = useQuery(
    trpc.indicateurs.trajectoires.leviers.getData.queryOptions(
      { collectiviteId },
      { retry: false, enabled: canLoadTrajectoire }
    )
  );

  const pertinences = pertinencesQuery.data;
  const mobilisation = mobilisationQuery.data;
  const trajectoire = canLoadTrajectoire ? trajectoireQuery.data : undefined;
  const trajectoireErrorKey = canLoadTrajectoire
    ? trajectoireQuery.error?.data?.errorKey
    : undefined;
  const trajectoireState = isEpci
    ? toTrajectoireState({
        hasTrajectoire: trajectoire !== undefined,
        isLoadingError:
          (canLoadTrajectoire && trajectoireQuery.isLoadingError) ||
          (isSnbc3Enabled === true &&
            !useSnbc2 &&
            statutSnbc3Query.isLoadingError),
        isTrajectoireNotComputed:
          trajectoireErrorKey === 'TRAJECTOIRE_NOT_COMPUTED',
        isTrajectoireNotAvailable:
          trajectoireErrorKey === 'TRAJECTOIRE_NON_DISPONIBLE',
        isRegionNotSupported: trajectoireErrorKey === 'REGION_NON_SUPPORTEE',
        isCollectiviteNotEpci: trajectoireErrorKey === 'COLLECTIVITE_NOT_EPCI',
        snbc3:
          isSnbc3Enabled === true && !useSnbc2
            ? statutSnbc3Query.data
            : undefined,
      })
    : 'reservedToEpci';
  const potentiels = useMemo(
    () =>
      trajectoire ? toPotentielsReduction(trajectoire) : UNAVAILABLE_POTENTIELS,
    [trajectoire]
  );
  const leviers = useMemo(() => {
    if (pertinences === undefined || mobilisation === undefined) {
      return undefined;
    }
    return toLeviersPriorisation({
      pertinences: pertinences.pertinences,
      mobilisation,
      potentiels,
    });
  }, [pertinences, mobilisation, potentiels]);

  const retryFailedQueries = (): void => {
    if (pertinencesQuery.isLoadingError) {
      void pertinencesQuery.refetch();
    }
    if (mobilisationQuery.isLoadingError) {
      void mobilisationQuery.refetch();
    }
    if (
      isSnbc3Enabled === true &&
      !useSnbc2 &&
      (statutSnbc3Query.isLoadingError ||
        statutSnbc3Query.data?.status ===
          StatutTrajectoireSnbc3.DROITS_INSUFFISANTS)
    ) {
      void statutSnbc3Query.refetch();
    }
    if (canLoadTrajectoire && trajectoireState === 'failed') {
      void trajectoireQuery.refetch();
    }
  };

  // Hors EPCI, les pertinences sont refusées : la carte « réservée aux EPCI »
  // prime sur l'erreur de chargement.
  if (trajectoireState === 'reservedToEpci') {
    return {
      status: 'ready',
      leviers: [],
      analyzedFicheCount: 0,
      access: 'reservedToEpci',
    };
  }

  const hasLoadingError =
    pertinencesQuery.isLoadingError || mobilisationQuery.isLoadingError;
  if (hasLoadingError || trajectoireState === 'failed') {
    return { status: 'error', retry: retryFailedQueries };
  }

  const isStillLoading = leviers === undefined || mobilisation === undefined;
  if (isStillLoading || trajectoireState === 'loading') {
    return { status: 'loading' };
  }

  return {
    status: 'ready',
    leviers,
    analyzedFicheCount: mobilisation.analyzedFicheCount,
    access: toPriorisationAccess({
      hasMobilisation: hasMobilisation(mobilisation),
      trajectoireState,
    }),
  };
};
