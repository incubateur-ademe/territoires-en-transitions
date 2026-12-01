import { COLLECTIVITE_SOURCE_ID } from '@tet/domain/indicateurs';
import { countBy, uniq, uniqBy } from 'es-toolkit';
import { isSourceTrajectoire } from './use-indicateur-sources';

type RankedSource = Readonly<{ source: string; ordreAffichage: number | null }>;

type SourceWithValeurs = RankedSource &
  Readonly<{ valeurs: readonly Readonly<{ valeur?: number | null }>[] }>;

export type EnfantSourcesChoice = Readonly<{
  segmentations: readonly string[];
  sources: readonly RankedSource[];
}>;

type SourceCoverage = Readonly<{ source: RankedSource; enfantsCount: number }>;

const isCollectivite = ({ source }: RankedSource): boolean =>
  source === COLLECTIVITE_SOURCE_ID;

const compareByOrdreAffichage = (
  { ordreAffichage: a }: RankedSource,
  { ordreAffichage: b }: RankedSource
): number => {
  if (a === b) return 0;
  if (a === null) return 1;
  if (b === null) return -1;
  return a - b;
};

const compareByCoverage = (a: SourceCoverage, b: SourceCoverage): number =>
  b.enfantsCount - a.enfantsCount ||
  Number(isCollectivite(b.source)) - Number(isCollectivite(a.source)) ||
  compareByOrdreAffichage(a.source, b.source);

export const listSourcesWithValeurs = <T extends SourceWithValeurs>({
  sources,
  avecSecteursSNBC,
}: {
  sources: readonly T[];
  avecSecteursSNBC: boolean;
}): T[] =>
  sources.filter(
    ({ source, valeurs }) =>
      valeurs.some(({ valeur }) => valeur != null) &&
      (!isSourceTrajectoire(source) || avecSecteursSNBC)
  );

const toCoverages = (
  enfants: readonly EnfantSourcesChoice[]
): SourceCoverage[] => {
  const sourcesByEnfant = enfants.flatMap(({ sources }) =>
    uniqBy(sources, ({ source }) => source)
  );
  const enfantsCountBySource = countBy(sourcesByEnfant, ({ source }) => source);
  return uniqBy(sourcesByEnfant, ({ source }) => source).map((source) => ({
    source,
    enfantsCount: enfantsCountBySource[source.source],
  }));
};

export const pickSourceBySegmentation = (
  enfants: readonly EnfantSourcesChoice[]
): ReadonlyMap<string, string> =>
  new Map(
    uniq(enfants.flatMap(({ segmentations }) => segmentations)).flatMap(
      (segmentation) => {
        const best = toCoverages(
          enfants.filter(({ segmentations }) =>
            segmentations.includes(segmentation)
          )
        ).toSorted(compareByCoverage)[0];
        return best === undefined
          ? []
          : [[segmentation, best.source.source] as const];
      }
    )
  );
