import { appLabels } from '@/app/labels/catalog';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { SousIndicateurNameEditor } from './sous-indicateur-name.editor';

const FULL_CELL_WIDTH_CLASSNAME = 'w-full';
const NAME_HEIGHT_CLASSNAME = 'h-6';

const renderEditor = ({ shouldEdit }: { shouldEdit: boolean }) =>
  render(
    <SousIndicateurNameEditor
      label="Verre"
      shouldEdit={shouldEdit}
      onRename={vi.fn()}
      onEditingEnd={vi.fn()}
    />
  );

describe('SousIndicateurNameEditor', () => {
  it("ouvre l'édition quand la ligne existe déjà puis est désignée à éditer", () => {
    const { rerender } = renderEditor({ shouldEdit: false });
    expect(
      screen.queryByRole('textbox', {
        name: appLabels.indicateurSousIndicateurNom,
      })
    ).toBeNull();

    rerender(
      <SousIndicateurNameEditor
        label="Verre"
        shouldEdit
        onRename={vi.fn()}
        onEditingEnd={vi.fn()}
      />
    );

    expect(
      screen.getByRole('textbox', {
        name: appLabels.indicateurSousIndicateurNom,
      })
    ).toBeDefined();
  });

  it("n'enregistre pas le nom quand Entrée valide une composition de saisie", () => {
    const onRename = vi.fn();
    render(
      <SousIndicateurNameEditor
        label="Verre"
        shouldEdit
        onRename={onRename}
        onEditingEnd={vi.fn()}
      />
    );
    const input = screen.getByRole('textbox', {
      name: appLabels.indicateurSousIndicateurNom,
    });

    fireEvent.change(input, { target: { value: 'Pap' } });
    fireEvent.keyDown(input, { key: 'Enter', isComposing: true });

    expect(onRename).not.toHaveBeenCalled();
    expect(
      screen.getByRole('textbox', {
        name: appLabels.indicateurSousIndicateurNom,
      })
    ).toBeDefined();
  });

  it("n'enregistre le nom qu'une fois quand le blur suit Entrée avant le rendu", () => {
    const onRename = vi.fn().mockResolvedValue(undefined);
    render(
      <SousIndicateurNameEditor
        label="Verre"
        shouldEdit
        onRename={onRename}
        onEditingEnd={vi.fn()}
      />
    );
    const input = screen.getByRole('textbox', {
      name: appLabels.indicateurSousIndicateurNom,
    });

    fireEvent.change(input, { target: { value: 'Papier' } });
    act(() => {
      fireEvent.keyDown(input, { key: 'Enter' });
      fireEvent.blur(input);
    });

    expect(onRename).toHaveBeenCalledTimes(1);
    expect(onRename).toHaveBeenCalledWith('Papier');
  });

  it("affiche le nouveau nom tant que le renommage est en cours, sans repasser par l'ancien", () => {
    render(
      <SousIndicateurNameEditor
        label="Verre"
        shouldEdit
        onRename={() => new Promise<void>(() => undefined)}
        onEditingEnd={vi.fn()}
      />
    );
    const input = screen.getByRole('textbox', {
      name: appLabels.indicateurSousIndicateurNom,
    });

    fireEvent.change(input, { target: { value: 'Papier' } });
    fireEvent.keyDown(input, { key: 'Enter' });

    expect(
      screen.getByRole('button', {
        name: appLabels.indicateurSousIndicateurRenommer({ label: 'Papier' }),
      })
    ).toBeDefined();
  });

  it("affiche le nom reçu du serveur une fois le renommage terminé, l'ancien si le renommage a échoué", async () => {
    let settleRename: () => void = () => undefined;
    render(
      <SousIndicateurNameEditor
        label="Verre"
        shouldEdit
        onRename={() =>
          new Promise<void>((resolve) => {
            settleRename = resolve;
          })
        }
        onEditingEnd={vi.fn()}
      />
    );
    const input = screen.getByRole('textbox', {
      name: appLabels.indicateurSousIndicateurNom,
    });
    fireEvent.change(input, { target: { value: 'Papier' } });
    fireEvent.keyDown(input, { key: 'Enter' });

    await act(async () => settleRename());

    expect(
      screen.getByRole('button', {
        name: appLabels.indicateurSousIndicateurRenommer({ label: 'Verre' }),
      })
    ).toBeDefined();
  });

  it('étend la zone cliquable du nom à toute la largeur de la cellule, et pas seulement au texte', () => {
    renderEditor({ shouldEdit: false });

    const renameButton = screen.getByRole('button', {
      name: appLabels.indicateurSousIndicateurRenommer({ label: 'Verre' }),
    });

    expect(renameButton.className).toContain(FULL_CELL_WIDTH_CLASSNAME);
  });

  it('grise au survol le texte du nom seulement, pas toute la zone cliquable', () => {
    renderEditor({ shouldEdit: false });

    const renameButton = screen.getByRole('button', {
      name: appLabels.indicateurSousIndicateurRenommer({ label: 'Verre' }),
    });
    const nameText = within(renameButton).getByText('Verre');

    expect({
      buttonClassName: renameButton.className,
      textClassName: nameText.className,
    }).toEqual({
      buttonClassName: expect.not.stringContaining('bg-grey-3'),
      textClassName: expect.stringContaining('group-hover/name:bg-grey-3'),
    });
  });

  it("donne au champ d'édition la même hauteur fixe que le texte, sans bordure ni padding du champ du design system, pour ne pas agrandir la ligne", () => {
    renderEditor({ shouldEdit: true });

    const input = screen.getByRole('textbox', {
      name: appLabels.indicateurSousIndicateurNom,
    });

    expect({
      inputClassName: input.className,
      containerClassName: input.parentElement?.className,
    }).toEqual({
      inputClassName: expect.stringMatching(
        new RegExp(`\\b${NAME_HEIGHT_CLASSNAME}\\b`)
      ),
      containerClassName: expect.not.stringContaining('border'),
    });
  });

  it('donne au texte du nom une hauteur fixe, la même que celle du champ d’édition', () => {
    renderEditor({ shouldEdit: false });

    const button = screen.getByRole('button', {
      name: appLabels.indicateurSousIndicateurRenommer({ label: 'Verre' }),
    });

    expect(within(button).getByText('Verre').className).toMatch(
      new RegExp(`\\b${NAME_HEIGHT_CLASSNAME}\\b`)
    );
  });

  it('ajuste la largeur du champ au nom saisi, pour que le contour ne couvre que le mot', () => {
    renderEditor({ shouldEdit: true });

    const input = screen.getByRole('textbox', {
      name: appLabels.indicateurSousIndicateurNom,
    });
    const widthBeforeTyping = input.style.width;
    fireEvent.change(input, { target: { value: 'Verre recyclé' } });

    expect({
      before: widthBeforeTyping,
      after: input.style.width,
    }).toEqual({
      before: 'calc(6ch + 0.5rem)',
      after: 'calc(14ch + 0.5rem)',
    });
  });

  it('limite le nom à 300 caractères, comme à la création', () => {
    renderEditor({ shouldEdit: true });

    expect(
      screen
        .getByRole('textbox', { name: appLabels.indicateurSousIndicateurNom })
        .getAttribute('maxlength')
    ).toBe('300');
  });
});
