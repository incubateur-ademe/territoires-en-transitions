import type { IndicateurTotalAtDate } from '@tet/domain/indicateurs';
import { describe, expect, it } from 'vitest';
import {
  buildSousIndicateursTableData,
  countDescendantRows,
  findLatestResultatDate,
  toSousIndicateurNode,
  toIncoherentDetailSum,
  type SousIndicateurCell,
  type SousIndicateurDatedValeur,
  type SousIndicateurNode,
  type SousIndicateursTableData,
} from './sous-indicateurs-table.rules';

const EMPTY = { status: 'empty' } as const;

const toValue = (valeur: number) => ({ status: 'value', valeur } as const);

const toNodes = (
  nodes: readonly SousIndicateurNode[]
): Map<number, SousIndicateurNode> =>
  new Map(nodes.map((node) => [node.id, node]));

const toCompleteTotal = ({
  dateValeur,
  valeur,
}: {
  dateValeur: string;
  valeur: number;
}): IndicateurTotalAtDate => ({
  dateValeur,
  resultat: { status: 'complete', valeur },
  objectif: { status: 'no-sous-indicateur' },
});

const tree = toNodes([
  { id: 1, label: 'Déchets', enfantIds: [2, 3] },
  { id: 2, label: 'Ménagers', enfantIds: [4, 5] },
  { id: 3, label: 'Verre', enfantIds: [] },
  { id: 4, label: 'Ordures', enfantIds: [] },
  { id: 5, label: 'Recyclables', enfantIds: [] },
]);

const toTableData = ({
  rootId = 1,
  nodesById = tree,
  valeursByIndicateurId = new Map(),
  totalsByIndicateurId = new Map(),
}: Partial<Parameters<typeof buildSousIndicateursTableData>[0]> = {}) =>
  buildSousIndicateursTableData({
    rootId,
    nodesById,
    valeursByIndicateurId,
    totalsByIndicateurId,
  });

const toCellsOfRow = (data: SousIndicateursTableData, label: string) =>
  data.rows.find((row) => row.label === label)?.cells;

