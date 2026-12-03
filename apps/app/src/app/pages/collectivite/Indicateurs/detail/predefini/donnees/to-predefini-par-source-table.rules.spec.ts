import type { SousIndicateurTableRow } from '@/app/indicateurs/sous-indicateurs/sous-indicateurs-table.rules';
import { IndicateurPeriodes } from '@tet/domain/indicateurs';
import { describe, expect, it } from 'vitest';
import {
  filterRowsBySegmentation,
  listIncoherentDetailSums,
  listSourceGroups,
  toGroupRowKey,
  toGroupTotalCells,
  toGroupedTreeRows,
  toRowsOfSource,
} from './to-predefini-par-source-table.rules';

const toRow = ({
  rowKey,
  parentRowKey = null,
  indicateurId,
  depth = 0,
  categoryNames = [],
  isExpandable = false,
}: {
  rowKey: string;
  parentRowKey?: string | null;
  indicateurId: number;
  depth?: number;
  categoryNames?: readonly string[];
  isExpandable?: boolean;
}): SousIndicateurTableRow => ({
  rowKey,
  parentRowKey,
  isExpandable,
  indicateurId,
  label: `Indicateur ${indicateurId}`,
  color: 'primary-9',
  depth,
  categoryNames,
  cells: [],
});

describe('filterRowsBySegmentation', () => {
  const rows = [
    toRow({
      rowKey: '1/2',
      indicateurId: 2,
      categoryNames: ['secteur'],
      isExpandable: true,
    }),
    toRow({
      rowKey: '1/2/4',
      parentRowKey: '1/2',
      indicateurId: 4,
      depth: 1,
      categoryNames: [],
    }),
    toRow({ rowKey: '1/3', indicateurId: 3, categoryNames: ['vecteur'] }),
  ];

  it('ne garde que les sous-indicateurs du type choisi avec tous leurs descendants', () => {
    expect(
      filterRowsBySegmentation({ rows, segmentation: 'secteur' }).map(
        ({ rowKey }) => rowKey
      )
    ).toEqual(['1/2', '1/2/4']);
  });

  it('garde les autres sous-indicateurs quand on choisit vecteur', () => {
    expect(
      filterRowsBySegmentation({ rows, segmentation: 'vecteur' }).map(
        ({ rowKey }) => rowKey
      )
    ).toEqual(['1/3']);
  });

  it("garde toutes les lignes quand aucune segmentation n'est choisie", () => {
    expect(filterRowsBySegmentation({ rows, segmentation: undefined })).toEqual(
      rows
    );
  });
});

describe('listSourceGroups', () => {
  const labels = { collectivite: 'Collectivité', moyenne: 'Moyenne' };

  it('place la collectivité en premier puis les sources du parent dans leur ordre', () => {
    const groups = listSourceGroups({
      parentSources: [
        { key: 'k-atmo', sourceId: 'atmo', label: 'Atmo' },
        { key: 'k-collectivite', sourceId: 'collectivite', label: 'x' },
        { key: 'k-snbc3', sourceId: 'snbc3', label: 'SNBC3' },
      ],
      childrenOpenData: [],
      labels,
    });

    expect(groups).toEqual([
      {
        key: 'k-collectivite',
        sourceId: 'collectivite',
        label: 'Collectivité',
      },
      {
        key: 'k-atmo',
        sourceId: 'atmo',
        label: 'Atmo',
      },
      {
        key: 'k-snbc3',
        sourceId: 'snbc3',
        label: 'SNBC3',
      },
    ]);
  });

  it('garde une ligne collectivité même quand le parent n’a aucune valeur propre', () => {
    const [first] = listSourceGroups({
      parentSources: [],
      childrenOpenData: [],
      labels,
    });

    expect(first).toEqual({
      key: 'collectivite',
      sourceId: 'collectivite',
      label: 'Collectivité',
    });
  });

  it('ajoute à la suite les sources que seuls les sous-indicateurs portent, sans doublon', () => {
    const groups = listSourceGroups({
      parentSources: [{ key: 'k-atmo', sourceId: 'atmo', label: 'Atmo' }],
      childrenOpenData: [
        {
          sources: [
            { id: 'atmo', label: 'Atmo', valeurs: [] },
            { id: 'insee', label: 'INSEE', valeurs: [] },
          ],
          moyenne: null,
        },
        {
          sources: [{ id: 'insee', label: 'INSEE', valeurs: [] }],
          moyenne: { valeurs: [{ dateValeur: '2020-01-01', valeur: 1 }] },
        },
      ],
      labels,
    });

    expect(groups.map(({ sourceId }) => sourceId)).toEqual([
      'collectivite',
      'atmo',
      'insee',
      'moyenne',
    ]);
  });
});

