import { RiAddLine } from '@remixicon/react';
import { queryRemixIcon } from '@/app/utils/test/query-remix-icon';
import { appLabels } from '@/app/labels/catalog';
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { getIndicateurValeurFieldLabel } from '../indicateur-valeur.field';
import { IndicateurValeursCombinedCell } from '../indicateur-valeurs-combined.cell';

const PERIODE_LABEL = '2024';
const ADD_DONNEE = appLabels.indicateurChampValeur(
  appLabels.indicateurAjouterDonnee,
  PERIODE_LABEL
);
const ADD_OBJECTIF = appLabels.indicateurChampValeur(
  appLabels.indicateurAjouterObjectif,
  PERIODE_LABEL
);
const RESULTAT = getIndicateurValeurFieldLabel('resultat', PERIODE_LABEL);
const OBJECTIF = getIndicateurValeurFieldLabel('objectif', PERIODE_LABEL);

const renderEmptyCell = ({ isFuture = false }: { isFuture?: boolean } = {}) => {
  render(
    <IndicateurValeursCombinedCell
      periodeLabel={PERIODE_LABEL}
      resultat={null}
      objectif={null}
      isFuture={isFuture}
      onSave={vi.fn().mockResolvedValue(true)}
    />
  );
};

const openBoth = () =>
  fireEvent.click(screen.getByRole('button', { name: ADD_DONNEE }));

describe('IndicateurValeursCombinedCell : cellule vide', () => {
  it('ouvre directement les champs résultat et objectif au clic, sans menu', () => {
    renderEmptyCell();

    openBoth();

    expect(screen.queryByRole('menu')).toBeNull();
    expect(screen.getByRole('textbox', { name: RESULTAT })).toBeDefined();
    expect(screen.getByRole('textbox', { name: OBJECTIF })).toBeDefined();
  });

  it('donne son nom accessible au bouton par son contenu, sans aria-label qui rendrait le texte masqué inutile', () => {
    renderEmptyCell();

    const button = screen.getByRole('button', { name: ADD_DONNEE });

    expect(button.getAttribute('aria-label')).toBeNull();
    expect(within(button).getByText(ADD_DONNEE).className).toContain('sr-only');
  });

  it('affiche une icône plus à la place du libellé', () => {
    renderEmptyCell();

    const button = screen.getByRole('button', { name: ADD_DONNEE });

    expect(queryRemixIcon(button, RiAddLine)).not.toBeNull();
  });

  it('affiche la pastille R devant le champ résultat et la pastille O devant le champ objectif', () => {
    renderEmptyCell();
    openBoth();

    const toFieldZone = (name: string) => {
      const zone = screen
        .getByRole('textbox', { name })
        .closest<HTMLElement>('.absolute');
      if (zone === null) {
        throw new Error(`Zone de saisie introuvable pour ${name}`);
      }
      return within(zone);
    };
    expect(toFieldZone(RESULTAT).getByText('R')).toBeDefined();
    expect(toFieldZone(OBJECTIF).getByText('O')).toBeDefined();
  });

  it('place le focus sur le résultat, pas sur l’objectif', () => {
    renderEmptyCell();

    openBoth();

    expect(document.activeElement).toBe(
      screen.getByRole('textbox', { name: RESULTAT })
    );
  });

  it('affiche aussi une icône plus pour une période à venir, le libellé restant réservé aux lecteurs d’écran', () => {
    renderEmptyCell({ isFuture: true });

    const button = screen.getByRole('button', { name: ADD_OBJECTIF });

    expect(queryRemixIcon(button, RiAddLine)).not.toBeNull();
    expect(within(button).getByText(ADD_OBJECTIF).className).toContain(
      'sr-only'
    );
  });

  it("n'ouvre que l'objectif pour une période à venir", () => {
    renderEmptyCell({ isFuture: true });

    fireEvent.click(screen.getByRole('button', { name: ADD_OBJECTIF }));

    expect(screen.getByRole('textbox', { name: OBJECTIF })).toBeDefined();
    expect(screen.queryByRole('textbox', { name: RESULTAT })).toBeNull();
  });

  it("ferme aussitôt l'objectif resté ouvert quand le résultat se ferme sans que l'objectif ait reçu le focus", () => {
    renderEmptyCell();
    openBoth();

    fireEvent.keyDown(screen.getByRole('textbox', { name: RESULTAT }), {
      key: 'Escape',
    });

    expect(screen.queryAllByRole('textbox')).toHaveLength(0);
  });

  it("garde l'objectif ouvert dès qu'il a reçu le focus, même si le focus du document est ailleurs quand le résultat se ferme", () => {
    renderEmptyCell();
    openBoth();
    fireEvent.focus(screen.getByRole('textbox', { name: OBJECTIF }));

    fireEvent.keyDown(screen.getByRole('textbox', { name: RESULTAT }), {
      key: 'Escape',
    });

    expect(screen.queryByRole('textbox', { name: RESULTAT })).toBeNull();
    expect(screen.getByRole('textbox', { name: OBJECTIF })).toBeDefined();
  });

  it("garde l'objectif ouvert quand le focus passe du résultat à l'objectif", async () => {
    renderEmptyCell();
    openBoth();
    const resultatInput = screen.getByRole('textbox', {
      name: RESULTAT,
    });
    const objectifInput = screen.getByRole('textbox', {
      name: OBJECTIF,
    });

    act(() => objectifInput.focus());
    fireEvent.blur(resultatInput);

    await waitFor(() =>
      expect(screen.queryByRole('textbox', { name: RESULTAT })).toBeNull()
    );
    expect(screen.getByRole('textbox', { name: OBJECTIF })).toBeDefined();
  });

  it("ne referme jamais un champ en erreur de saisie quand l'autre champ se ferme", async () => {
    renderEmptyCell();
    openBoth();
    const resultatInput = screen.getByRole('textbox', { name: RESULTAT });
    const objectifInput = screen.getByRole('textbox', { name: OBJECTIF });
    fireEvent.change(resultatInput, { target: { value: '1.2.3' } });
    act(() => objectifInput.focus());
    fireEvent.blur(resultatInput);
    await waitFor(() =>
      expect(
        screen.getByText(appLabels.champValeurInvalideErreur)
      ).toBeDefined()
    );

    fireEvent.keyDown(objectifInput, { key: 'Escape' });

    expect(screen.getByRole('textbox', { name: RESULTAT })).toBeDefined();
    expect(screen.getByText(appLabels.champValeurInvalideErreur)).toBeDefined();
  });

  it("ferme l'objectif jamais focalisé quand le résultat perd le focus hors de la cellule, même si sa saisie invalide reste ouverte avec son erreur", async () => {
    renderEmptyCell();
    openBoth();
    const resultatInput = screen.getByRole('textbox', { name: RESULTAT });
    fireEvent.change(resultatInput, { target: { value: '1.2.3' } });

    fireEvent.blur(resultatInput, { relatedTarget: null });

    await waitFor(() =>
      expect(
        screen.getByText(appLabels.champValeurInvalideErreur)
      ).toBeDefined()
    );
    expect(screen.getByRole('textbox', { name: RESULTAT })).toBeDefined();
    expect(screen.queryByRole('textbox', { name: OBJECTIF })).toBeNull();
  });

  it("garde l'objectif jamais focalisé ouvert quand le résultat perd le focus au profit d'un champ de la cellule, y compris quand le résultat inchangé se ferme avant que l'objectif reçoive son focus", async () => {
    renderEmptyCell();
    openBoth();
    const objectifInput = screen.getByRole('textbox', { name: OBJECTIF });

    await act(async () => {
      fireEvent.blur(screen.getByRole('textbox', { name: RESULTAT }), {
        relatedTarget: objectifInput,
      });
    });

    expect(screen.queryByRole('textbox', { name: RESULTAT })).toBeNull();
    expect(screen.getByRole('textbox', { name: OBJECTIF })).toBeDefined();
  });
});

