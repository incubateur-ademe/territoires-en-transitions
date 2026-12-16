import { useFeatureFlagVariant } from '@/app/utils/posthog/use-feature-flag-variant';
import {
  INDICATEURS_OBJECTIFS_LECTURES,
  IndicateursObjectifsLecture,
} from '@tet/domain/plans';
import { parseAsStringLiteral, useQueryState } from 'nuqs';

const LECTURE_EXPERIMENT = 'plan-suivi-indicateurs-objectifs-lecture';

/**
 * La lecture de l'avancement à afficher : celle de l'URL si elle est donnée,
 * pour comparer les deux sur un même plan, sinon celle du test A/B.
 *
 * `experimentProperties` rattache un événement à sa variante dans PostHog ;
 * vides quand la lecture n'a pas été tirée au sort, pour ne pas fausser le test.
 *
 * La variante est connue dès le premier affichage : le bloc attend son propre
 * flag, qui vient de la même requête.
 */
export function useIndicateursObjectifsLecture() {
  const [lectureUrl] = useQueryState(
    'indicateursLecture',
    parseAsStringLiteral(INDICATEURS_OBJECTIFS_LECTURES)
  );
  const { variant, isForced } = useFeatureFlagVariant(LECTURE_EXPERIMENT);

  const lecture: IndicateursObjectifsLecture =
    lectureUrl ?? (variant === 'test' ? 'tendance' : 'rythme-lineaire');
  const isLectureForcee = lectureUrl !== null || isForced;
  const experimentProperties: Record<string, string> =
    variant && !isLectureForcee
      ? { [`$feature/${LECTURE_EXPERIMENT}`]: variant }
      : {};

  return {
    lecture,
    isLectureForcee,
    /** Une lecture du test A/B, tirée au sort ou montrée en dev et preview */
    isInExperiment: variant !== null && lectureUrl === null,
    experimentProperties,
  };
}
