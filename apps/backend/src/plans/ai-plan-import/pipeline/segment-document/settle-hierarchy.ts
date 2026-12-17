import type { DetectedHeading } from './detect-headings';
import type { HeadingMatch } from './heading-patterns';

const AXE_LEVEL = 1;
// En dessous, une ligne reprise peut n'être qu'un bandeau de page.
const MIN_PARENTS_OF_RUBRIC = 3;
const MIN_PROMOTED_AXES = 2;
const DOTTED_NUMBER = /\d+(?:\.\d+)+/gu;

/**
 * Ce que la suite des titres dit de leur niveau, et qu'une ligne seule ne dit
 * pas : une rubrique n'est pas un axe, et le premier niveau numéroté en est un
 * quel que soit son nom.
 */
export const settleHierarchy = (
  headings: DetectedHeading[]
): { headings: DetectedHeading[]; isRubric: (title: string) => boolean } => {
  const isRubric = rubricsOf(headings);
  const withoutRubrics = headings.filter(
    ({ match }) => match.kind !== 'majuscules' || !isRubric(match.title)
  );
  return {
    headings: completeAxeTitles(
      promoteTopLevelToAxes(dropAnnouncedSousAxes(withoutRubrics))
    ),
    isRubric,
  };
};

/**
 * « Fiche 1.1 – … » au sommaire, puis « 1.1 … » en titre au-dessus des mesures
 * 1.1.1, 1.1.2 : le sommaire annonce un sous-axe, pas une action.
 */
const dropAnnouncedSousAxes = (
  headings: DetectedHeading[]
): DetectedHeading[] => {
  const parents = new Set(
    headings.flatMap(
      ({ match }) => match.number?.match(/^(\d+\.\d+)\.\d/u)?.[1] ?? []
    )
  );
  const lastSousAxe = new Map<string, number>();
  headings.forEach(({ match }, index) => {
    if (match.kind === 'orientation' && parents.has(match.number ?? '')) {
      lastSousAxe.set(match.number as string, index);
    }
  });
  return headings.filter(
    ({ match }, index) =>
      match.kind !== 'fiche' ||
      index > (lastSousAxe.get(match.number ?? '') ?? -1)
  );
};

/**
 * « PROGRAMMATION 2027–2032 », « MESURES OPÉRATIONNELLES » : une ligne en
 * capitales qui revient sous des axes ou sous-axes numérotés différents est
 * une rubrique de leur gabarit. Un thème qui regroupe des fiches, lui, revient
 * sous le même parent.
 */
const rubricsOf = (
  headings: DetectedHeading[]
): ((title: string) => boolean) => {
  const parentsByTitle = new Map<string, Set<string>>();
  let parent: string | null = null;
  for (const { match } of headings) {
    if (isNumberedGroup(match)) {
      parent = match.number;
    } else if (match.kind === 'majuscules' && parent !== null) {
      const key = rubricKey(match.title);
      parentsByTitle.set(
        key,
        (parentsByTitle.get(key) ?? new Set<string>()).add(parent)
      );
    }
  }
  return (title) =>
    (parentsByTitle.get(rubricKey(title))?.size ?? 0) >= MIN_PARENTS_OF_RUBRIC;
};

const isNumberedGroup = (match: HeadingMatch): boolean =>
  (match.kind === 'axe' || match.kind === 'orientation') &&
  match.number !== null;

/** « PARAMÈTRE 1.1.1 1.1.2 » puis « PARAMÈTRE 1.2.1 » : la même rubrique. */
const rubricKey = (title: string): string =>
  title
    .replace(DOTTED_NUMBER, '')
    .toLowerCase()
    .replace(/œ/gu, 'oe')
    .replace(/\s+/gu, ' ')
    .trim();

/**
 * « Priorité 1 », « Orientation 2 », « Défi 3 » sont les axes d'un document
 * qui n'en nomme pas d'autres, quand sa numérotation le prouve : la plupart
 * des titres « 1.1 », « 1.1.1 » commencent par leurs numéros.
 */
const promoteTopLevelToAxes = (
  headings: DetectedHeading[]
): DetectedHeading[] => {
  const namesItsAxes = headings.some(
    ({ match }) => match.kind === 'axe' || /^axe(?!\p{L})/iu.test(match.title)
  );
  const isTopLevel = ({ match }: DetectedHeading) =>
    match.kind === 'orientation' && /^\d+$/u.test(match.number ?? '');
  const topNumbers = new Set(
    headings.filter(isTopLevel).map(({ match }) => match.number)
  );
  const nested = headings.flatMap(
    ({ match }) => match.number?.match(/^(\d+)\.\d/u)?.[1] ?? []
  );
  const parents = nested.filter((number) => topNumbers.has(number));
  if (
    namesItsAxes ||
    new Set(parents).size < MIN_PROMOTED_AXES ||
    parents.length * 2 <= nested.length
  ) {
    return headings;
  }
  return headings.map((heading) =>
    isTopLevel(heading)
      ? {
          ...heading,
          match: { ...heading.match, kind: 'axe', level: AXE_LEVEL },
        }
      : heading
  );
};

/** « PRIORITÉ 1 » seul en tête de partie prend le titre que lui donne le sommaire. */
const completeAxeTitles = (headings: DetectedHeading[]): DetectedHeading[] => {
  const titleByNumber = new Map<string, string>();
  for (const { match } of headings) {
    if (
      match.kind === 'axe' &&
      match.number !== null &&
      match.title !== '' &&
      !titleByNumber.has(match.number)
    ) {
      titleByNumber.set(match.number, match.title);
    }
  }
  return headings.map((heading) => {
    const { kind, number, title } = heading.match;
    const known =
      kind === 'axe' && title === '' && number !== null
        ? titleByNumber.get(number)
        : undefined;
    return known
      ? { ...heading, match: { ...heading.match, title: known } }
      : heading;
  });
};