describe('buildSousIndicateursTableData', () => {
  it("liste les descendants en profondeur d'abord, indentés par niveau", () => {
    const { rows } = toTableData();

    expect(rows.map(({ label, depth }) => ({ label, depth }))).toEqual([
      { label: 'Ménagers', depth: 0 },
      { label: 'Ordures', depth: 1 },
      { label: 'Recyclables', depth: 1 },
      { label: 'Verre', depth: 0 },
    ]);
  });

  it("trie les sous-indicateurs d'un même niveau par ordre de création quelle que soit l'ordre reçu", () => {
    const reordered = toNodes([
      { id: 1, label: 'Déchets', enfantIds: [3, 2] },
      { id: 2, label: 'Ménagers', enfantIds: [5, 4] },
      { id: 3, label: 'Verre', enfantIds: [] },
      { id: 4, label: 'Ordures', enfantIds: [] },
      { id: 5, label: 'Recyclables', enfantIds: [] },
    ]);

    expect(toTableData({ nodesById: reordered }).rows).toEqual(
      toTableData().rows
    );
  });

  it("ne trie pas par titre : un titre qui précède les autres dans l'alphabet reste à sa place de création", () => {
    const { rows } = toTableData({
      nodesById: toNodes([
        { id: 1, label: 'Racine', enfantIds: [2, 3, 4] },
        { id: 2, label: 'Zéro', enfantIds: [] },
        { id: 3, label: 'Eau', enfantIds: [] },
        { id: 4, label: 'Air', enfantIds: [] },
      ]),
    });

    expect(rows.map(({ label }) => label)).toEqual(['Zéro', 'Eau', 'Air']);
  });

  it("garde la couleur de chaque sous-indicateur existant quand un nouveau s'ajoute", () => {
    const existing = toNodes([
      { id: 1, label: 'Racine', enfantIds: [2, 3] },
      { id: 2, label: 'Gaz', enfantIds: [] },
      { id: 3, label: 'Eau', enfantIds: [] },
    ]);
    const withNewcomer = toNodes([
      { id: 1, label: 'Racine', enfantIds: [2, 3, 4] },
      { id: 2, label: 'Gaz', enfantIds: [] },
      { id: 3, label: 'Eau', enfantIds: [] },
      { id: 4, label: 'Air', enfantIds: [] },
    ]);

    const toColorByLabel = (nodesById: typeof existing) =>
      Object.fromEntries(
        toTableData({ nodesById }).rows.map(({ label, color }) => [
          label,
          color,
        ])
      );

    expect(toColorByLabel(withNewcomer)).toMatchObject(
      toColorByLabel(existing)
    );
  });

  it("affiche le résultat et l'objectif saisis d'une feuille pour chaque année", () => {
    const data = toTableData({
      valeursByIndicateurId: new Map([
        [
          3,
          [
            {
              dateValeur: '2022-01-01',
              resultat: 500,
              objectif: 480,
            },
            {
              dateValeur: '2023-01-01',
              resultat: 520,
              objectif: null,
            },
          ],
        ],
      ]),
    });

    expect(toCellsOfRow(data, 'Verre')).toEqual([
      {
        dateValeur: '2022-01-01',
        resultat: toValue(500),
        objectif: toValue(480),
      },
      { dateValeur: '2023-01-01', resultat: toValue(520), objectif: EMPTY },
    ]);
  });

  it("affiche une cellule de résultat vide quand le résultat saisi est explicitement null, sans toucher à l'objectif", () => {
    const data = toTableData({
      valeursByIndicateurId: new Map([
        [
          3,
          [
            {
              dateValeur: '2022-01-01',
              resultat: null,
              objectif: 480,
            },
          ],
        ],
      ]),
    });

    expect(toCellsOfRow(data, 'Verre')).toEqual([
      { dateValeur: '2022-01-01', resultat: EMPTY, objectif: toValue(480) },
    ]);
  });

  it("affiche le total calculé d'un niveau intermédiaire quand il n'a pas de valeur saisie", () => {
    const data = toTableData({
      totalsByIndicateurId: new Map([
        [2, [toCompleteTotal({ dateValeur: '2022-01-01', valeur: 208 })]],
      ]),
    });

    expect(toCellsOfRow(data, 'Ménagers')).toEqual([
      { dateValeur: '2022-01-01', resultat: toValue(208), objectif: EMPTY },
    ]);
  });

  describe('total saisi à la main', () => {
    const DATE = '2022-01-01';
    const toLeafValeurs = ({
      ordures,
      recyclables,
    }: {
      ordures: number | null;
      recyclables: number | null;
    }) =>
      new Map([
        [4, [{ dateValeur: DATE, resultat: ordures, objectif: null }]],
        [5, [{ dateValeur: DATE, resultat: recyclables, objectif: null }]],
      ]);
    const toMenagersData = ({
      saisi,
      calcule,
      ordures,
      recyclables,
    }: {
      saisi: number;
      calcule?: number;
      ordures: number | null;
      recyclables: number | null;
    }) =>
      toTableData({
        valeursByIndicateurId: new Map([
          ...toLeafValeurs({ ordures, recyclables }),
          [2, [{ dateValeur: DATE, resultat: saisi, objectif: null }]],
        ]),
        totalsByIndicateurId: new Map([
          [
            2,
            calcule === undefined
              ? []
              : [toCompleteTotal({ dateValeur: DATE, valeur: calcule })],
          ],
        ]),
      });

    it('ne traite pas comme saisie la valeur calculée automatiquement d’un parent et signale les sous-indicateurs manquants', () => {
      const data = toTableData({
        valeursByIndicateurId: new Map<
          number,
          readonly SousIndicateurDatedValeur[]
        >([
          ...toLeafValeurs({ ordures: 60, recyclables: null }),
          [
            2,
            [
              {
                dateValeur: DATE,
                resultat: 60,
                objectif: null,
                calculAuto: true,
              },
            ],
          ],
        ]),
        totalsByIndicateurId: new Map([
          [
            2,
            [
              {
                dateValeur: DATE,
                resultat: {
                  status: 'incomplete',
                  filledCount: 1,
                  expectedCount: 2,
                },
                objectif: { status: 'no-sous-indicateur' },
              },
            ],
          ],
        ]),
      });

      expect(toCellsOfRow(data, 'Ménagers')?.[0].resultat).toEqual({
        status: 'incomplete',
        filledCount: 1,
        expectedCount: 2,
        missingLabels: ['Recyclables'],
      });
    });

    it('prend le pas sur le total calculé des sous-indicateurs', () => {
      const data = toMenagersData({
        saisi: 80,
        calcule: 100,
        ordures: 60,
        recyclables: 40,
      });

      expect(toCellsOfRow(data, 'Ménagers')?.[0].resultat).toMatchObject({
        status: 'entered',
        valeur: 80,
      });
    });

    it('ne signale rien quand le total saisi est la somme du détail', () => {
      const data = toMenagersData({
        saisi: 100,
        calcule: 100,
        ordures: 60,
        recyclables: 40,
      });

      expect(toCellsOfRow(data, 'Ménagers')?.[0].resultat).toEqual({
        status: 'entered',
        valeur: 100,
        incoherentDetail: null,
      });
    });

    it('ne signale rien quand le total saisi est inférieur à la somme déjà saisie d’un détail encore incomplet', () => {
      const data = toMenagersData({
        saisi: 80,
        ordures: 90,
        recyclables: null,
      });

      expect(toCellsOfRow(data, 'Ménagers')?.[0].resultat).toEqual({
        status: 'entered',
        valeur: 80,
        incoherentDetail: null,
      });
    });

    it('ne signale rien quand le total saisi dépasse un détail encore incomplet', () => {
      const data = toMenagersData({
        saisi: 100,
        ordures: 60,
        recyclables: null,
      });

      expect(toCellsOfRow(data, 'Ménagers')?.[0].resultat).toEqual({
        status: 'entered',
        valeur: 100,
        incoherentDetail: null,
      });
    });

    it('signale un total saisi différent de la somme d’un détail complet', () => {
      const data = toMenagersData({
        saisi: 100,
        calcule: 90,
        ordures: 60,
        recyclables: 30,
      });

      expect(toCellsOfRow(data, 'Ménagers')?.[0].resultat).toEqual({
        status: 'entered',
        valeur: 100,
        incoherentDetail: { sum: 90 },
      });
    });

    it('signale un total saisi incohérent même quand aucun total calculé n’est fourni pour ce parent', () => {
      const data = toTableData({
        valeursByIndicateurId: new Map([
          ...toLeafValeurs({ ordures: 60, recyclables: 30 }),
          [2, [{ dateValeur: DATE, resultat: 80, objectif: null }]],
        ]),
      });

      expect(toCellsOfRow(data, 'Ménagers')?.[0].resultat).toEqual({
        status: 'entered',
        valeur: 80,
        incoherentDetail: { sum: 90 },
      });
    });

    it("s'applique à la ligne de total de l'indicateur racine", () => {
      const data = toTableData({
        valeursByIndicateurId: new Map([
          [1, [{ dateValeur: DATE, resultat: 500, objectif: null }]],
          [3, [{ dateValeur: DATE, resultat: 10, objectif: null }]],
        ]),
        totalsByIndicateurId: new Map([[1, []]]),
      });

      expect(data.totalCells[0].resultat).toEqual({
        status: 'entered',
        valeur: 500,
        incoherentDetail: null,
      });
    });
  });

  it.each([{ status: 'no-sous-indicateur' }] as const)(
    "affiche une cellule vide pour le résultat et l'objectif d'un niveau intermédiaire au statut $status",
    ({ status }) => {
      const data = toTableData({
        totalsByIndicateurId: new Map([
          [
            2,
            [
              {
                dateValeur: '2026-01-01',
                resultat: { status },
                objectif: { status },
              },
              {
                dateValeur: '2022-01-01',
                resultat: { status },
                objectif: { status },
              },
            ],
          ],
        ]),
      });

      expect(toCellsOfRow(data, 'Ménagers')).toEqual([
        { dateValeur: '2022-01-01', resultat: EMPTY, objectif: EMPTY },
        { dateValeur: '2026-01-01', resultat: EMPTY, objectif: EMPTY },
      ]);
    }
  );

  it('signale un total incomplet avec les sous-indicateurs sans valeur pour ce champ', () => {
    const { totalCells } = toTableData({
      nodesById: toNodes([
        { id: 1, label: 'Racine', enfantIds: [2, 3, 4] },
        { id: 2, label: 'Gaz', enfantIds: [] },
        { id: 3, label: 'Eau', enfantIds: [] },
        { id: 4, label: 'Air', enfantIds: [] },
      ]),
      valeursByIndicateurId: new Map([
        [2, [{ dateValeur: '2022-01-01', resultat: 5, objectif: 1 }]],
        [3, [{ dateValeur: '2022-01-01', resultat: null, objectif: 2 }]],
      ]),
      totalsByIndicateurId: new Map([
        [
          1,
          [
            {
              dateValeur: '2022-01-01',
              resultat: {
                status: 'incomplete',
                filledCount: 1,
                expectedCount: 3,
              },
              objectif: {
                status: 'incomplete',
                filledCount: 2,
                expectedCount: 3,
              },
            },
          ],
        ],
      ]),
    });

    expect(totalCells).toEqual([
      {
        dateValeur: '2022-01-01',
        resultat: {
          status: 'incomplete',
          filledCount: 1,
          expectedCount: 3,
          missingLabels: ['Eau', 'Air'],
        },
        objectif: {
          status: 'incomplete',
          filledCount: 2,
          expectedCount: 3,
          missingLabels: ['Air'],
        },
      },
    ]);
  });

  it("laisse vide le résultat du total d'une date qui n'a que des objectifs, sans signaler de sous-indicateurs manquants", () => {
    const { totalCells } = toTableData({
      nodesById: toNodes([
        { id: 1, label: 'Racine', enfantIds: [2, 3] },
        { id: 2, label: 'Gaz', enfantIds: [] },
        { id: 3, label: 'Eau', enfantIds: [] },
      ]),
      valeursByIndicateurId: new Map([
        [2, [{ dateValeur: '2027-01-01', resultat: null, objectif: 4 }]],
      ]),
      totalsByIndicateurId: new Map([
        [
          1,
          [
            {
              dateValeur: '2027-01-01',
              resultat: {
                status: 'incomplete',
                filledCount: 0,
                expectedCount: 2,
              },
              objectif: {
                status: 'incomplete',
                filledCount: 1,
                expectedCount: 2,
              },
            },
          ],
        ],
      ]),
    });

    expect(totalCells).toEqual([
      {
        dateValeur: '2027-01-01',
        resultat: EMPTY,
        objectif: {
          status: 'incomplete',
          filledCount: 1,
          expectedCount: 2,
          missingLabels: ['Eau'],
        },
      },
    ]);
  });

  it('compte un niveau intermédiaire sans total complet parmi les sous-indicateurs manquants', () => {
    const { totalCells } = toTableData({
      valeursByIndicateurId: new Map([
        [3, [{ dateValeur: '2022-01-01', resultat: 4, objectif: null }]],
      ]),
      totalsByIndicateurId: new Map([
        [
          1,
          [
            {
              dateValeur: '2022-01-01',
              resultat: {
                status: 'incomplete',
                filledCount: 1,
                expectedCount: 2,
              },
              objectif: {
                status: 'incomplete',
                filledCount: 0,
                expectedCount: 2,
              },
            },
          ],
        ],
        [
          2,
          [
            {
              dateValeur: '2022-01-01',
              resultat: {
                status: 'incomplete',
                filledCount: 1,
                expectedCount: 2,
              },
              objectif: {
                status: 'incomplete',
                filledCount: 0,
                expectedCount: 2,
              },
            },
          ],
        ],
      ]),
    });

    expect(totalCells[0].resultat).toEqual({
      status: 'incomplete',
      filledCount: 1,
      expectedCount: 2,
      missingLabels: ['Ménagers'],
    });
  });

  it('masque le total quand le serveur le cache à un visiteur, résultat comme objectif', () => {
    const { totalCells } = toTableData({
      totalsByIndicateurId: new Map([
        [
          1,
          [
            {
              dateValeur: '2022-01-01',
              resultat: { status: 'hidden' },
              objectif: { status: 'hidden' },
            },
            {
              dateValeur: '2026-01-01',
              resultat: { status: 'hidden' },
              objectif: { status: 'hidden' },
            },
          ],
        ],
      ]),
    });

    expect(totalCells).toEqual([
      {
        dateValeur: '2022-01-01',
        resultat: { status: 'hidden' },
        objectif: { status: 'hidden' },
      },
      {
        dateValeur: '2026-01-01',
        resultat: { status: 'hidden' },
        objectif: { status: 'hidden' },
      },
    ]);
  });

  it('réunit les années des feuilles et des totaux, triées par ordre croissant', () => {
    const { columns } = toTableData({
      valeursByIndicateurId: new Map([
        [
          3,
          [
            {
              dateValeur: '2025-01-01',
              resultat: null,
              objectif: 1,
            },
            {
              dateValeur: '2020-01-01',
              resultat: 1,
              objectif: null,
            },
          ],
        ],
        [4, [{ dateValeur: '2022-01-01', resultat: 1, objectif: null }]],
      ]),
      totalsByIndicateurId: new Map([
        [1, [toCompleteTotal({ dateValeur: '2024-01-01', valeur: 10 })]],
        [2, [toCompleteTotal({ dateValeur: '2022-01-01', valeur: 10 })]],
      ]),
    });

    expect(columns).toEqual([
      { dateValeur: '2020-01-01' },
      { dateValeur: '2022-01-01' },
      { dateValeur: '2024-01-01' },
      { dateValeur: '2025-01-01' },
    ]);
  });

  it("renvoie pour chaque ligne et pour le total une cellule par période affichée, vide quand il n'y a pas de valeur", () => {
    const data = toTableData({
      valeursByIndicateurId: new Map([
        [3, [{ dateValeur: '2022-01-01', resultat: 7, objectif: null }]],
      ]),
      totalsByIndicateurId: new Map([
        [1, [toCompleteTotal({ dateValeur: '2023-01-01', valeur: 9 })]],
      ]),
    });

    expect(data.columns.map(({ dateValeur }) => dateValeur)).toEqual([
      '2022-01-01',
      '2023-01-01',
    ]);
    expect(toCellsOfRow(data, 'Verre')).toEqual([
      { dateValeur: '2022-01-01', resultat: toValue(7), objectif: EMPTY },
      { dateValeur: '2023-01-01', resultat: EMPTY, objectif: EMPTY },
    ]);
    expect(toCellsOfRow(data, 'Ordures')).toEqual([
      { dateValeur: '2022-01-01', resultat: EMPTY, objectif: EMPTY },
      { dateValeur: '2023-01-01', resultat: EMPTY, objectif: EMPTY },
    ]);
    expect(data.totalCells).toEqual([
      { dateValeur: '2022-01-01', resultat: EMPTY, objectif: EMPTY },
      { dateValeur: '2023-01-01', resultat: toValue(9), objectif: EMPTY },
    ]);
  });

  it("affiche une colonne par date quand plusieurs dates tombent dans la même année, dans l'ordre chronologique", () => {
    const data = toTableData({
      valeursByIndicateurId: new Map([
        [
          3,
          [
            { dateValeur: '2022-12-01', resultat: 7, objectif: null },
            { dateValeur: '2022-01-01', resultat: 3, objectif: null },
          ],
        ],
      ]),
    });

    expect(data.columns).toEqual([
      { dateValeur: '2022-01-01' },
      { dateValeur: '2022-12-01' },
    ]);
    expect(toCellsOfRow(data, 'Verre')).toEqual([
      { dateValeur: '2022-01-01', resultat: toValue(3), objectif: EMPTY },
      { dateValeur: '2022-12-01', resultat: toValue(7), objectif: EMPTY },
    ]);
  });

  it("laisse vide le mois sans valeur d'une feuille quand un autre mois a une valeur", () => {
    const data = toTableData({
      valeursByIndicateurId: new Map([
        [3, [{ dateValeur: '2022-01-01', resultat: 3, objectif: null }]],
        [4, [{ dateValeur: '2022-02-01', resultat: 5, objectif: null }]],
      ]),
    });

    expect(toCellsOfRow(data, 'Verre')).toEqual([
      { dateValeur: '2022-01-01', resultat: toValue(3), objectif: EMPTY },
      { dateValeur: '2022-02-01', resultat: EMPTY, objectif: EMPTY },
    ]);
  });

  it('place chaque total de niveau intermédiaire sur sa date, sans le regrouper par année', () => {
    const data = toTableData({
      valeursByIndicateurId: new Map([
        [4, [{ dateValeur: '2022-12-01', resultat: 3, objectif: null }]],
      ]),
      totalsByIndicateurId: new Map([
        [
          2,
          [
            {
              dateValeur: '2022-12-01',
              resultat: {
                status: 'incomplete',
                filledCount: 1,
                expectedCount: 2,
              },
              objectif: { status: 'no-sous-indicateur' },
            },
            toCompleteTotal({ dateValeur: '2022-01-01', valeur: 208 }),
          ],
        ],
      ]),
    });

    expect(toCellsOfRow(data, 'Ménagers')).toEqual([
      { dateValeur: '2022-01-01', resultat: toValue(208), objectif: EMPTY },
      {
        dateValeur: '2022-12-01',
        resultat: {
          status: 'incomplete',
          filledCount: 1,
          expectedCount: 2,
          missingLabels: ['Recyclables'],
        },
        objectif: EMPTY,
      },
    ]);
  });

  it('place chaque total de la ligne de total sur sa date, sans le regrouper par année', () => {
    const { totalCells } = toTableData({
      totalsByIndicateurId: new Map([
        [
          1,
          [
            toCompleteTotal({ dateValeur: '2022-12-01', valeur: 9 }),
            toCompleteTotal({ dateValeur: '2022-01-01', valeur: 4 }),
          ],
        ],
      ]),
    });

    expect(totalCells).toEqual([
      { dateValeur: '2022-01-01', resultat: toValue(4), objectif: EMPTY },
      { dateValeur: '2022-12-01', resultat: toValue(9), objectif: EMPTY },
    ]);
  });

  it('donne une clé unique à chaque ligne, même quand un sous-indicateur est atteint par deux chemins', () => {
    const { rows } = toTableData({
      nodesById: toNodes([
        { id: 1, label: 'Racine', enfantIds: [2, 3] },
        { id: 2, label: 'Premier', enfantIds: [4] },
        { id: 3, label: 'Second', enfantIds: [4] },
        { id: 4, label: 'Partagé', enfantIds: [] },
      ]),
    });

    expect(rows.map(({ rowKey }) => rowKey)).toEqual([
      '1/2',
      '1/2/4',
      '1/3',
      '1/3/4',
    ]);
  });

  it('ne boucle pas quand un indicateur est son propre descendant', () => {
    const { rows } = toTableData({
      nodesById: toNodes([
        { id: 1, label: 'Racine', enfantIds: [2] },
        { id: 2, label: 'Enfant', enfantIds: [1] },
      ]),
    });

    expect(rows.map(({ label }) => label)).toEqual(['Enfant']);
  });

  it('ignore un sous-indicateur déclaré deux fois sous le même parent', () => {
    const { rows } = toTableData({
      nodesById: toNodes([
        { id: 1, label: 'Racine', enfantIds: [2, 2] },
        { id: 2, label: 'Enfant', enfantIds: [] },
      ]),
    });

    expect(rows.map(({ label }) => label)).toEqual(['Enfant']);
  });

  it('ne renvoie aucune ligne ni aucune année pour un indicateur sans sous-indicateur', () => {
    expect(toTableData({ rootId: 3 })).toEqual({
      rootId: 3,
      columns: [],
      rows: [],
      totalCells: [],
    });
  });

  it('rattache chaque ligne à son parent, les enfants directs de la racine sans parent', () => {
    const { rows } = toTableData();

    expect(
      rows.map(({ rowKey, parentRowKey }) => ({ rowKey, parentRowKey }))
    ).toEqual([
      { rowKey: '1/2', parentRowKey: null },
      { rowKey: '1/2/4', parentRowKey: '1/2' },
      { rowKey: '1/2/5', parentRowKey: '1/2' },
      { rowKey: '1/3', parentRowKey: null },
    ]);
  });

  it('marque dépliables les seules lignes qui ont des sous-indicateurs affichés', () => {
    const { rows } = toTableData();

    expect(
      rows.map(({ label, isExpandable }) => ({ label, isExpandable }))
    ).toEqual([
      { label: 'Ménagers', isExpandable: true },
      { label: 'Ordures', isExpandable: false },
      { label: 'Recyclables', isExpandable: false },
      { label: 'Verre', isExpandable: false },
    ]);
  });

  it('ne marque pas dépliable un sous-indicateur dont les enfants sont des ancêtres déjà parcourus', () => {
    const { rows } = toTableData({
      nodesById: toNodes([
        { id: 1, label: 'Racine', enfantIds: [2] },
        { id: 2, label: 'Enfant', enfantIds: [1] },
      ]),
    });

    expect(rows.map(({ isExpandable }) => isExpandable)).toEqual([false]);
  });

  it('donne une couleur différente à chaque sous-indicateur direct, celle de la palette commune au graphique', () => {
    const { rows } = toTableData({
      nodesById: toNodes([
        { id: 1, label: 'Racine', enfantIds: [3, 2] },
        { id: 2, label: 'Premier', enfantIds: [] },
        { id: 3, label: 'Second', enfantIds: [] },
      ]),
    });

    expect(
      rows.map(({ indicateurId, color }) => [indicateurId, color])
    ).toEqual([
      [2, '#91B2EE'],
      [3, '#FFCA79'],
    ]);
  });

  it('ne colore pas la ligne de second niveau d’un sous-indicateur aussi rattaché directement', () => {
    const { rows } = toTableData({
      nodesById: toNodes([
        { id: 1, label: 'Racine', enfantIds: [2, 3] },
        { id: 2, label: 'Premier', enfantIds: [3] },
        { id: 3, label: 'Second', enfantIds: [] },
      ]),
    });

    expect(
      rows
        .filter(({ indicateurId }) => indicateurId === 3)
        .map(({ depth, color }) => [depth, color])
    ).toEqual([
      [1, undefined],
      [0, '#FFCA79'],
    ]);
  });

  it('ne colore pas un sous-indicateur de second niveau, absent du graphique', () => {
    const { rows } = toTableData({
      nodesById: toNodes([
        { id: 1, label: 'Racine', enfantIds: [2, 3] },
        { id: 2, label: 'Premier', enfantIds: [4] },
        { id: 3, label: 'Second', enfantIds: [4] },
        { id: 4, label: 'Partagé', enfantIds: [] },
      ]),
    });

    expect(
      rows
        .filter(({ indicateurId }) => indicateurId === 4)
        .map(({ color }) => color)
    ).toEqual([undefined, undefined]);
  });
});

