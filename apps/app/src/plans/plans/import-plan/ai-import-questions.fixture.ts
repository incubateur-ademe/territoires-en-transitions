import type { DoubtOf } from './ai-import-questions.model';

/** Un document qui titre ses fiches et détaille leurs étapes. */
export const actionLevelDoubt: DoubtOf<'action-level'> = {
  kind: 'action-level',
  axes: {
    exampleTitle: 'Limiter les déchets verts',
    examplePage: 31,
    count: 5,
  },
  fiches: {
    exampleTitle: 'Accompagner les habitants vers le jardinage au naturel',
    examplePage: 37,
    count: 16,
  },
  fichesWithEtapes: 16,
  etapes: {
    exampleTitle: 'Diagnostiquer et orienter',
    examplePage: 37,
    count: 54,
  },
  proposed: 'fiche',
};

/** Une synthèse qui réunit quatre thèmes écrits au-dessus des fiches. */
export const themeGroupingDoubt: DoubtOf<'theme-grouping'> = {
  kind: 'theme-grouping',
  groups: [
    {
      label: 'BIODÉCHETS : RESTES ALIMENTAIRES ET VÉGÉTAUX',
      labelPage: 3,
      variants: [
        {
          theme: 'BIODECHETS (végétaux)',
          fiches: 3,
          exampleTitle: 'Promouvoir le broyage des végétaux',
          page: 28,
        },
        {
          theme: 'BIODECHETS (alimentaires)',
          fiches: 2,
          exampleTitle: 'Développer le compostage partagé',
          page: 31,
        },
      ],
    },
  ],
  proposed: 'grouped',
};

/** Un récapitulatif qui liste plus d'actions que le document n'a de fiches. */
export const actionsWithoutFicheDoubt: DoubtOf<'actions-without-fiche'> = {
  kind: 'actions-without-fiche',
  listed: 51,
  withFiche: 24,
  withoutFiche: 27,
  example: {
    title:
      'Action à poursuivre 1 : Soutenir la mise en œuvre des Plans Nationaux',
    page: 48,
  },
  tablePages: [49, 48],
  proposed: 'all',
};

/** Des rubriques de fiche prises pour des axes, que les numéros contredisent. */
export const planStructureDoubt: DoubtOf<'plan-structure'> = {
  kind: 'plan-structure',
  actions: {
    exampleTitle: '1.1.1 Organiser le territoire',
    examplePage: 9,
    count: 234,
  },
  readings: {
    numbering: {
      axes: {
        exampleTitle: '1 Développer les mobilités durables',
        examplePage: 7,
        count: 9,
      },
      sousAxes: {
        exampleTitle: '1.1 Réduire la dépendance à la voiture',
        examplePage: 9,
        count: 61,
      },
    },
    headings: {
      axes: {
        exampleTitle: 'PROGRAMMATION 2027–2032',
        examplePage: 8,
        count: 1,
      },
      sousAxes: null,
    },
  },
  numbering: {
    axes: [
      { number: '1', label: '1 Développer les mobilités durables' },
      { number: '2', label: '2 Rénover les logements' },
    ],
    sousAxes: [
      { number: '1.1', label: '1.1 Réduire la dépendance à la voiture' },
    ],
  },
  proposed: 'numbering',
};
