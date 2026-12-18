import { groupBy, maxBy, orderBy } from 'es-toolkit';
import type {
  ActionLevel,
  DocumentLevel,
  PlanStructureDoubt,
  StructureNumbering,
} from '../../models/import-question';
import { DocumentPage } from '../document/document-page';
import { detectHeadings } from './detect-headings';
import { DocumentUnit } from './document-unit';

// En dessous, une structure étrange peut être celle d'un petit plan.
const MIN_NUMBERED_FICHES = 6;
// Un quart des fiches mal rangées : la lecture des titres ne tient plus.
const MISPLACED_SHARE = 0.25;
const LEADING_NUMBER = /^(\d{1,3}(?:\.\d{1,3})*)(?=\s|$)/u;

/**
 * Le doute sur ce qui est un axe et un sous-axe : les numéros des fiches
 * contredisent les titres au-dessus d'elles. Un « axe » qui réunit les fiches
 * 1.1.1, 2.3.2 et 5.1.4, ou l'axe 4 qui contient la fiche 2.1, n'est sans
 * doute pas un axe. Sans numéros, rien ne permet de proposer une autre
 * lecture : pas de question.
 */
export const detectPlanStructureDoubt = (
  units: DocumentUnit[],
  pages: DocumentPage[]
): PlanStructureDoubt | null => {
  const fiches = units.filter(
    (unit) => unit.kind === 'fiche' && !unit.continued
  );
  const numbered = fiches.flatMap((unit) => {
    const numbers = numbersOf(unit.title);
    return numbers ? [{ unit, ...numbers }] : [];
  });
  if (
    numbered.length < MIN_NUMBERED_FICHES ||
    numbered.length * 2 < fiches.length ||
    new Set(numbered.map(({ axe }) => axe)).size < 2
  ) {
    return null;
  }

  // Une fiche mal rangée aux deux niveaux ne compte qu'une fois.
  const misplaced = new Set([
    ...misplacedUnder(
      numbered.map(({ unit, axe }) => ({
        unit,
        titles: unit.headingPath.slice(0, 1),
        number: axe,
      }))
    ),
    ...misplacedUnder(
      numbered.flatMap(({ unit, sousAxe }) =>
        sousAxe && unit.headingPath.length > 1
          ? [{ unit, titles: unit.headingPath.slice(0, 2), number: sousAxe }]
          : []
      )
    ),
  ]);
  if (misplaced.size < numbered.length * MISPLACED_SHARE) {
    return null;
  }

  const titles = titlesByNumber(pages);
  const levelOf = (numbers: (string | null)[]) =>
    distinct(numbers).map((number) => ({
      number,
      label: titles.get(number)?.label ?? number,
      page: titles.get(number)?.page,
    }));
  const axes = levelOf(numbered.map(({ axe }) => axe));
  const sousAxes = levelOf(numbered.map(({ sousAxe }) => sousAxe)).filter(
    ({ label, number }) => label !== number
  );
  const [first] = numbered;

  return {
    kind: 'plan-structure',
    actions: {
      exampleTitle: first.unit.title ?? '',
      examplePage: first.unit.pageStart + 1,
      count: fiches.length,
    },
    readings: {
      numbering: {
        axes: describe(
          axes.map(({ label, number, page }) => ({
            label: label === number ? `Axe ${number}` : label,
            page: page ?? first.unit.pageStart + 1,
          }))
        ),
        sousAxes: describe(
          sousAxes.map(({ label, page }) => ({
            label,
            page: page ?? first.unit.pageStart + 1,
          }))
        ),
      },
      headings: {
        axes: describe(labelsAt(fiches, 0)),
        sousAxes: describe(labelsAt(fiches, 1)),
      },
    },
    numbering: {
      axes: axes.map(({ number, label }) => ({ number, label })),
      sousAxes: sousAxes.map(({ number, label }) => ({ number, label })),
    },
    proposed: 'numbering',
  };
};

/**
 * Range chaque fiche numérotée sous l'axe et le sous-axe que dit son numéro.
 * Lue à l'étape, la fiche est le sous-axe de ses étapes : elle le reste, et les
 * emmène dans son axe.
 */