describe('toRowsOfSource', () => {
  const rows = [
    toRow({ rowKey: '1/2', indicateurId: 2 }),
    toRow({ rowKey: '1/3', indicateurId: 3 }),
  ];
  const openData = new Map([
    [
      2,
      {
        sources: [
          {
            id: 'atmo',
            label: 'Atmo',
            valeurs: [
              { dateValeur: '2020-01-01', resultat: 12, objectif: null },
            ],
          },
        ],
        moyenne: { valeurs: [{ dateValeur: '2021-01-01', valeur: 7 }] },
      },
    ],
  ]);

  it('remplace les cellules de chaque ligne par les valeurs de la source', () => {
    const [first, second] = toRowsOfSource({
      rows,
      openDataByIndicateurId: openData,
      sourceId: 'atmo',
    });

    expect(first.cells).toEqual([
      {
        dateValeur: '2020-01-01',
        resultat: { status: 'value', valeur: 12 },
        objectif: { status: 'empty' },
      },
    ]);
    expect(second.cells).toEqual([]);
  });

  it('lit la moyenne comme un résultat', () => {
    const [first] = toRowsOfSource({
      rows,
      openDataByIndicateurId: openData,
      sourceId: 'moyenne',
    });

    expect(first.cells).toEqual([
      {
        dateValeur: '2021-01-01',
        resultat: { status: 'value', valeur: 7 },
        objectif: { status: 'empty' },
      },
    ]);
  });
});

describe('toGroupedTreeRows', () => {
  const rows = [
    toRow({ rowKey: '1/2', indicateurId: 2, isExpandable: true }),
    toRow({
      rowKey: '1/2/4',
      parentRowKey: '1/2',
      indicateurId: 4,
      depth: 1,
    }),
  ];
  const groups = [
    { key: 'collectivite', label: 'Collectivité' },
    { key: 'atmo', label: 'Atmo' },
  ].map((group) => ({
    ...group,
    sourceId: group.key,
  }));

  const tree = toGroupedTreeRows({ groups, rowsOfGroup: () => rows });

  it('place une ligne de source puis ses sous-indicateurs, pour chaque source', () => {
    expect(tree.rows.map(({ rowKey }) => rowKey)).toEqual([
      toGroupRowKey('collectivite'),
      'collectivite|1/2',
      'collectivite|1/2/4',
      toGroupRowKey('atmo'),
      'atmo|1/2',
      'atmo|1/2/4',
    ]);
  });

  it('rattache les sous-indicateurs de premier niveau à leur ligne de source', () => {
    const atmoFirst = tree.rows.find(({ rowKey }) => rowKey === 'atmo|1/2');
    const atmoSecond = tree.rows.find(({ rowKey }) => rowKey === 'atmo|1/2/4');

    expect(atmoFirst?.parentRowKey).toBe(toGroupRowKey('atmo'));
    expect(atmoSecond?.parentRowKey).toBe('atmo|1/2');
  });

  it('décale les sous-indicateurs d’un niveau sous la ligne de source', () => {
    expect(tree.rows.find(({ rowKey }) => rowKey === 'atmo|1/2/4')?.depth).toBe(
      2
    );
  });

  it('une ligne de source est dépliable et sans rattachement', () => {
    const group = tree.rows.find(
      ({ rowKey }) => rowKey === toGroupRowKey('atmo')
    );

    expect(group).toMatchObject({ isExpandable: true, parentRowKey: null });
  });

  it('retrouve la source de chaque ligne', () => {
    expect(tree.groupKeyByRowKey.get('atmo|1/2/4')).toBe('atmo');
    expect(tree.groupKeyByRowKey.get(toGroupRowKey('collectivite'))).toBe(
      'collectivite'
    );
  });
});

