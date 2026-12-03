export const SEGMENTATIONS = [
  'vecteur_filiere',
  'secteur',
  'vecteur',
  'filiere',
  'autre',
] as const;

export type Segmentation = (typeof SEGMENTATIONS)[number];

export const SEGMENTATION_AUTRE = 'autre' satisfies Segmentation;

type EnfantCategories = Readonly<{ categoryNames: readonly string[] }>;

type CategoryNamesById = Readonly<
  Record<number, readonly string[] | undefined>
>;

type RattacheLink = Readonly<{ id: number; parentId: number }>;

const isSegmentation = (name: string): name is Segmentation =>
  SEGMENTATIONS.some((segmentation) => segmentation === name);

const listSegmentationsOf = ({
  categoryNames,
}: EnfantCategories): Segmentation[] => {
  const segmentations = categoryNames.filter(isSegmentation);
  return segmentations.length > 0 ? segmentations : [SEGMENTATION_AUTRE];
};

export const isInSegmentation = (
  enfant: EnfantCategories,
  segmentation: Segmentation
): boolean => listSegmentationsOf(enfant).includes(segmentation);

export const listSegmentationsOfEnfants = (
  enfants: readonly EnfantCategories[]
): Segmentation[] => {
  const segmentationsOfEnfants = new Set(enfants.flatMap(listSegmentationsOf));
  return SEGMENTATIONS.filter((segmentation) =>
    segmentationsOfEnfants.has(segmentation)
  );
};

export const pickDefaultSegmentation = (
  segmentations: readonly Segmentation[]
): Segmentation | undefined =>
  SEGMENTATIONS.find((segmentation) => segmentations.includes(segmentation));

export const resolveSegmentation = ({
  availableSegmentations,
  requestedSegmentation,
}: {
  availableSegmentations: readonly Segmentation[];
  requestedSegmentation: string | undefined;
}): Segmentation | undefined =>
  availableSegmentations.find(
    (segmentation) => segmentation === requestedSegmentation
  ) ?? pickDefaultSegmentation(availableSegmentations);

const toEnfantCategories = (
  categoryNamesById: CategoryNamesById,
  { id }: RattacheLink
): EnfantCategories => ({ categoryNames: categoryNamesById[id] ?? [] });

const listKeptIds = ({
  parentId,
  segmentation,
  rattaches,
  categoryNamesById,
  visitedIds,
}: {
  parentId: number;
  segmentation: Segmentation | undefined;
  rattaches: readonly RattacheLink[];
  categoryNamesById: CategoryNamesById;
  visitedIds: ReadonlySet<number>;
}): number[] => {
  if (visitedIds.has(parentId)) {
    return [];
  }
  const enfants = rattaches.filter(
    (rattache) => rattache.parentId === parentId
  );
  const keptSegmentation =
    segmentation ??
    pickDefaultSegmentation(
      listSegmentationsOfEnfants(
        enfants.map((enfant) => toEnfantCategories(categoryNamesById, enfant))
      )
    );
  if (keptSegmentation === undefined) {
    return [];
  }
  const descendantVisitedIds = new Set([...visitedIds, parentId]);
  return enfants
    .filter((enfant) =>
      isInSegmentation(
        toEnfantCategories(categoryNamesById, enfant),
        keptSegmentation
      )
    )
    .flatMap(({ id }) => [
      id,
      ...listKeptIds({
        parentId: id,
        segmentation: undefined,
        rattaches,
        categoryNamesById,
        visitedIds: descendantVisitedIds,
      }),
    ]);
};

export const filterRattachesOfSegmentation = <Rattache extends RattacheLink>({
  parentId,
  rattaches,
  categoryNamesById,
  segmentation,
}: {
  parentId: number;
  rattaches: readonly Rattache[];
  categoryNamesById: CategoryNamesById;
  segmentation: Segmentation;
}): Rattache[] => {
  const keptIds = new Set(
    listKeptIds({
      parentId,
      segmentation,
      rattaches,
      categoryNamesById,
      visitedIds: new Set(),
    })
  );
  return rattaches.filter(({ id }) => keptIds.has(id));
};
