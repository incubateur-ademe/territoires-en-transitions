import { countLecturesCalculables } from '@tet/domain/plans';
import { Event, useEventTracker } from '@tet/ui';
import { useEffect, useRef } from 'react';
import type { IndicateurObjectif } from './indicateur-objectif.card';
import type { useIndicateursObjectifsLecture } from './use-indicateurs-objectifs-lecture';

/**
 * Signale une fois par affichage d'un plan que le bloc a été vu. Les nombres
 * d'indicateurs calculables partent pour les deux lectures, quelle que soit
 * celle affichée : ils disent laquelle couvre le mieux les données réelles.
 */
export function useTrackIndicateursObjectifsView({
  isVisible,
  planId,
  horizon,
  indicateurs,
  lecture: { lecture, isLectureForcee, experimentProperties },
}: {
  isVisible: boolean;
  planId: number;
  horizon: number;
  /** Sans filtre : `undefined` tant qu'ils ne sont pas chargés */
  indicateurs: IndicateurObjectif[] | undefined;
  lecture: ReturnType<typeof useIndicateursObjectifsLecture>;
}) {
  const trackEvent = useEventTracker();
  const trackedPlanId = useRef<number | null>(null);

  useEffect(() => {
    if (!isVisible || !indicateurs || trackedPlanId.current === planId) {
      return;
    }
    trackedPlanId.current = planId;
    trackEvent(Event.plans.suivi.viewIndicateursObjectifs, {
      planId,
      horizon,
      lecture,
      lectureForcee: isLectureForcee,
      ...countLecturesCalculables(indicateurs, {
        horizon,
        anneeCourante: new Date().getFullYear(),
      }),
      ...experimentProperties,
    });
  });
}