describe('findLatestResultatDate', () => {
  const toCell = (dateValeur: string, resultat: SousIndicateurCell) => ({
    dateValeur,
    resultat,
    objectif: EMPTY,
  });
  const toRow = (
    cells: ReturnType<typeof toCell>[]
  ): SousIndicateursTableData['rows'][number] => ({
    rowKey: '1/2',
    parentRowKey: null,
    isExpandable: false,
    indicateurId: 2,
    label: 'Ménagers',
    color: 'red',
    depth: 0,
    cells,
  });

  it('donne la date la plus récente qui a un résultat, comme la dernière période en mode privé des autres indicateurs', () => {
    expect(
      findLatestResultatDate({
        rows: [
          toRow([
            toCell('2020-01-01', toValue(1)),
            toCell('2021-01-01', toValue(2)),
          ]),
        ],
        totalCells: [],
      })
    ).toBe('2021-01-01');
  });

  it('ignore les dates sans résultat, même plus récentes', () => {
    expect(
      findLatestResultatDate({
        rows: [
          toRow([
            toCell('2020-01-01', toValue(1)),
            toCell('2021-01-01', EMPTY),
            toCell('2022-01-01', { status: 'hidden' }),
          ]),
        ],
        totalCells: [],
      })
    ).toBe('2020-01-01');
  });

  it('prend aussi en compte les dates qui ne portent un résultat que dans le total', () => {
    expect(
      findLatestResultatDate({
        rows: [toRow([toCell('2020-01-01', toValue(1))])],
        totalCells: [toCell('2021-01-01', toValue(5))],
      })
    ).toBe('2021-01-01');
  });

  it("ne donne aucune date quand aucun résultat n'existe", () => {
    expect(
      findLatestResultatDate({
        rows: [toRow([toCell('2020-01-01', EMPTY)])],
        totalCells: [],
      })
    ).toBeNull();
  });
});

