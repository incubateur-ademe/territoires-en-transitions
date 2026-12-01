const YEARS_AFTER_LAST_RESULTAT = 5;

type DatedValeur = Readonly<{
  dateValeurISO: string;
  valeur?: number | null;
}>;

type ChartResultats = Readonly<{
  resultats: Readonly<{
    sources: readonly Readonly<{ valeurs: readonly DatedValeur[] }>[];
  }>;
  segments?: readonly Readonly<{
    source: Readonly<{ type: string; valeurs: readonly DatedValeur[] }>;
  }>[];
}>;

const listYearsWithValeur = (valeurs: readonly DatedValeur[]): number[] =>
  valeurs
    .filter(({ valeur }) => valeur != null)
    .map(({ dateValeurISO }) => Number(dateValeurISO.slice(0, 4)));

export const toTimeAxisMax = ({
  resultats,
  segments = [],
}: ChartResultats): number | undefined => {
  const years = [
    ...resultats.sources.flatMap(({ valeurs }) => listYearsWithValeur(valeurs)),
    ...segments
      .filter(({ source }) => source.type === 'resultat')
      .flatMap(({ source }) => listYearsWithValeur(source.valeurs)),
  ];
  return years.length === 0
    ? undefined
    : Date.UTC(Math.max(...years) + YEARS_AFTER_LAST_RESULTAT, 0, 1);
};
