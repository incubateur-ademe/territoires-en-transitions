import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MaintenanceBanner } from './maintenance.banner';

describe('MaintenanceBanner', () => {
  afterEach(() => vi.unstubAllEnvs());

  it('affiche le message de MAINTENANCE_MESSAGE en texte brut', () => {
    vi.stubEnv('MAINTENANCE_MESSAGE', 'Maintenance <b>ce soir</b>');
    render(<MaintenanceBanner />);

    expect(screen.getByRole('alert').textContent).toBe(
      'Maintenance <b>ce soir</b>'
    );
  });

  it("n'affiche rien sans message", () => {
    vi.stubEnv('MAINTENANCE_MESSAGE', ' ');
    render(<MaintenanceBanner />);

    expect(screen.queryByRole('alert')).toBeNull();
  });
});