describe('listIncoherentDetailSums', () => {
  const periode = IndicateurPeriodes.fromYear(2022);
  const toCell = (resultat: number | null, objectif: number | null) => ({
    resultat:
      resultat === null
        ? ({ status: 'empty' } as const)
        : ({ status: 'value', valeur: resultat } as const),
    objectif:
      objectif === null
        ? ({ status: 'empty' } as const)
        : ({ status: 'value', valeur: objectif } as const),
  });
  const toChild = (
    indicateurId: number,
    cells: {
      dateValeur: string;
      resultat: number | null;
      objectif: number | null;
    }[]
  ): SousIndicateurTableRow => ({
    ...toRow({ rowKey: `1/${indicateurId}`, indicateurId }),
    cells: cells.map(({ dateValeur, resultat, objectif }) => ({
      dateValeur,
      ...toCell(resultat, objectif),
    })),
  });

  it('signale, par champ, la somme du détail quand elle ne correspond pas à la valeur du parent', () => {
    expect(
      listIncoherentDetailSums({
        parentValeurs: { resultat: 100, objectif: 80 },
        childRows: [
          toChild(2, [
            { dateValeur: '2022-01-01', resultat: 60, objectif: 90 },
          ]),
          toChild(3, [
            { dateValeur: '2022-06-30', resultat: 30, objectif: null },
          ]),
        ],
        periode,
        periodicite: 'annuelle',
      })
    ).toEqual({
      resultat: { sum: 90, isComplete: true },
      objectif: { sum: 90, isComplete: false },
    });
  });

  it('ne signale rien quand le parent est la somme du détail', () => {
    expect(
      listIncoherentDetailSums({
        parentValeurs: { resultat: 100, objectif: null },
        childRows: [
          toChild(2, [
            { dateValeur: '2022-01-01', resultat: 60, objectif: null },
          ]),
          toChild(3, [
            { dateValeur: '2022-01-01', resultat: 40, objectif: null },
          ]),
        ],
        periode,
        periodicite: 'annuelle',
      })
    ).toEqual({});
  });

  it("ignore les valeurs d'une autre période", () => {
    expect(
      listIncoherentDetailSums({
        parentValeurs: { resultat: 100, objectif: null },
        childRows: [
          toChild(2, [
            { dateValeur: '2021-01-01', resultat: 5, objectif: null },
          ]),
        ],
        periode,
        periodicite: 'annuelle',
      })
    ).toEqual({});
  });
});

describe('toGroupTotalCells', () => {
  const periode = IndicateurPeriodes.fromYear(2022);
  const toChild = (
    indicateurId: number,
    resultat: number | null,
    objectif: number | null
  ): SousIndicateurTableRow => ({
    ...toRow({ rowKey: `1/${indicateurId}`, indicateurId }),
    cells: [
      {
        dateValeur: '2022-01-01',
        resultat:
          resultat === null
            ? { status: 'empty' }
            : { status: 'value', valeur: resultat },
        objectif:
          objectif === null
            ? { status: 'empty' }
            : { status: 'value', valeur: objectif },
      },
    ],
  });

  it('additionne le détail quand tous les sous-indicateurs ont une valeur', () => {
    expect(
      toGroupTotalCells({
        childRows: [toChild(2, 60, 5), toChild(3, 40.5, 6)],
        periode,
        periodicite: 'annuelle',
      })
    ).toEqual({
      resultat: { status: 'value', valeur: 100.5 },
      objectif: { status: 'value', valeur: 11 },
    });
  });

  it('signale les sous-indicateurs manquants quand le détail est incomplet', () => {
    expect(
      toGroupTotalCells({
        childRows: [toChild(2, 60, null), toChild(3, null, null)],
        periode,
        periodicite: 'annuelle',
      })
    ).toEqual({
      resultat: {
        status: 'incomplete',
        filledCount: 1,
        expectedCount: 2,
        missingLabels: ['Indicateur 3'],
      },
      objectif: { status: 'empty' },
    });
  });

  it('ne calcule rien sans sous-indicateur', () => {
    expect(
      toGroupTotalCells({ childRows: [], periode, periodicite: 'annuelle' })
    ).toEqual({ resultat: { status: 'empty' }, objectif: { status: 'empty' } });
  });
});
