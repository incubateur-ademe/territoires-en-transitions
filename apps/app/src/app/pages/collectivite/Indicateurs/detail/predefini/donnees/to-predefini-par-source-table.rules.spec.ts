import type { SousIndicateurTableRow } from '@/app/indicateurs/sous-indicateurs/sous-indicateurs-table.rules';
import { describe, expect, it } from 'vitest';
import {
  filterRowsBySegmentation,
  listSourceGroups,
  toGroupRowKey,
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
        key: 'collectivite',
        sourceId: 'collectivite',
        label: 'Collectivité',
        hasParentValeurs: true,
      },
      {
        key: 'k-atmo',
        sourceId: 'atmo',
        label: 'Atmo',
        hasParentValeurs: true,
      },
      {
        key: 'k-snbc3',
        sourceId: 'snbc3',
        label: 'SNBC3',
        hasParentValeurs: true,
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
      hasParentValeurs: false,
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

    expect(
      groups.map(({ sourceId, hasParentValeurs }) => ({
        sourceId,
        hasParentValeurs,
      }))
    ).toEqual([
      { sourceId: 'collectivite', hasParentValeurs: false },
      { sourceId: 'atmo', hasParentValeurs: true },
      { sourceId: 'insee', hasParentValeurs: false },
      { sourceId: 'moyenne', hasParentValeurs: false },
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
    hasParentValeurs: true,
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