describe('buildSousIndicateursTableData : valeurs propres', () => {
  const nodes = (sansValeurUtilisateur: boolean) =>
    toNodes([
      { id: 1, label: 'Racine', enfantIds: [2] },
      { id: 2, label: 'Groupe', enfantIds: [3], sansValeurUtilisateur },
      { id: 3, label: 'Feuille', enfantIds: [] },
    ]);

  it("marque qu'une ligne accepte des valeurs propres sauf si l'indicateur n'en accepte aucune", () => {
    const acceptsOwnValeursOf = (sansValeurUtilisateur: boolean) =>
      toTableData({ nodesById: nodes(sansValeurUtilisateur) }).rows.map(
        ({ label, acceptsOwnValeurs }) => [label, acceptsOwnValeurs]
      );

    expect(acceptsOwnValeursOf(false)).toEqual([
      ['Groupe', true],
      ['Feuille', true],
    ]);
    expect(acceptsOwnValeursOf(true)).toEqual([
      ['Groupe', false],
      ['Feuille', true],
    ]);
  });
});

describe('toSousIndicateurNode', () => {
  it('nomme le sous-indicateur par son titre court quand il existe', () => {
    expect(
      toSousIndicateurNode({
        id: 4,
        titre: 'Ordures ménagères résiduelles',
        titreCourt: 'Ordures',
        enfants: [{ id: 8 }, { id: 9 }],
      })
    ).toEqual({ id: 4, label: 'Ordures', enfantIds: [8, 9] });
  });

  it("garde l'information qu'un sous-indicateur n'accepte aucune valeur utilisateur", () => {
    expect(
      toSousIndicateurNode({
        id: 4,
        titre: 'Regroupement',
        titreCourt: null,
        enfants: [{ id: 8 }],
        sansValeurUtilisateur: true,
      }).sansValeurUtilisateur
    ).toBe(true);
  });

  it('nomme le sous-indicateur par son titre quand le titre court est vide ou absent', () => {
    expect(
      toSousIndicateurNode({
        id: 4,
        titre: 'Ordures ménagères',
        titreCourt: '',
        enfants: [],
      }).label
    ).toBe('Ordures ménagères');
    expect(
      toSousIndicateurNode({
        id: 4,
        titre: 'Ordures ménagères',
        titreCourt: null,
        enfants: [],
      }).label
    ).toBe('Ordures ménagères');
  });
});

