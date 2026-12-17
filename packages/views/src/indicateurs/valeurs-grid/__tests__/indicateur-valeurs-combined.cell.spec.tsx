import { viewsLabels } from '../../../labels/catalog';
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
const ADD_DONNEE = viewsLabels.indicateurChampValeur(
  viewsLabels.indicateurAjouterDonnee,
  PERIODE_LABEL
);
const ADD_OBJECTIF = viewsLabels.indicateurChampValeur(
  viewsLabels.indicateurAjouterObjectif,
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

    expect(button.querySelector('[class*="add-line"]')).not.toBeNull();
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
        screen.getByText(viewsLabels.champValeurInvalideErreur)
      ).toBeDefined()
    );

    fireEvent.keyDown(objectifInput, { key: 'Escape' });

    expect(screen.getByRole('textbox', { name: RESULTAT })).toBeDefined();
    expect(
      screen.getByText(viewsLabels.champValeurInvalideErreur)
    ).toBeDefined();
  });

  it("ferme l'objectif jamais focalisé quand le résultat perd le focus hors de la cellule, même si sa saisie invalide reste ouverte avec son erreur", async () => {
    renderEmptyCell();
    openBoth();
    const resultatInput = screen.getByRole('textbox', { name: RESULTAT });
    fireEvent.change(resultatInput, { target: { value: '1.2.3' } });

    fireEvent.blur(resultatInput, { relatedTarget: null });

    await waitFor(() =>
      expect(
        screen.getByText(viewsLabels.champValeurInvalideErreur)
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
