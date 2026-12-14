import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { PagePcaetOnglet } from './page-pcaet-onglets.utils';
import { PagePcaetOnglets } from './page-pcaet.onglets';

const PATHNAME = '/collectivites/200000001/rennes-metropole/pcaet/42';

vi.mock('next/navigation', () => ({
  usePathname: () => PATHNAME,
}));

const renderOnglets = (ongletActif: PagePcaetOnglet) =>
  render(
    <PagePcaetOnglets
      porteur={{ code: '200000001', nom: 'Rennes Métropole' }}
      pcaetId={42}
      ongletActif={ongletActif}
    >
      contenu
    </PagePcaetOnglets>
  );

const listOngletsSelectionnes = () =>
  screen
    .getAllByRole('tab')
    .filter((tab) => tab.getAttribute('aria-selected') === 'true')
    .map((tab) => tab.textContent);

describe('PagePcaetOnglets', () => {
  afterEach(cleanup);

  it.each([
    ['diagnostic', 'Diagnostic et objectifs'],
    ['programme', 'Programme d’actions'],
    ['documents', 'Documents'],
  ] as const)(
    'sur l’onglet %s, seul cet onglet est sélectionné',
    (onglet, label) => {
      renderOnglets(onglet);

      expect(listOngletsSelectionnes()).toEqual([label]);
    }
  );
});