describe('buildSousIndicateursTableData : parent sans total', () => {
  it("affiche les valeurs propres d'un sous-indicateur qui a des enfants quand aucun total n'a été calculé pour lui", () => {
    const data = toTableData({
      valeursByIndicateurId: new Map([
        [2, [{ dateValeur: '2020-01-01', resultat: 20, objectif: null }]],
      ]),
    });

    expect(toCellsOfRow(data, 'Ménagers')).toEqual([
      {
        dateValeur: '2020-01-01',
        resultat: { status: 'entered', valeur: 20, incoherentDetail: null },
        objectif: EMPTY,
      },
    ]);
  });

  it("garde la valeur saisie d'un sous-indicateur qui a des enfants quand un total a été calculé pour lui", () => {
    const data = toTableData({
      valeursByIndicateurId: new Map([
        [2, [{ dateValeur: '2020-01-01', resultat: 20, objectif: null }]],
      ]),
      totalsByIndicateurId: new Map([
        [2, [toCompleteTotal({ dateValeur: '2020-01-01', valeur: 15 })]],
      ]),
    });

    expect(toCellsOfRow(data, 'Ménagers')?.[0].resultat).toEqual({
      status: 'entered',
      valeur: 20,
      incoherentDetail: null,
    });
  });
});

describe('toIncoherentDetailSum', () => {
  it.each([
    { valeur: 80, childrenValeurs: [90, null], expected: null },
    { valeur: 80, childrenValeurs: [90, 5], expected: 95 },
    { valeur: 100, childrenValeurs: [60, 30], expected: 90 },
    { valeur: 100, childrenValeurs: [60, null], expected: null },
    { valeur: 100, childrenValeurs: [60, 40], expected: null },
    { valeur: 100, childrenValeurs: [null, null], expected: null },
    { valeur: 100, childrenValeurs: [], expected: null },
  ])(
    'renvoie $expected pour une valeur $valeur et un détail $childrenValeurs',
    ({ valeur, childrenValeurs, expected }) => {
      expect(toIncoherentDetailSum({ valeur, childrenValeurs })).toBe(expected);
    }
  );
});

