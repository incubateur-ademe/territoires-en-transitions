import type { SaveSousIndicateurValeur } from '@/app/indicateurs/sous-indicateurs/data/use-save-sous-indicateur-valeur';
import type {
  SousIndicateurRowCell,
  SousIndicateursTableData,
} from '@/app/indicateurs/sous-indicateurs/sous-indicateurs-table.rules';
import {
  IndicateurPeriodes,
  IndicateurPeriodiciteEnum,
} from '@tet/domain/indicateurs';
import { appLabels } from '@/app/labels/catalog';
import { describe, expect, it, vi } from 'vitest';
import {
  hasValeursOnPeriode,
  toSousIndicateurTable,
} from './to-sous-indicateur-table-rows';

const EMPTY = { status: 'empty' } as const;

const toRowCell = ({
  dateValeur,
  resultat,
}: {
  dateValeur: string;
  resultat: number | null;
}): SousIndicateurRowCell => ({
  dateValeur,
  resultat: resultat === null ? EMPTY : { status: 'value', valeur: resultat },
  objectif: EMPTY,
});

const toData = (cells: SousIndicateurRowCell[]): SousIndicateursTableData => ({
  columns: cells.map(({ dateValeur }) => ({ dateValeur })),
  totalCells: [],
  rows: [
    {
      rowKey: '1',
      parentRowKey: null,
      isExpandable: false,
      indicateurId: 1,
      label: 'Verre',
      color: 'x',
      depth: 0,
      cells,
    },
  ],
});

describe('hasValeursOnPeriode', () => {
  it('détecte une valeur datée en milieu de période annuelle même si la première date de la période est vide', () => {
    const data = toData([
      toRowCell({ dateValeur: '2022-01-01', resultat: null }),
      toRowCell({ dateValeur: '2022-06-30', resultat: 7 }),
    ]);

    expect(
      hasValeursOnPeriode({
        data,
        periode: IndicateurPeriodes.fromYear(2022),
        periodicite: IndicateurPeriodiciteEnum.ANNUELLE,
      })
    ).toBe(true);
  });

  describe('ligne qui a des enfants', () => {
    const cells = [toRowCell({ dateValeur: '2022-01-01', resultat: 7 })];
    const data: SousIndicateursTableData = {
      ...toData(cells),
      rows: toData(cells).rows.map((row) => ({ ...row, isExpandable: true })),
    };
    const periode = IndicateurPeriodes.fromYear(2022);

    it('ignore sa valeur par défaut, puisqu’elle est un total calculé', () => {
      expect(
        hasValeursOnPeriode({
          data,
          periode,
          periodicite: IndicateurPeriodiciteEnum.ANNUELLE,
        })
      ).toBe(false);
    });

    it('compte sa valeur quand elle est une valeur propre', () => {
      expect(
        hasValeursOnPeriode({
          data,
          periode,
          periodicite: IndicateurPeriodiciteEnum.ANNUELLE,
          withOwnValeursOnParentRows: true,
        })
      ).toBe(true);
    });
  });
});

describe('toSousIndicateurTable', () => {
  it("enregistre la saisie à la date de la valeur existante de la période plutôt qu'à son premier jour", async () => {
    const saveValeur = vi.fn().mockResolvedValue(true);
    const data = toData([
      toRowCell({ dateValeur: '2022-01-01', resultat: null }),
      toRowCell({ dateValeur: '2022-06-30', resultat: 7 }),
    ]);

    const { rows } = toSousIndicateurTable({
      data,
      hasTotalRow: false,
      visibleRows: data.rows,
      periodicite: IndicateurPeriodiciteEnum.ANNUELLE,
      collectiviteId: 1,
      isReadonly: false,
      saveValeur,
      requestDetachSousIndicateur: undefined,
      renameSousIndicateur: undefined,
      focusedNameIndicateurId: null,
      onNameEditingEnd: vi.fn(),
      isExpanded: () => false,
      onToggle: vi.fn(),
    });
    await rows[0].onSave(IndicateurPeriodes.fromYear(2022), 'resultat', 9);

    expect(saveValeur).toHaveBeenCalledWith(
      expect.objectContaining({ indicateurId: 1, dateValeur: '2022-06-30' })
    );
  });
});

