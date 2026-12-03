import {
  buildSousIndicateursTableData,
  type SousIndicateurDatedValeur,
  type SousIndicateurNode,
  type SousIndicateurTableRow,
} from '@/app/indicateurs/sous-indicateurs/sous-indicateurs-table.rules';
import type {
  PeriodeTableCell,
  PeriodeTableRow,
} from '@/app/indicateurs/valeurs/periodes-table/periodes-table.types';
import { appLabels } from '@/app/labels/catalog';
import {
  COLLECTIVITE_SOURCE_ID,
  IndicateurPeriodes,
  type IndicateurTotalAtDate,
} from '@tet/domain/indicateurs';
import { describe, expect, it, vi } from 'vitest';
import { toTotalRowAccessors } from '../../content/sous-indicateurs/to-sous-indicateur-table-rows';
import { toSourceGroupRow } from './to-source-group-row';
import type { ValeursPropresSource } from './to-valeurs-propres-table';

const periode = IndicateurPeriodes.fromYear(2022);
const dateValeur = '2022-01-01';

const nodes: readonly SousIndicateurNode[] = [
  { id: 1, label: 'Parent', enfantIds: [2, 3] },
  { id: 2, label: 'Enfant 2', enfantIds: [] },
  { id: 3, label: 'Enfant 3', enfantIds: [] },
];

const toValeurs = (
  resultat: number | null,
  objectif: number | null = null
): readonly SousIndicateurDatedValeur[] => [{ dateValeur, resultat, objectif }];