describe('buildSousIndicateursTableData : segmentation de la racine', () => {
  const nodes = [
    { id: 1, label: 'Parent', enfantIds: [2, 3] },
    { id: 2, label: 'Secteur', enfantIds: [], categoryNames: ['secteur'] },
    { id: 3, label: 'Vecteur', enfantIds: [], categoryNames: ['vecteur'] },
  ];
  const at2022 = (resultat: number) => [
    { dateValeur: '2022-01-01', resultat, objectif: null },
  ];
  const build = (rootSegmentation: 'secteur' | 'vecteur' | undefined) =>
    buildSousIndicateursTableData({
      rootId: 1,
      rootSegmentation,
      nodesById: new Map(nodes.map((node) => [node.id, node])),
      valeursByIndicateurId: new Map([
        [1, at2022(100)],
        [2, at2022(60)],
        [3, at2022(40)],
      ]),
      totalsByIndicateurId: new Map(),
    });

  it('compare la valeur saisie sur la racine aux seuls enfants de la segmentation', () => {
    expect(build('secteur').totalCells[0].resultat).toEqual({
      status: 'entered',
      valeur: 100,
      incoherentDetail: { sum: 60 },
    });
  });

  it('garde toutes les lignes quelle que soit la segmentation', () => {
    expect(
      build('secteur').rows.map(({ indicateurId }) => indicateurId)
    ).toEqual([2, 3]);
  });

  it('compare la valeur saisie aux enfants de la segmentation par défaut quand aucune n’est choisie', () => {
    expect(build(undefined).totalCells[0].resultat).toEqual({
      status: 'entered',
      valeur: 100,
      incoherentDetail: { sum: 60 },
    });
  });

  it('compare la valeur saisie aux enfants de la segmentation choisie', () => {
    expect(build('vecteur').totalCells[0].resultat).toEqual({
      status: 'entered',
      valeur: 100,
      incoherentDetail: { sum: 40 },
    });
  });
});

