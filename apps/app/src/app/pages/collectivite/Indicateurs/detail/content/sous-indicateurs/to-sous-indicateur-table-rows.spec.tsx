import type { SaveSousIndicateurValeur } from '@/app/indicateurs/sous-indicateurs/data/use-save-sous-indicateur-valeur';
import type {
  SousIndicateurCell,
  SousIndicateurRowCell,
  SousIndicateursTableData,
} from '@/app/indicateurs/sous-indicateurs/sous-indicateurs-table.rules';
import {
  IndicateurPeriodes,
  IndicateurPeriodiciteEnum,
} from '@tet/domain/indicateurs';
import { appLabels } from '@/app/labels/catalog';
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import {
  hasValeursOnPeriode,
  toSousIndicateurTable,
  toTotalRowAccessors,
  type DetailWarning,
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
  rootId: 99,
  segmentation: undefined,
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

describe('toTotalRowAccessors : enregistrement', () => {
  const periode = IndicateurPeriodes.fromYear(2022);

  const save = async (totalCells: SousIndicateurRowCell[]) => {
    const saveValeur = vi.fn().mockResolvedValue(true);
    const data: SousIndicateursTableData = {
      ...toData([]),
      totalCells,
    };
    await toTotalRowAccessors({
      data,
      periodicite: IndicateurPeriodiciteEnum.ANNUELLE,
      isReadonly: false,
      detailWarning: 'with-revert',
      saveValeur,
    }).onSave(periode, 'resultat', 90);
    return saveValeur;
  };

  it('modifie la valeur saisie du parent à sa propre date plutôt que de créer une valeur à la date de la somme calculée', async () => {
    const saveValeur = await save([
      {
        dateValeur: '2022-01-01',
        resultat: { status: 'value', valeur: 100 },
        objectif: EMPTY,
      },
      {
        dateValeur: '2022-06-30',
        resultat: { status: 'entered', valeur: 80, incoherentDetail: null },
        objectif: EMPTY,
      },
    ]);

    expect(saveValeur).toHaveBeenCalledWith(
      expect.objectContaining({ dateValeur: '2022-06-30', value: 90 })
    );
  });

  it('affiche la valeur saisie du parent, celle qu’on modifie, plutôt que la somme calculée à une autre date de la période', () => {
    const data: SousIndicateursTableData = {
      ...toData([]),
      totalCells: [
        {
          dateValeur: '2022-01-01',
          resultat: { status: 'value', valeur: 100 },
          objectif: EMPTY,
        },
        {
          dateValeur: '2022-06-30',
          resultat: { status: 'entered', valeur: 80, incoherentDetail: null },
          objectif: EMPTY,
        },
      ],
    };

    expect(
      toTotalRowAccessors({
        data,
        periodicite: IndicateurPeriodiciteEnum.ANNUELLE,
        isReadonly: false,
        detailWarning: 'with-revert',
        saveValeur: vi.fn(),
      }).cellOf(periode)
    ).toMatchObject({ kind: 'valeurs', resultat: 80 });
  });

  it('affiche la somme calculée quand le parent n’a aucune valeur saisie sur la période', () => {
    const data: SousIndicateursTableData = {
      ...toData([]),
      totalCells: [
        {
          dateValeur: '2022-01-01',
          resultat: { status: 'value', valeur: 100 },
          objectif: EMPTY,
        },
      ],
    };

    expect(
      toTotalRowAccessors({
        data,
        periodicite: IndicateurPeriodiciteEnum.ANNUELLE,
        isReadonly: false,
        detailWarning: 'with-revert',
        saveValeur: vi.fn(),
      }).cellOf(periode)
    ).toMatchObject({ kind: 'valeurs', resultat: 100 });
  });

  it('enregistre sans date quand le parent n’a aucune valeur saisie sur la période', async () => {
    const saveValeur = await save([
      {
        dateValeur: '2022-01-01',
        resultat: { status: 'value', valeur: 100 },
        objectif: EMPTY,
      },
    ]);

    expect(saveValeur).toHaveBeenCalledWith(
      expect.objectContaining({ dateValeur: '2022-01-01', value: 90 })
    );
  });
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

  it('compte un total saisi à la main même quand aucun sous-indicateur n’a de valeur sur la période', () => {
    const base = toData([
      toRowCell({ dateValeur: '2022-01-01', resultat: null }),
    ]);
    const data: SousIndicateursTableData = {
      ...base,
      totalCells: [
        {
          dateValeur: '2022-01-01',
          resultat: { status: 'entered', valeur: 100, incoherentDetail: null },
          objectif: EMPTY,
        },
      ],
    };

    expect(
      hasValeursOnPeriode({
        data,
        periode: IndicateurPeriodes.fromYear(2022),
        periodicite: IndicateurPeriodiciteEnum.ANNUELLE,
      })
    ).toBe(true);
  });

  it('compte la valeur d’une ligne qui a des enfants', () => {
    const cells = [toRowCell({ dateValeur: '2022-01-01', resultat: 7 })];
    const base = toData(cells);
    const data: SousIndicateursTableData = {
      ...base,
      rows: base.rows.map((row) => ({ ...row, isExpandable: true })),
    };

    expect(
      hasValeursOnPeriode({
        data,
        periode: IndicateurPeriodes.fromYear(2022),
        periodicite: IndicateurPeriodiciteEnum.ANNUELLE,
      })
    ).toBe(true);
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
      detailWarning: 'with-revert',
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

describe('toSousIndicateurTable : valeurs d’une ligne qui a des enfants', () => {
  const periode = IndicateurPeriodes.fromYear(2022);
  const DATE = '2022-01-01';

  const toParentData = ({
    acceptsOwnValeurs = true,
    resultat = { status: 'value', valeur: 7 },
    totalResultat = EMPTY,
  }: {
    acceptsOwnValeurs?: boolean;
    resultat?: SousIndicateurCell;
    totalResultat?: SousIndicateurCell;
  } = {}): SousIndicateursTableData => {
    const base = toData([toRowCell({ dateValeur: DATE, resultat: 7 })]);
    return {
      ...base,
      totalCells: [
        { dateValeur: DATE, resultat: totalResultat, objectif: EMPTY },
      ],
      rows: base.rows.map((row) => ({
        ...row,
        isExpandable: true,
        acceptsOwnValeurs,
        cells: [{ dateValeur: DATE, resultat, objectif: EMPTY }],
      })),
    };
  };

  const toTable = ({
    data,
    hasTotalRow = false,
    saveValeur = vi.fn().mockResolvedValue(true),
    detailWarning = 'with-revert',
  }: {
    data: SousIndicateursTableData;
    hasTotalRow?: boolean;
    saveValeur?: SaveSousIndicateurValeur;
    detailWarning?: DetailWarning;
  }) =>
    toSousIndicateurTable({
      data,
      hasTotalRow,
      detailWarning,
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
    }).rows;

  it("permet de saisir la valeur d'une ligne qui a des enfants", async () => {
    const saveValeur = vi.fn().mockResolvedValue(true);
    const [row] = toTable({ data: toParentData(), saveValeur });

    expect(row.cellOf(periode)).toMatchObject({
      kind: 'valeurs',
      resultat: 7,
      isReadonly: false,
    });
    await row.onSave(periode, 'resultat', 9);
    expect(saveValeur).toHaveBeenCalledWith(
      expect.objectContaining({ indicateurId: 1, field: 'resultat', value: 9 })
    );
  });

  it('garde en lecture seule une ligne qui regroupe sans accepter de valeur', () => {
    const [row] = toTable({ data: toParentData({ acceptsOwnValeurs: false }) });

    expect(row.cellOf(periode).kind).toBe('contenu');
  });

  it('laisse saisir une ligne dont le total calculé est incomplet', () => {
    const [row] = toTable({
      data: toParentData({
        resultat: {
          status: 'incomplete',
          filledCount: 1,
          expectedCount: 2,
          missingLabels: ['Verre'],
        },
      }),
    });

    expect(row.cellOf(periode)).toMatchObject({
      kind: 'valeurs',
      resultat: null,
      isReadonly: false,
    });
  });

  it('signale un total saisi qui ne correspond pas au détail', () => {
    const [row] = toTable({
      data: toParentData({
        resultat: {
          status: 'entered',
          valeur: 80,
          incoherentDetail: { sum: 90, isComplete: true },
        },
      }),
    });

    expect(row.cellOf(periode)).toMatchObject({
      kind: 'valeurs',
      resultat: 80,
      warnings: {
        resultat: {
          message: 'La somme des sous-indicateurs contredit ce total',
          sumLabel: appLabels.indicateurTotalSaisiSomme({ detailSum: 90 }),
          revertLabel: appLabels.indicateurTotalSaisiRevenirSomme({
            detailSum: 90,
          }),
        },
      },
    });
  });

  it('ne signale rien quand le total saisi est cohérent', () => {
    const [row] = toTable({
      data: toParentData({
        resultat: { status: 'entered', valeur: 100, incoherentDetail: null },
      }),
    });

    expect(row.cellOf(periode)).toMatchObject({ warnings: {} });
  });

  it("signale l'incohérence sans proposer de revenir à la somme quand aucun total calculé ne peut la remplacer", () => {
    const [row] = toTable({
      data: toParentData({
        resultat: {
          status: 'entered',
          valeur: 80,
          incoherentDetail: { sum: 90, isComplete: true },
        },
      }),
      detailWarning: 'without-revert',
    });

    expect(row.cellOf(periode)).toMatchObject({
      warnings: {
        resultat: {
          message: 'La somme des sous-indicateurs contredit ce total',
          sumLabel: appLabels.indicateurTotalSaisiSomme({ detailSum: 90 }),
        },
      },
    });
    expect(
      (row.cellOf(periode) as { warnings: Record<string, object> }).warnings
        .resultat
    ).not.toHaveProperty('revertLabel');
  });

  it('ne propose pas de revenir à une somme impossible quand il manque des valeurs dans le détail', () => {
    const [row] = toTable({
      data: toParentData({
        resultat: {
          status: 'entered',
          valeur: 80,
          incoherentDetail: { sum: 90, isComplete: false },
        },
      }),
    });

    const { resultat } = (
      row.cellOf(periode) as { warnings: Record<string, object> }
    ).warnings;
    expect(resultat).toMatchObject({
      message: 'La somme des sous-indicateurs contredit ce total',
      sumLabel: appLabels.indicateurTotalSaisiSomme({ detailSum: 90 }),
    });
    expect(resultat).not.toHaveProperty('revertLabel');
  });

  it("ne signale rien pour les valeurs d'une source qui n'est pas saisie par la collectivité", () => {
    const [row] = toTable({
      data: toParentData({
        resultat: {
          status: 'entered',
          valeur: 80,
          incoherentDetail: { sum: 90, isComplete: true },
        },
      }),
      detailWarning: 'none',
    });

    expect(
      (row.cellOf(periode) as { warnings: Record<string, object> }).warnings
    ).toEqual({});
  });

  it("permet de saisir la ligne de total de l'indicateur", async () => {
    const saveValeur = vi.fn().mockResolvedValue(true);
    const [totalRow] = toTable({
      data: toParentData({ totalResultat: { status: 'value', valeur: 55 } }),
      hasTotalRow: true,
      saveValeur,
    });

    expect(totalRow.cellOf(periode)).toMatchObject({
      kind: 'valeurs',
      resultat: 55,
      isReadonly: false,
    });
    await totalRow.onSave(periode, 'resultat', 60);
    expect(saveValeur).toHaveBeenCalledWith(
      expect.objectContaining({
        indicateurId: 99,
        field: 'resultat',
        value: 60,
      })
    );
  });
});

describe('toSousIndicateurTable : ouverture d’un sous-indicateur', () => {
  const data = toData([
    toRowCell({ dateValeur: '2022-01-01', resultat: null }),
  ]);

  it('propose d’ouvrir un sous-indicateur qui n’a pas d’enfants', () => {
    const [row] = toSousIndicateurTable({
      data,
      hasTotalRow: false,
      detailWarning: 'with-revert',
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
    }).rows;

    render(<>{row.title}</>);

    expect(
      screen.getByRole('link', {
        name: appLabels.indicateurSousIndicateurOuvrir({ label: 'Verre' }),
      })
    ).toHaveProperty('href', expect.stringContaining('/indicateurs/perso/1'));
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
      detailWarning: 'with-revert',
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
