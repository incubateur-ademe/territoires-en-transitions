import { appLabels } from '@/app/labels/catalog';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { SousIndicateurOpenLink } from './sous-indicateur-open.link';

const getOpenLink = (): HTMLElement =>
  screen.getByRole('link', {
    name: appLabels.indicateurSousIndicateurOuvrir({ label: 'Papier' }),
  });

describe('SousIndicateurOpenLink', () => {
  it('ouvre le sous-indicateur avec des flèches en diagonale', () => {
    render(<SousIndicateurOpenLink label="Papier" href="/papier" />);

    expect(
      getOpenLink().querySelector('.ri-expand-diagonal-line')
    ).not.toBeNull();
  });

  it('pointe vers la page du sous-indicateur', () => {
    render(<SousIndicateurOpenLink label="Papier" href="/papier" />);

    expect(getOpenLink().getAttribute('href')).toBe('/papier');
  });

  it('dit au survol ce que fait la flèche', async () => {
    render(<SousIndicateurOpenLink label="Papier" href="/papier" />);

    fireEvent.mouseEnter(getOpenLink());

    expect((await screen.findByRole('tooltip')).textContent).toBe(
      appLabels.indicateurSousIndicateurOuvrir({ label: 'Papier' })
    );
  });
});
