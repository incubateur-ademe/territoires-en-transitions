import {
  RiArrowDownSLine,
  RiExpandDiagonalLine,
  RiLinkUnlink,
} from '@remixicon/react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { SousIndicateurRowActionButton } from './sous-indicateur-row-action.button';

describe('SousIndicateurRowActionButton', () => {
  it('se comporte comme un bouton quand on lui donne une action', () => {
    const onClick = vi.fn();
    render(
      <SousIndicateurRowActionButton
        icon={<RiLinkUnlink />}
        label="Dissocier Papier"
        tooltip="Détacher du parent"
        onClick={onClick}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: 'Dissocier Papier' }));

    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('se comporte comme un lien quand on lui donne une destination', () => {
    render(
      <SousIndicateurRowActionButton
        icon={<RiExpandDiagonalLine />}
        label="Ouvrir Papier"
        tooltip="Ouvrir Papier"
        href="/papier"
      />
    );

    expect(
      screen.getByRole('link', { name: 'Ouvrir Papier' }).getAttribute('href')
    ).toBe('/papier');
  });

  it("annonce l'état déplié quand il est donné", () => {
    render(
      <SousIndicateurRowActionButton
        icon={<RiArrowDownSLine />}
        label="Replier Papier"
        tooltip="Replier Papier"
        isExpanded
        onClick={vi.fn()}
      />
    );

    expect(
      screen
        .getByRole('button', { name: 'Replier Papier' })
        .getAttribute('aria-expanded')
    ).toBe('true');
  });

  it("explique au survol ce que fait l'action", async () => {
    render(
      <SousIndicateurRowActionButton
        icon={<RiLinkUnlink />}
        label="Dissocier Papier"
        tooltip="Détacher du parent"
        onClick={vi.fn()}
      />
    );

    fireEvent.mouseEnter(
      screen.getByRole('button', { name: 'Dissocier Papier' })
    );

    expect((await screen.findByRole('tooltip')).textContent).toBe(
      'Détacher du parent'
    );
  });
});
