import { appLabels } from '@/app/labels/catalog';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { IndicateurUniteInput } from './indicateur-unite.input';

const getUniteInput = (): HTMLInputElement =>
  screen.getByRole('textbox', {
    name: new RegExp(`^${appLabels.indicateurUnite}`),
  });

const getHoverTarget = (): HTMLElement => {
  const target = getUniteInput().parentElement?.parentElement;
  if (!target) {
    throw new Error("Le champ d'unité n'est pas enveloppé");
  }
  return target;
};

const changeUnite = (unite: string): void => {
  fireEvent.change(getUniteInput(), { target: { value: unite } });
  fireEvent.blur(getUniteInput());
};

describe('IndicateurUniteInput', () => {
  it("enregistre l'unité saisie quand le champ perd le focus", () => {
    const updateUnite = vi.fn();
    render(
      <IndicateurUniteInput
        titre="Déchets collectés"
        unite="t"
        hasSousIndicateurs={false}
        updateUnite={updateUnite}
      />
    );

    changeUnite('kg');

    expect(updateUnite).toHaveBeenCalledWith('kg');
  });

  it("affiche l'unité reçue après le premier rendu, comme celle héritée du parent une fois rechargée", () => {
    const { rerender } = render(
      <IndicateurUniteInput
        titre="Verre"
        unite=""
        hasSousIndicateurs={false}
        parentTitre="Déchets"
        updateUnite={vi.fn()}
      />
    );

    rerender(
      <IndicateurUniteInput
        titre="Verre"
        unite="t"
        hasSousIndicateurs={false}
        parentTitre="Déchets"
        updateUnite={vi.fn()}
      />
    );

    expect(getUniteInput().value).toBe('t');
  });

  it("désactive le champ d'un sous-indicateur et n'affiche pas directement l'explication", () => {
    render(
      <IndicateurUniteInput
        titre="Verre"
        unite="t"
        hasSousIndicateurs={false}
        parentTitre="Déchets"
        updateUnite={vi.fn()}
      />
    );

    expect(getUniteInput().disabled).toBe(true);
    expect(screen.queryByRole('tooltip')).toBeNull();
  });

  it("explique au survol du champ désactivé d'un sous-indicateur qu'il s'appuie sur l'unité du parent", async () => {
    render(
      <IndicateurUniteInput
        titre="Verre"
        unite="t"
        hasSousIndicateurs={false}
        parentTitre="Déchets"
        updateUnite={vi.fn()}
      />
    );

    fireEvent.mouseEnter(getHoverTarget());

    expect((await screen.findByRole('tooltip')).textContent).toBe(
      appLabels.indicateurUniteDuParent({ parent: 'Déchets' })
    );
  });

  it("décrit le champ désactivé d'un sous-indicateur par l'unité de son parent pour les lecteurs d'écran", () => {
    render(
      <IndicateurUniteInput
        titre="Verre"
        unite="t"
        hasSousIndicateurs={false}
        parentTitre="Déchets"
        updateUnite={vi.fn()}
      />
    );

    expect(
      screen.getByRole('textbox', {
        name: new RegExp(`^${appLabels.indicateurUnite}`),
        description: appLabels.indicateurUniteDuParent({ parent: 'Déchets' }),
      })
    ).toBeDefined();
  });

  it("garde le champ modifiable et sans explication quand l'indicateur n'a pas de parent", () => {
    render(
      <IndicateurUniteInput
        titre="Déchets collectés"
        unite="t"
        hasSousIndicateurs={false}
        updateUnite={vi.fn()}
      />
    );

    expect(getUniteInput().disabled).toBe(false);
    expect(screen.queryByText(/s'appuie sur l'unité/)).toBeNull();
  });

  it("garde le champ désactivé sans le droit de modifier, sans prétendre qu'il vient du parent", () => {
    render(
      <IndicateurUniteInput
        titre="Déchets collectés"
        unite="t"
        hasSousIndicateurs={false}
        disabled
        updateUnite={vi.fn()}
      />
    );

    expect(getUniteInput().disabled).toBe(true);
    expect(screen.queryByText(/s'appuie sur l'unité/)).toBeNull();
  });

  it("avertit que tous les sous-indicateurs seront mis à jour avant de changer l'unité, et l'enregistre à la confirmation", () => {
    const updateUnite = vi.fn();
    render(
      <IndicateurUniteInput
        titre="Déchets collectés"
        unite="t"
        hasSousIndicateurs
        updateUnite={updateUnite}
      />
    );

    changeUnite('kg');

    expect(updateUnite).not.toHaveBeenCalled();
    expect(
      screen.getByText(appLabels.indicateurUniteChangementTitre)
    ).toBeDefined();
    expect(screen.getByText('Déchets collectés')).toBeDefined();
    expect(
      screen.getByText(appLabels.indicateurUniteChangementSousIndicateursTitre)
    ).toBeDefined();
    expect(
      screen.getByText(
        appLabels.indicateurUniteChangementSousIndicateursDescription
      )
    ).toBeDefined();

    fireEvent.click(screen.getByRole('button', { name: appLabels.confirmer }));

    expect(updateUnite).toHaveBeenCalledTimes(1);
    expect(updateUnite).toHaveBeenCalledWith('kg');
    expect(getUniteInput().value).toBe('kg');
  });

  it("remet l'unité actuelle et n'enregistre rien quand on annule le changement", () => {
    const updateUnite = vi.fn();
    render(
      <IndicateurUniteInput
        titre="Déchets collectés"
        unite="t"
        hasSousIndicateurs
        updateUnite={updateUnite}
      />
    );

    changeUnite('kg');
    fireEvent.click(screen.getByRole('button', { name: 'Annuler' }));

    expect(updateUnite).not.toHaveBeenCalled();
    expect(getUniteInput().value).toBe('t');
  });

  it("ferme la confirmation quand l'unité reçue change pendant qu'elle est ouverte, pour ne pas confirmer une valeur périmée", () => {
    const props = {
      titre: 'Déchets collectés',
      hasSousIndicateurs: true,
      updateUnite: vi.fn(),
    };
    const { rerender } = render(<IndicateurUniteInput {...props} unite="t" />);

    changeUnite('kg');
    rerender(<IndicateurUniteInput {...props} unite="m3" />);

    expect(
      screen.queryByText(
        appLabels.indicateurUniteChangementSousIndicateursTitre
      )
    ).toBeNull();
    expect(getUniteInput().value).toBe('m3');
  });

  it("ne redemande pas confirmation quand le champ reperd le focus après la confirmation, avant que l'unité reçue soit rafraîchie", () => {
    const updateUnite = vi.fn();
    render(
      <IndicateurUniteInput
        titre="Déchets collectés"
        unite="t"
        hasSousIndicateurs
        updateUnite={updateUnite}
      />
    );

    changeUnite('kg');
    fireEvent.click(screen.getByRole('button', { name: appLabels.confirmer }));
    fireEvent.blur(getUniteInput());

    expect(
      screen.queryByText(
        appLabels.indicateurUniteChangementSousIndicateursTitre
      )
    ).toBeNull();
    expect(updateUnite).toHaveBeenCalledTimes(1);
  });

  it("ne demande pas confirmation quand l'unité ne diffère que par des espaces", () => {
    render(
      <IndicateurUniteInput
        titre="Déchets collectés"
        unite="t"
        hasSousIndicateurs
        updateUnite={vi.fn()}
      />
    );

    changeUnite('t ');

    expect(
      screen.queryByText(
        appLabels.indicateurUniteChangementSousIndicateursTitre
      )
    ).toBeNull();
  });

  it("ne demande pas confirmation quand l'unité n'a pas changé", () => {
    render(
      <IndicateurUniteInput
        titre="Déchets collectés"
        unite="t"
        hasSousIndicateurs
        updateUnite={vi.fn()}
      />
    );

    changeUnite('t');

    expect(
      screen.queryByText(
        appLabels.indicateurUniteChangementSousIndicateursTitre
      )
    ).toBeNull();
  });
});
