const YEARS_AFTER_LAST_VALEUR = 5;

type DatedValeur = Readonly<{
  dateValeurISO: string;
  valeur?: number | null;
}>;

type ChartSources = Readonly<{
  sources: readonly Readonly<{ valeurs: readonly DatedValeur[] }>[];
}>;

type ChartValeurs = Readonly<{
  resultats: ChartSources;
  objectifs?: ChartSources;
  segments?: readonly Readonly<{
    source: Readonly<{ valeurs: readonly DatedValeur[] }>;
  }>[];
  references?: readonly Readonly<{ source?: unknown }>[];
}>;

const isDatedValeur = (value: unknown): value is DatedValeur =>
  typeof value === 'object' &&
  value !== null &&
  'dateValeurISO' in value &&
  typeof value.dateValeurISO === 'string';

const listYearsWithValeur = (valeurs: readonly DatedValeur[]): number[] =>
  valeurs
    .filter(({ valeur }) => valeur != null)
    .map(({ dateValeurISO }) => Number(dateValeurISO.slice(0, 4)));

const listSourcesYears = ({ sources }: ChartSources): number[] =>
  sources.flatMap(({ valeurs }) => listYearsWithValeur(valeurs));

const listReferenceYears = ({ source }: Readonly<{ source?: unknown }>) =>
  Array.isArray(source)
    ? listYearsWithValeur(source.filter(isDatedValeur))
    : [];

export const toTimeAxisMax = ({
  resultats,
  objectifs = { sources: [] },
  segments = [],
  references = [],
}: ChartValeurs): number | undefined => {
  const years = [
    ...listSourcesYears(resultats),
    ...listSourcesYears(objectifs),
    ...segments.flatMap(({ source }) => listYearsWithValeur(source.valeurs)),
    ...references.flatMap(listReferenceYears),
  ];
  return years.length === 0
    ? undefined
    : Date.UTC(Math.max(...years) + YEARS_AFTER_LAST_VALEUR, 0, 1);
};