const toTableData = ({
  parentTotal,
  childValeurs,
  storedParentResultat = null,
}: {
  parentTotal: IndicateurTotalAtDate['resultat'];
  childValeurs: Readonly<Record<number, number | null>>;
  storedParentResultat?: number | null;
}) =>
  buildSousIndicateursTableData({
    rootId: 1,
    nodesById: new Map(nodes.map((node) => [node.id, node])),
    valeursByIndicateurId: new Map([
      [1, toValeurs(storedParentResultat)],
      [2, toValeurs(childValeurs[2] ?? null)],
      [3, toValeurs(childValeurs[3] ?? null)],
    ]),
    totalsByIndicateurId: new Map([
      [
        1,
        [
          {
            dateValeur,
            resultat: parentTotal,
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

const toCollectiviteCell = (
  data: ReturnType<typeof toTableData>
): PeriodeTableCell =>
  toSourceGroupRow({
    group: {
      key: COLLECTIVITE_SOURCE_ID,
      sourceId: COLLECTIVITE_SOURCE_ID,
      label: 'Collectivité',
    },
    parentSource: undefined,
    childRows: data.rows,
    totalRow: toTotalRowAccessors({
      data,
      periodicite: 'annuelle',
      isReadonly: false,
      detailWarning: 'with-revert',
      saveValeur: vi.fn(),
    }),
    periodicite: 'annuelle',
    isExpanded: false,
    onToggle: vi.fn(),
    getColor: () => 'primary-9',
  }).cellOf(periode);

describe('toSourceGroupRow : ligne de la collectivité', () => {
  it('affiche la somme du détail quand rien n’est saisi sur le parent', () => {
    expect(
      toCollectiviteCell(
        toTableData({
          parentTotal: { status: 'complete', valeur: 100 },
          childValeurs: { 2: 60, 3: 40 },
        })
      )
    ).toMatchObject({
      kind: 'valeurs',
      resultat: 100,
      isReadonly: false,
      warnings: {},
    });
  });

  it('signale les sous-indicateurs manquants sans afficher de somme quand le détail est incomplet', () => {
    expect(
      toCollectiviteCell(
        toTableData({
          parentTotal: {
            status: 'incomplete',
            filledCount: 1,
            expectedCount: 2,
          },
          childValeurs: { 2: 60 },
        })
      )
    ).toMatchObject({
      kind: 'valeurs',
      resultat: null,
      incompleteLabels: {
        resultat: appLabels.indicateurTotalManquant({
          champ: 'Résultat',
          sousIndicateurs: ['Enfant 3'],
        }),
      },
    });
  });

  it('garde la valeur saisie sur le parent et propose de revenir à la somme quand le détail est complet', () => {
    expect(
      toCollectiviteCell(
        toTableData({
          parentTotal: { status: 'complete', valeur: 100 },
          childValeurs: { 2: 60, 3: 40 },
          storedParentResultat: 80,
        })
      )
    ).toMatchObject({
      resultat: 80,
      warnings: {
        resultat: {
          revertLabel: appLabels.indicateurTotalSaisiRevenirSomme({
            detailSum: 100,
          }),
        },
      },
    });
  });

  it('ne propose pas de revenir à la somme quand le détail est incomplet', () => {
    const cell = toCollectiviteCell(
      toTableData({
        parentTotal: { status: 'incomplete', filledCount: 1, expectedCount: 2 },
        childValeurs: { 2: 60 },
        storedParentResultat: 50,
      })
    );

    expect(cell).toMatchObject({
      resultat: 50,
      warnings: { resultat: { message: expect.any(String) } },
    });
    expect(
      (cell as { warnings: Record<string, object> }).warnings.resultat
    ).not.toHaveProperty('revertLabel');
  });

  it('enregistre la valeur saisie sur le parent par le chemin de la ligne total', async () => {
    const saveValeur = vi.fn().mockResolvedValue(true);
    const data = toTableData({
      parentTotal: { status: 'complete', valeur: 100 },
      childValeurs: { 2: 60, 3: 40 },
    });
    const row = toSourceGroupRow({
      group: {
        key: COLLECTIVITE_SOURCE_ID,
        sourceId: COLLECTIVITE_SOURCE_ID,
        label: 'Collectivité',
      },
      parentSource: undefined,
      childRows: data.rows,
      totalRow: toTotalRowAccessors({
        data,
        periodicite: 'annuelle',
        isReadonly: false,
        detailWarning: 'with-revert',
        saveValeur,
      }),
      periodicite: 'annuelle',
      isExpanded: false,
      onToggle: vi.fn(),
      getColor: () => 'primary-9',
    });

    await row.onSave(periode, 'resultat', 90);

    expect(saveValeur).toHaveBeenCalledWith(
      expect.objectContaining({ indicateurId: 1, field: 'resultat', value: 90 })
    );
  });
});

const toChild = (
  indicateurId: number,
  resultat: number
): SousIndicateurTableRow => ({
  rowKey: `rare|1/${indicateurId}`,
  parentRowKey: 'group:rare',
  isExpandable: false,
  indicateurId,
  label: `Enfant ${indicateurId}`,
  color: 'primary-9',
  depth: 1,
  cells: [
    {
      dateValeur,
      resultat: { status: 'value', valeur: resultat },
      objectif: { status: 'empty' },
    },
  ],
});

const toParentSource = (resultat: number): ValeursPropresSource => {
  const row: PeriodeTableRow = {
    key: 'rare',
    title: null,
    cellOf: () => ({
      kind: 'valeurs',
      resultat,
      objectif: null,
      isReadonly: true,
      emptyLabel: '',
      dataSource: 'rare',
    }),
    onSave: vi.fn(),
  };
  return { source: {} as ValeursPropresSource['source'], row };
};

describe('toSourceGroupRow : autre source', () => {
  it('garde la valeur du parent de la source et avertit sans proposer de somme quand le détail la contredit', () => {
    const cell = toSourceGroupRow({
      group: { key: 'rare', sourceId: 'rare', label: 'Source' },
      parentSource: toParentSource(70),
      childRows: [toChild(2, 50), toChild(3, 39)],
      totalRow: undefined,
      periodicite: 'annuelle',
      isExpanded: false,
      onToggle: vi.fn(),
      getColor: () => 'primary-9',
    }).cellOf(periode);

    expect(cell).toMatchObject({
      resultat: 70,
      warnings: { resultat: { message: expect.any(String) } },
    });
  });

  it('affiche une cellule vide quand la source n’a pas de valeur sur le parent', () => {
    expect(
      toSourceGroupRow({
        group: { key: 'rare', sourceId: 'rare', label: 'Source' },
        parentSource: undefined,
        childRows: [toChild(2, 50)],
        totalRow: undefined,
        periodicite: 'annuelle',
        isExpanded: false,
        onToggle: vi.fn(),
        getColor: () => 'primary-9',
      }).cellOf(periode)
    ).toEqual({ kind: 'contenu', content: null, isBold: false });
  });
});