export const placeByNumbering = (
  units: DocumentUnit[],
  { axes, sousAxes }: StructureNumbering,
  actionLevel: ActionLevel
): DocumentUnit[] => {
  const axeLabels = new Map(axes.map(({ number, label }) => [number, label]));
  const sousAxeLabels = new Map(
    sousAxes.map(({ number, label }) => [number, label])
  );
  const known = new Set(axeLabels.values());
  const ficheAbove = (unit: DocumentUnit | undefined): string | undefined => {
    const label =
      actionLevel === 'etape' ? unit?.headingPath.at(-1) : undefined;
    const number = leadingNumber(label);
    return number?.includes('.') && !sousAxeLabels.has(number)
      ? label
      : undefined;
  };

  return units.map((unit, index) => {
    const title = unit.kind === 'fiche' ? unit.title : undefined;
    const fiche = ficheAbove(unit);
    if (fiche && !outranks(title, fiche)) {
      const axe = axeLabels.get(numbersOf(fiche)?.axe ?? '');
      if (axe) {
        return { ...unit, headingPath: [axe, fiche] };
      }
    }
    const numbers = numbersOf(title) ?? numbersOf(openedFiche(unit, index));
    const axe = numbers && axeLabels.get(numbers.axe);
    if (numbers && axe) {
      const sousAxe =
        title && numbers.sousAxe && sousAxeLabels.get(numbers.sousAxe);
      return { ...unit, headingPath: sousAxe ? [axe, sousAxe] : [axe] };
    }
    // Les titres écartés ne doivent plus passer pour des axes au squelette.
    return unit.headingPath.length === 0 || known.has(unit.headingPath[0])
      ? unit
      : { ...unit, headingPath: [] };
  });

  /** La fiche lue comme sous-axe que cette section ouvre, avant ses étapes. */
  function openedFiche(unit: DocumentUnit, index: number): string | undefined {
    const fiche = ficheAbove(units[index + 1]);
    const opens =
      unit.kind !== 'fiche' &&
      fiche !== undefined &&
      unit.lines[0]?.text.includes(leadingNumber(fiche) ?? fiche);
    return opens ? fiche : undefined;
  }
};

/**
 * Une action sans étapes peut suivre un sous-axe mal lu (« 2.1.3 » sous
 * « 4.1 ») : son numéro, plus long sans prolonger le titre, dit mieux sa place.
 * Une étape, elle, suit sa fiche quel que soit son propre numéro.
 */
const outranks = (title: string | undefined, above: string): boolean => {
  const number = leadingNumber(title) ?? '';
  const aboveNumber = leadingNumber(above) ?? '';
  return (
    number.split('.').length > aboveNumber.split('.').length &&
    !number.startsWith(`${aboveNumber}.`)
  );
};

const leadingNumber = (title: string | undefined): string | undefined =>
  title?.match(LEADING_NUMBER)?.[1];

/** « 1.2.3 Titre » : l'axe 1, le sous-axe 1.2. « 1.2 Titre » : l'axe 1. */
const numbersOf = (
  title: string | undefined
): { axe: string; sousAxe: string | null } | null => {
  const parts = leadingNumber(title)?.split('.') ?? [];
  return parts.length < 2
    ? null
    : {
        axe: parts[0],
        sousAxe: parts.length > 2 ? parts.slice(0, 2).join('.') : null,
      };
};

/**
 * Les fiches dont le numéro contredit le titre qui les range : celui du titre
 * s'il en a un, sinon celui de la plupart des fiches qu'il réunit.
 */
const misplacedUnder = (
  placed: { unit: DocumentUnit; titles: string[]; number: string }[]
): DocumentUnit[] =>
  Object.values(
    groupBy(
      placed.filter(({ titles }) => titles.length > 0),
      ({ titles }) => titles.join(' > ')
    )
  ).flatMap((group) => {
    const own = group[0].titles.at(-1)?.match(LEADING_NUMBER)?.[1];
    const majority = maxBy(
      Object.values(groupBy(group, ({ number }) => number)),
      ({ length }) => length
    )?.[0].number;
    return group
      .filter(({ number }) => number !== (own ?? majority))
      .map(({ unit }) => unit);
  });

/** Le titre que le document donne à chaque numéro d'axe ou de sous-axe. */
const titlesByNumber = (
  pages: DocumentPage[]
): Map<string, { label: string; page: number }> => {
  const titles = new Map<string, { label: string; page: number }>();
  // « Orientation 2 » de l'axe 1 ne prend pas le numéro de l'axe 2.
  const axesFirst = orderBy(
    detectHeadings(pages),
    [({ match }) => (match.kind === 'axe' ? 0 : 1)],
    ['asc']
  );
  for (const { match, pageIndex } of axesFirst) {
    if (
      (match.kind === 'axe' || match.kind === 'orientation') &&
      match.number !== null &&
      match.title !== '' &&
      !titles.has(match.number)
    ) {
      titles.set(match.number, {
        label: `${match.number} ${match.title}`,
        page: pageIndex + 1,
      });
    }
  }
  return titles;
};

const labelsAt = (fiches: DocumentUnit[], depth: number) =>
  fiches.flatMap((unit) =>
    unit.headingPath[depth] === undefined
      ? []
      : [{ label: unit.headingPath[depth], page: unit.pageStart + 1 }]
  );

const describe = (
  titles: { label: string; page: number }[]
): DocumentLevel | null =>
  titles.length === 0
    ? null
    : {
        exampleTitle: titles[0].label,
        examplePage: titles[0].page,
        count: new Set(titles.map(({ label }) => label)).size,
      };

const distinct = (numbers: (string | null)[]): string[] => [
  ...new Set(numbers.filter((number): number is string => number !== null)),
];
