import type { SousIndicateurTableRow } from '@/app/indicateurs/sous-indicateurs/sous-indicateurs-table.rules';
import type {
  PeriodeTableCell,
  PeriodeTableRow,
} from '@/app/indicateurs/valeurs/periodes-table/periodes-table.types';
import { appLabels } from '@/app/labels/catalog';
import {
  COLLECTIVITE_SOURCE_ID,
  IndicateurPeriodes,
} from '@tet/domain/indicateurs';
import { describe, expect, it, vi } from 'vitest';
import { toSourceGroupRow } from './to-source-group-row';
import type { ValeursPropresSource } from './to-valeurs-propres-table';

const periode = IndicateurPeriodes.fromYear(2022);

const toChild = (
  indicateurId: number,
  resultat: number | null,
  objectif: number | null
): SousIndicateurTableRow => ({
  rowKey: `group:collectivite|1/${indicateurId}`,
  parentRowKey: 'group:collectivite',
  isExpandable: false,
  indicateurId,
  label: `Enfant ${indicateurId}`,
  color: 'primary-9',
  depth: 1,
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

const toParentSource = ({
  resultat,
  objectif,
}: {
  resultat: number | null;
  objectif: number | null;
}): ValeursPropresSource => {
  const row: PeriodeTableRow = {
    key: 'collectivite',
    title: null,
    cellOf: () => ({
      kind: 'valeurs',
      resultat,
      objectif,
      isReadonly: false,
      emptyLabel: '',
      dataSource: 'collectivite',
    }),
    onSave: vi.fn(),
  };
  return { source: {} as ValeursPropresSource['source'], row };
};

const toCell = ({
  sourceId = COLLECTIVITE_SOURCE_ID,
  parentSource,
  childRows,
}: {
  sourceId?: string;
  parentSource: ValeursPropresSource | undefined;
  childRows: readonly SousIndicateurTableRow[];
}): PeriodeTableCell =>
  toSourceGroupRow({
    group: { key: sourceId, sourceId, label: 'Source' },
    parentSource,
    childRows,
    periodicite: 'annuelle',
    isExpanded: false,
    onToggle: vi.fn(),
    getColor: () => 'primary-9',
  }).cellOf(periode);

describe('toSourceGroupRow : total de la collectivité', () => {
  it('affiche la somme du détail quand rien n’est saisi sur le parent et que tous les sous-indicateurs ont une valeur', () => {
    expect(
      toCell({
        parentSource: toParentSource({ resultat: null, objectif: null }),
        childRows: [toChild(2, 60, 5), toChild(3, 40, 6)],
      })
    ).toMatchObject({
      kind: 'valeurs',
      resultat: 100,
      objectif: 11,
      isReadonly: false,
      warnings: {},
    });
  });

  it('signale les sous-indicateurs manquants sans afficher de somme quand le détail est incomplet', () => {
    expect(
      toCell({
        parentSource: toParentSource({ resultat: null, objectif: null }),
        childRows: [toChild(2, 60, null), toChild(3, null, null)],
      })
    ).toMatchObject({
      resultat: null,
      objectif: null,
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
      toCell({
        parentSource: toParentSource({ resultat: 80, objectif: null }),
        childRows: [toChild(2, 60, null), toChild(3, 40, null)],
      })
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
    const cell = toCell({
      parentSource: toParentSource({ resultat: 50, objectif: null }),
      childRows: [toChild(2, 60, null), toChild(3, null, null)],
    });

    expect(cell).toMatchObject({
      resultat: 50,
      warnings: { resultat: { message: expect.any(String) } },
    });
    expect(
      (cell as { warnings: Record<string, object> }).warnings.resultat
    ).not.toHaveProperty('revertLabel');
  });

  it('ne calcule aucun total pour une source qui n’est pas saisie par la collectivité', () => {
    expect(
      toCell({
        sourceId: 'rare',
        parentSource: toParentSource({ resultat: null, objectif: null }),
        childRows: [toChild(2, 60, 5), toChild(3, 40, 6)],
      })
    ).toMatchObject({ resultat: null, objectif: null });
  });
});
