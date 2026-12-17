import { StatsPeriodicity } from './get-north-star-metric.input';
import { Stat } from './get-north-star-metric.output';

/**
 * Règles de la route `/api/stats` (spec de l'Accélérateur de la transition
 * écologique) : périodes calées sur leur début en UTC, semaines ISO (lundi),
 * valeurs non cumulées et périodes vides comblées à 0.
 */

/** Nombre de fiches créées sur une période, clé `YYYY-MM-DD` du début de période (UTC). */
export type PeriodCount = { periode: string; count: number };

/** Durée maximale de cache, même quand la période se termine plus tard. */
export const STATS_CACHE_MAX_AGE_SECONDS = 3600;

const PERIODICITY_LABELS: Record<StatsPeriodicity, string> = {
  day: 'jour',
  week: 'semaine',
  month: 'mois',
  year: 'an',
};

export function getNorthStarMetricDescription(
  periodicity: StatsPeriodicity
): string {
  return `Nombre de fiches action créées par ${PERIODICITY_LABELS[periodicity]}`;
}

/** `Date.UTC` lirait les années 0 à 99 comme 1900 à 1999 : `setUTCFullYear`
 * les garde telles quelles (cas d'un grand `since` annuel). */
function utcDate(year: number, month: number, day: number): Date {
  const date = new Date(0);
  date.setUTCFullYear(year, month, day);
  return date;
}

/** Début (00:00 UTC) de la période qui contient `date`. */
export function getPeriodStart(
  date: Date,
  periodicity: StatsPeriodicity
): Date {
  const year = date.getUTCFullYear();
  const month = date.getUTCMonth();
  const day = date.getUTCDate();
  switch (periodicity) {
    case 'day':
      return utcDate(year, month, day);
    case 'week': {
      // getUTCDay : 0 = dimanche. On revient au lundi précédent (ou au jour même).
      const daysSinceMonday = (date.getUTCDay() + 6) % 7;
      return utcDate(year, month, day - daysSinceMonday);
    }
    case 'month':
      return utcDate(year, month, 1);
    case 'year':
      return utcDate(year, 0, 1);
  }
}

/** Décale un début de période de `count` périodes (négatif pour reculer). */
export function addPeriods(
  periodStart: Date,
  periodicity: StatsPeriodicity,
  count: number
): Date {
  const year = periodStart.getUTCFullYear();
  const month = periodStart.getUTCMonth();
  const day = periodStart.getUTCDate();
  switch (periodicity) {
    case 'day':
      return utcDate(year, month, day + count);
    case 'week':
      return utcDate(year, month, day + 7 * count);
    case 'month':
      return utcDate(year, month + count, 1);
    case 'year':
      return utcDate(year + count, 0, 1);
  }
}

/**
 * Début de la première période renvoyée quand `since` est fourni : `since`
 * périodes, celle en cours comprise. `null` sans `since` (tout l'historique).
 */
export function getSeriesStart({
  now,
  periodicity,
  since,
}: {
  now: Date;
  periodicity: StatsPeriodicity;
  since?: number;
}): Date | null {
  if (since === undefined) {
    return null;
  }
  return addPeriods(
    getPeriodStart(now, periodicity),
    periodicity,
    -(since - 1)
  );
}

const toPeriodKey = (date: Date): string => date.toISOString().slice(0, 10);

const parsePeriodKey = (periode: string): Date =>
  new Date(`${periode}T00:00:00.000Z`);

/**
 * Série continue de la première période à la période en cours (incluse),
 * une valeur par période, 0 quand rien n'a été créé.
 *
 * - avec `since` : exactement `since` points ;
 * - sans `since` : depuis la période de la première fiche créée (ou
 *   seulement la période en cours s'il n'y en a aucune).
 */
export function buildStatsSeries({
  counts,
  now,
  periodicity,
  since,
}: {
  counts: PeriodCount[];
  now: Date;
  periodicity: StatsPeriodicity;
  since?: number;
}): Stat[] {
  const currentStart = getPeriodStart(now, periodicity);
  const countByPeriode = new Map(
    counts.map(({ periode, count }) => [periode, count])
  );

  const firstPeriode = counts
    .map(({ periode }) => periode)
    .sort()
    .at(0);
  const start =
    getSeriesStart({ now, periodicity, since }) ??
    // Une fiche créée après `now` (requête à cheval sur minuit) ne doit pas
    // faire commencer la série après la période en cours.
    new Date(
      Math.min(
        firstPeriode ? parsePeriodKey(firstPeriode).getTime() : Infinity,
        currentStart.getTime()
      )
    );

  const stats: Stat[] = [];
  for (
    let periodStart = start;
    periodStart.getTime() <= currentStart.getTime();
    periodStart = addPeriods(periodStart, periodicity, 1)
  ) {
    stats.push({
      value: countByPeriode.get(toPeriodKey(periodStart)) ?? 0,
      date: periodStart.getTime(),
    });
  }
  return stats;
}

/**
 * Durée de cache (`max-age`) : jamais au-delà de la fin de la période en
 * cours (spec), et plafonnée à une heure pour que la valeur de la période en
 * cours reste fraîche.
 */
export function getCacheMaxAgeSeconds({
  now,
  periodicity,
  sentAt = now,
}: {
  /** Instant de calcul de la série : fixe la période en cours. */
  now: Date;
  periodicity: StatsPeriodicity;
  /** Instant d'envoi de la réponse, après le comptage. */
  sentAt?: Date;
}): number {
  const nextPeriodStart = addPeriods(
    getPeriodStart(now, periodicity),
    periodicity,
    1
  );
  const secondsUntilPeriodEnd = Math.floor(
    (nextPeriodStart.getTime() - sentAt.getTime()) / 1000
  );
  return Math.max(
    0,
    Math.min(STATS_CACHE_MAX_AGE_SECONDS, secondsUntilPeriodEnd)
  );
}