describe('toSousIndicateurTable : valeurs propres d’une ligne qui a des enfants', () => {
  const periode = IndicateurPeriodes.fromYear(2022);
  const toParentData = (
    acceptsOwnValeurs: boolean
  ): SousIndicateursTableData => {
    const base = toData([toRowCell({ dateValeur: '2022-01-01', resultat: 7 })]);
    return {
      ...base,
      rows: base.rows.map((row) => ({
        ...row,
        isExpandable: true,
        acceptsOwnValeurs,
      })),
    };
  };

  const toParentRow = ({
    data,
    parentValeursAreComputed,
    saveValeur = vi.fn().mockResolvedValue(true),
  }: {
    data: SousIndicateursTableData;
    parentValeursAreComputed?: boolean;
    saveValeur?: SaveSousIndicateurValeur;
  }) =>
    toSousIndicateurTable({
      data,
      hasTotalRow: false,
      visibleRows: data.rows,
      periodicite: IndicateurPeriodiciteEnum.ANNUELLE,
      collectiviteId: 1,
      isReadonly: false,
      saveValeur,
      requestDetachSousIndicateur: undefined,
      renameSousIndicateur: undefined,
      focusedNameIndicateurId: null,
      onNameEditingEnd: vi.fn(),
      isExpanded: () => false,
      onToggle: vi.fn(),
      parentValeursAreComputed,
    }).rows[0];

  it('garde une ligne qui a des enfants en lecture seule par défaut, comme un total calculé', () => {
    const row = toParentRow({ data: toParentData(true) });

    expect(row.cellOf(periode).kind).toBe('contenu');
  });

  it("permet de saisir les valeurs propres d'une ligne qui a des enfants quand son indicateur en accepte", async () => {
    const saveValeur = vi.fn().mockResolvedValue(true);
    const row = toParentRow({
      data: toParentData(true),
      parentValeursAreComputed: false,
      saveValeur,
    });

    expect(row.cellOf(periode)).toMatchObject({
      kind: 'valeurs',
      isReadonly: false,
    });
    await row.onSave(periode, 'resultat', 9);
    expect(saveValeur).toHaveBeenCalledWith(
      expect.objectContaining({ indicateurId: 1, field: 'resultat', value: 9 })
    );
  });

  it('garde en lecture seule une ligne qui regroupe sans accepter de valeur, même quand les valeurs des parents ne sont pas calculées', () => {
    const row = toParentRow({
      data: toParentData(false),
      parentValeursAreComputed: false,
    });

    expect(row.cellOf(periode).kind).toBe('contenu');
  });
});

describe('toSousIndicateurTable : case sans valeur', () => {
  const data = toData([
    toRowCell({ dateValeur: '2022-01-01', resultat: null }),
  ]);
  const toRow = (emptyLabel?: string) =>
    toSousIndicateurTable({
      data,
      hasTotalRow: false,
      visibleRows: data.rows,
      periodicite: IndicateurPeriodiciteEnum.ANNUELLE,
      collectiviteId: 1,
      isReadonly: true,
      saveValeur: vi.fn(),
      requestDetachSousIndicateur: undefined,
      renameSousIndicateur: undefined,
      focusedNameIndicateurId: null,
      onNameEditingEnd: vi.fn(),
      isExpanded: () => false,
      onToggle: vi.fn(),
      emptyLabel,
    }).rows[0];
  const periode = IndicateurPeriodes.fromYear(2022);

  it("affiche le libellé fourni dans une case sans valeur d'une ligne en lecture seule", () => {
    expect(toRow('-').cellOf(periode)).toMatchObject({
      kind: 'valeurs',
      emptyLabel: '-',
    });
  });

  it('garde le libellé habituel sans libellé fourni', () => {
    expect(toRow().cellOf(periode)).toMatchObject({
      emptyLabel: appLabels.indicateurValeurAbsente,
    });
  });
});