const WARNING = {
  message: 'La somme des sous-indicateurs contredit ce total',
  sumLabel: 'Somme : 90',
  revertLabel: 'Revenir à la somme du détail (90)',
};

const renderCell = ({
  warnings,
  readonly = false,
  resultat = 100,
  objectif = 80,
}: {
  warnings?: Parameters<typeof IndicateurValeursCombinedCell>[0]['warnings'];
  readonly?: boolean;
  resultat?: number | null;
  objectif?: number | null;
}) => {
  const onSave = vi.fn().mockResolvedValue(true);
  render(
    <IndicateurValeursCombinedCell
      periodeLabel="2024"
      resultat={resultat}
      objectif={objectif}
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

  it("affiche la somme sans bouton quand l'avertissement n'a pas de retour possible", () => {
    renderCell({
      warnings: {
        objectif: { message: WARNING.message, sumLabel: WARNING.sumLabel },
      },
    });
    startEditing();

    expect(screen.getByText(WARNING.sumLabel)).toBeDefined();
    expect(
      screen.queryByRole('button', { name: /Utiliser|Revenir/ })
    ).toBeNull();
  });

  it.each([
    {
      field: 'resultat',
      fieldLabel: RESULTAT,
      otherLabel: OBJECTIF,
      other: '80',
    },
    {
      field: 'objectif',
      fieldLabel: OBJECTIF,
      otherLabel: RESULTAT,
      other: '100',
    },
  ] as const)(
    'applique la somme sur le champ $field sans enregistrer ni masquer l’autre valeur de la colonne',
    ({ field, fieldLabel, otherLabel, other }) => {
      const { onSave } = renderCell({ warnings: { [field]: WARNING } });
      fireEvent.click(screen.getByRole('button', { name: fieldLabel }));

      fireEvent.click(
        screen.getByRole('button', { name: WARNING.revertLabel })
      );

      expect(onSave.mock.calls).toEqual([[field, null]]);
      expect(
        screen.getByRole('button', { name: otherLabel }).textContent
      ).toContain(other);
    }
  );

  it.each([
    { field: 'resultat', fieldLabel: RESULTAT, resultat: 100, objectif: null },
    { field: 'objectif', fieldLabel: OBJECTIF, resultat: null, objectif: 80 },
  ] as const)(
    'applique la somme sur le champ $field d’une colonne qui n’a que cette valeur',
    ({ field, fieldLabel, resultat, objectif }) => {
      const { onSave } = renderCell({
        warnings: { [field]: WARNING },
        resultat,
        objectif,
      });
      fireEvent.click(screen.getByRole('button', { name: fieldLabel }));

      fireEvent.click(
        screen.getByRole('button', { name: WARNING.revertLabel })
      );

      expect(onSave.mock.calls).toEqual([[field, null]]);
    }
  );

  it('n’applique la somme que sur le champ en cours de saisie quand les deux champs contredisent leur somme', () => {
    const { onSave } = renderCell({
      warnings: { resultat: WARNING, objectif: WARNING },
    });
    startEditing();

    fireEvent.click(screen.getByRole('button', { name: WARNING.revertLabel }));

    expect(onSave.mock.calls).toEqual([['objectif', null]]);
    expect(
      screen.getByRole('button', { name: RESULTAT }).textContent
    ).toContain('100');
  });

  it('propose d’appliquer la somme avec le libellé « Appliquer »', () => {
    renderCell({ warnings: { objectif: WARNING } });
    startEditing();

    expect(screen.getByText('Appliquer')).toBeDefined();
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
