import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { IndicateurValeursCombinedCell } from '../indicateur-valeurs-combined.cell';

const WARNING = {
  message: 'Le détail fait déjà 90',
  sumLabel: 'Somme : 90',
  revertLabel: 'Revenir à la somme du détail (90)',
};

const renderCell = ({
  warnings,
  readonly = false,
}: {
  warnings?: Parameters<typeof IndicateurValeursCombinedCell>[0]['warnings'];
  readonly?: boolean;
}) => {
  const onSave = vi.fn().mockResolvedValue(true);
  render(
    <IndicateurValeursCombinedCell
      periodeLabel="2024"
      resultat={100}
      objectif={80}
      readonly={readonly}
      isFuture={false}
      warnings={warnings}
      onSave={onSave}
    />
  );
  return { onSave };
};

const startEditing = () =>
  fireEvent.click(screen.getByRole('button', { name: 'Objectif — 2024' }));

describe('IndicateurValeursCombinedCell : valeur saisie incohérente', () => {
  it('propose la somme du détail pendant la saisie du champ concerné', () => {
    renderCell({ warnings: { objectif: WARNING } });
    startEditing();

    expect(screen.getByText(WARNING.sumLabel)).toBeDefined();
    expect(
      screen.getByRole('button', { name: WARNING.revertLabel })
    ).toBeDefined();
  });

  it('efface la valeur saisie du champ concerné quand on choisit la somme', () => {
    const { onSave } = renderCell({ warnings: { objectif: WARNING } });
    startEditing();

    fireEvent.click(screen.getByRole('button', { name: WARNING.revertLabel }));

    expect(onSave).toHaveBeenCalledTimes(1);
    expect(onSave).toHaveBeenCalledWith('objectif', null);
  });

  it('ne propose pas la somme hors saisie', () => {
    renderCell({ warnings: { objectif: WARNING } });

    expect(screen.queryByText(WARNING.sumLabel)).toBeNull();
    expect(
      screen.queryByRole('button', { name: WARNING.revertLabel })
    ).toBeNull();
  });

  it('ne propose pas la somme quand la valeur saisie est cohérente', () => {
    renderCell({});
    startEditing();

    expect(screen.queryByText(WARNING.sumLabel)).toBeNull();
  });

  it('ne propose pas la somme en lecture seule', () => {
    renderCell({ warnings: { objectif: WARNING }, readonly: true });

    expect(
      screen.queryByRole('button', { name: WARNING.revertLabel })
    ).toBeNull();
  });

  it("n'affiche pas la somme pendant l'enregistrement, quand l'avertissement apparaît avant la fermeture du champ", async () => {
    let finishSave: (saved: boolean) => void = () => undefined;
    const onSave = vi.fn(
      () => new Promise<boolean>((resolve) => (finishSave = resolve))
    );
    const props = {
      periodeLabel: '2024',
      resultat: 100,
      objectif: 80,
      isFuture: false,
      onSave,
    };
    const { rerender } = render(<IndicateurValeursCombinedCell {...props} />);
    startEditing();
    const input = screen.getByRole('textbox', { name: 'Objectif — 2024' });
    fireEvent.change(input, { target: { value: '70' } });
    fireEvent.keyDown(input, { key: 'Enter' });

    rerender(
      <IndicateurValeursCombinedCell
        {...props}
        objectif={70}
        warnings={{ objectif: WARNING }}
      />
    );

    expect(screen.queryByText(WARNING.sumLabel)).toBeNull();
    await act(async () => finishSave(true));
    expect(screen.queryByText(WARNING.sumLabel)).toBeNull();
  });
});

describe('IndicateurValeursCombinedCell : cellule vide', () => {
  const renderEmptyCell = ({
    isFuture = false,
  }: { isFuture?: boolean } = {}) => {
    const onSave = vi.fn().mockResolvedValue(true);
    render(
      <IndicateurValeursCombinedCell
        periodeLabel="2024"
        resultat={null}
        objectif={null}
        isFuture={isFuture}
        onSave={onSave}
      />
    );
    return { onSave };
  };

  it('ouvre directement les champs résultat et objectif au clic, sans menu', () => {
    renderEmptyCell();

    fireEvent.click(
      screen.getByRole('button', { name: 'Ajouter une donnée — 2024' })
    );

    expect(screen.queryByRole('menu')).toBeNull();
    expect(
      screen.getByRole('textbox', { name: 'Résultat — 2024' })
    ).toBeDefined();
    expect(
      screen.getByRole('textbox', { name: 'Objectif — 2024' })
    ).toBeDefined();
  });

  it('place le focus sur le résultat, pas sur l’objectif', () => {
    renderEmptyCell();

    fireEvent.click(
      screen.getByRole('button', { name: 'Ajouter une donnée — 2024' })
    );

    expect(document.activeElement).toBe(
      screen.getByRole('textbox', { name: 'Résultat — 2024' })
    );
  });

  it("n'ouvre que l'objectif pour une période à venir", () => {
    renderEmptyCell({ isFuture: true });

    fireEvent.click(
      screen.getByRole('button', { name: 'Ajouter un objectif — 2024' })
    );

    expect(
      screen.getByRole('textbox', { name: 'Objectif — 2024' })
    ).toBeDefined();
    expect(
      screen.queryByRole('textbox', { name: 'Résultat — 2024' })
    ).toBeNull();
  });

  it("ferme aussi l'objectif resté ouvert quand le résultat se ferme sans que le focus passe à l'objectif", async () => {
    renderEmptyCell();
    fireEvent.click(
      screen.getByRole('button', { name: 'Ajouter une donnée — 2024' })
    );

    fireEvent.keyDown(
      screen.getByRole('textbox', { name: 'Résultat — 2024' }),
      {
        key: 'Escape',
      }
    );

    await waitFor(() =>
      expect(screen.queryAllByRole('textbox')).toHaveLength(0)
    );
  });

  it("garde l'objectif ouvert quand le focus passe du résultat à l'objectif", async () => {
    renderEmptyCell();
    fireEvent.click(
      screen.getByRole('button', { name: 'Ajouter une donnée — 2024' })
    );
    const resultatInput = screen.getByRole('textbox', {
      name: 'Résultat — 2024',
    });
    const objectifInput = screen.getByRole('textbox', {
      name: 'Objectif — 2024',
    });

    act(() => objectifInput.focus());
    fireEvent.blur(resultatInput);

    await waitFor(() =>
      expect(
        screen.queryByRole('textbox', { name: 'Résultat — 2024' })
      ).toBeNull()
    );
    expect(
      screen.getByRole('textbox', { name: 'Objectif — 2024' })
    ).toBeDefined();
  });
});
