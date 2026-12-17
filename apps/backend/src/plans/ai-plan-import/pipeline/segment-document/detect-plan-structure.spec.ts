import { describe, expect, it } from 'vitest';
import {
  planStructureDoubtSchema,
  proposedReadingChoices,
} from '../../models/import-question';
import { applyReadingChoices } from '../apply-reading-choices';
import { buildPage } from '../document/document-page';
import { detectPlanStructureDoubt } from './detect-plan-structure';
import { buildUnit, DocumentUnit } from './document-unit';

const NUMEROS = ['1.1.1', '1.1.2', '1.2.1', '2.1.1', '2.1.2', '3.1.1', '3.1.2'];

const fiche = (numero: string, headingPath: string[]): DocumentUnit =>
  buildUnit(
    [{ text: `Mesure ${numero}`, pageIndex: 4 }],
    headingPath,
    'fiche',
    { title: `${numero} Accompagner` }
  );

// Les titres que la page donne aux numéros 1, 1.1 et 2 ; rien pour l'axe 3.
const pages = [
  buildPage(0, [
    { text: 'Axe 1 : Mobilités' },
    { text: '1.1 Réduire la dépendance à la voiture' },
    { text: 'Axe 2 : Logements' },
  ]),
];

const sousUneRubrique = NUMEROS.map((numero) =>
  fiche(numero, ['PROGRAMMATION 2027–2032', 'MESURES OPÉRATIONNELLES'])
);

describe('detectPlanStructureDoubt', () => {
  it('doute quand un même axe réunit des fiches numérotées dans plusieurs', () => {
    const doubt = detectPlanStructureDoubt(sousUneRubrique, pages);

    expect(planStructureDoubtSchema.parse(doubt)).toEqual(doubt);
    expect(doubt).toMatchObject({
      proposed: 'numbering',
      actions: { exampleTitle: '1.1.1 Accompagner', examplePage: 5, count: 7 },
      readings: {
        numbering: {
          axes: { exampleTitle: '1 Mobilités', examplePage: 1, count: 3 },
          sousAxes: { count: 1 },
        },
        headings: {
          axes: { exampleTitle: 'PROGRAMMATION 2027–2032', count: 1 },
          sousAxes: { exampleTitle: 'MESURES OPÉRATIONNELLES', count: 1 },
        },
      },
    });
  });

  it('doute quand l’axe porte un autre numéro que ses fiches', () => {
    const units = NUMEROS.map((numero) =>
      fiche(numero, [numero.startsWith('1') ? '4 Énergie' : '2 Logements'])
    );

    expect(detectPlanStructureDoubt(units, pages)).not.toBeNull();
  });

  it.each([
    [
      'des axes numérotés comme leurs fiches',
      NUMEROS.map((numero) => fiche(numero, [`${numero[0]} Axe`])),
    ],
    [
      'un thème sans numéro par groupe de fiches',
      NUMEROS.map((numero) =>
        fiche(numero, [`THÈME ${'ABC'[+numero[0] - 1]}`])
      ),
    ],
    [
      'des fiches sans numéro',
      NUMEROS.map((_, index) =>
        buildUnit([{ text: 'x', pageIndex: 0 }], ['MÊME AXE'], 'fiche', {
          title: `Action ${index}`,
        })
      ),
    ],
    ['trop peu de fiches', sousUneRubrique.slice(0, 5)],
  ])('ne demande rien pour %s', (_cas, units) => {
    expect(detectPlanStructureDoubt(units, pages)).toBeNull();
  });
});

describe('la réponse sur la structure', () => {
  const section = buildUnit(
    [{ text: 'Chiffrage en cours', pageIndex: 3 }],
    ['PROGRAMMATION 2027–2032'],
    'section'
  );
  const units = [section, ...sousUneRubrique];
  const doubt = detectPlanStructureDoubt(units, pages);

  it('range chaque fiche par son numéro, et les rubriques ne sont plus des axes', () => {
    const read = applyReadingChoices(
      units,
      null,
      proposedReadingChoices(doubt ? [doubt] : [])
    );

    expect(read?.map(({ headingPath }) => headingPath)).toEqual([
      [],
      ['1 Mobilités', '1.1 Réduire la dépendance à la voiture'],
      ['1 Mobilités', '1.1 Réduire la dépendance à la voiture'],
      ['1 Mobilités'],
      ['2 Logements'],
      ['2 Logements'],
      ['3'],
      ['3'],
    ]);
  });

  it('garde les titres du document quand l’utilisateur les préfère', () => {
    expect(
      applyReadingChoices(units, null, {
        planStructure: {
          structure: 'headings',
          numbering: doubt?.numbering ?? { axes: [], sousAxes: [] },
        },
      })
    ).toBe(units);
  });
});