describe('buildSousIndicateursTableData : parent intermédiaire à deux segmentations', () => {
  const nodes = [
    { id: 1, label: 'Racine', enfantIds: [2] },
    { id: 2, label: 'Intermédiaire', enfantIds: [3, 4] },
    { id: 3, label: 'Secteur', enfantIds: [], categoryNames: ['secteur'] },
    { id: 4, label: 'Vecteur', enfantIds: [], categoryNames: ['vecteur'] },
  ];
  const at2022 = (resultat: number) => [
    { dateValeur: '2022-01-01', resultat, objectif: null },
  ];
  const data = buildSousIndicateursTableData({
    rootId: 1,
    nodesById: new Map(nodes.map((node) => [node.id, node])),
    valeursByIndicateurId: new Map([
      [2, at2022(100)],
      [3, at2022(60)],
      [4, at2022(40)],
    ]),
    totalsByIndicateurId: new Map(),
  });

  it('compare la valeur saisie du parent intermédiaire aux enfants de sa segmentation par défaut, comme le total serveur', () => {
    const intermediaire = data.rows.find(
      ({ indicateurId }) => indicateurId === 2
    );

    expect(intermediaire?.cells[0].resultat).toEqual({
      status: 'entered',
      valeur: 100,
      incoherentDetail: { sum: 60 },
    });
  });

  it('garde les lignes des enfants de toutes les segmentations', () => {
    expect(data.rows.map(({ indicateurId }) => indicateurId)).toEqual([
      2, 3, 4,
    ]);
  });
});

describe('countDescendantRows', () => {
  const toRowKeys = (rowKeys: readonly string[]) =>
    rowKeys.map((rowKey) => ({ rowKey }));

  it('compte les enfants directs et leurs descendants, pas les lignes voisines', () => {
    const rows = toRowKeys(['1/2', '1/2/3', '1/2/3/4', '1/2/5', '1/20', '1/6']);

    expect(countDescendantRows({ rows, rowKey: '1/2' })).toBe(3);
  });

  it('renvoie 0 pour une ligne sans enfant', () => {
    const rows = toRowKeys(['1/2', '1/20']);

    expect(countDescendantRows({ rows, rowKey: '1/2' })).toBe(0);
  });
});
