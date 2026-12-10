import { appLabels } from '@/app/labels/catalog';
import { fireEvent, render, screen } from '@testing-library/react';
import type { IndicateurDetaille } from '@tet/domain/indicateurs';
import { describe, expect, it, vi } from 'vitest';
import type { IndicateurChartInfo } from '../../../data/use-indicateur-chart';
import { toIndicateurActions } from '../../../table/to-indicateur-actions.fixture';
import { IndicateurActionsProvider } from '../../context/indicateur-actions.context';
import { IndicateurDataProvider } from '../../context/indicateur-data.context';
import { IndicateurPersoToolbar } from './indicateur-perso-toolbar.view';

vi.mock('../../../chart/indicateur-chart.png-export', () => ({
  IndicateurChartPngExport: () => (
    <div role="status" aria-label="export du graphique du parent" />
  ),
}));
vi.mock(
  '../../content/sous-indicateurs/indicateur-sous-indicateurs-chart.png-export',
  () => ({
    IndicateurSousIndicateursChartPngExport: () => (
      <div
        role="status"
        aria-label="export du graphique des sous-indicateurs"
      />
    ),
  })
);

const toIndicateur = ({
  enfants,
}: {
  enfants: { id: number; titre: string }[];
}): IndicateurDetaille =>
  ({
    id: 10,
    titre: 'Déchets',
    unite: 't',
    periodicite: 'annuelle',
    totalEstCumulDesSousIndicateurs: true,
    estFavori: false,
    enfants,
  } as IndicateurDetaille);

const renderToolbar = ({
  enfants = [],
  hasValeurPropre = false,
}: {
  enfants?: { id: number; titre: string }[];
  hasValeurPropre?: boolean;
} = {}) => {
  render(
    <IndicateurDataProvider
      value={{
        indicateur: toIndicateur({ enfants }),
        canMutateIndicateur: true,
        canMutateValeur: true,
      }}
    >
      <IndicateurActionsProvider value={toIndicateurActions()}>
        <IndicateurPersoToolbar
          chartInfo={{ hasValeur: hasValeurPropre } as IndicateurChartInfo}
          hasCollectivitePermission={() => true}
        />
      </IndicateurActionsProvider>
    </IndicateurDataProvider>
  );
};

const CREER = { name: appLabels.indicateurCreerSousIndicateur };

describe('IndicateurPersoToolbar : création d un sous-indicateur', () => {
  it('ne propose pas de créer un sous-indicateur dans le bandeau du titre', () => {
    renderToolbar();

    expect(screen.queryByRole('button', CREER)).toBeNull();
  });
});

const OPTIONS = { name: appLabels.indicateurOptions };
const TELECHARGER_LE_GRAPHIQUE = { name: appLabels.telechargerLeGraphiquePng };

const openOptions = (): void => {
  fireEvent.click(screen.getByRole('button', OPTIONS));
};

describe('IndicateurPersoToolbar : téléchargement du graphique', () => {
  it("propose de télécharger le graphique d'un perso qui a des sous-indicateurs, même sans valeur propre", () => {
    renderToolbar({ enfants: [{ id: 11, titre: 'Ménagers' }] });

    openOptions();

    expect(screen.getByRole('button', TELECHARGER_LE_GRAPHIQUE)).toBeDefined();
  });

  it('télécharge le graphique du parent pour un indicateur qui a des valeurs et pas de sous-indicateur', () => {
    renderToolbar({ hasValeurPropre: true });

    openOptions();
    fireEvent.click(screen.getByRole('button', TELECHARGER_LE_GRAPHIQUE));

    expect(
      screen.getByRole('status', { name: 'export du graphique du parent' })
    ).toBeDefined();
  });

  it('ne propose pas de télécharger le graphique sans sous-indicateur ni valeur', () => {
    renderToolbar();

    openOptions();

    expect(
      screen.getByRole('button', { name: appLabels.indicateurTelechargerExcel })
    ).toBeDefined();
    expect(screen.queryByRole('button', TELECHARGER_LE_GRAPHIQUE)).toBeNull();
  });

  it("télécharge le graphique des sous-indicateurs plutôt que celui du parent quand l'indicateur a des sous-indicateurs", () => {
    renderToolbar({
      enfants: [{ id: 11, titre: 'Ménagers' }],
      hasValeurPropre: true,
    });

    openOptions();
    fireEvent.click(screen.getByRole('button', TELECHARGER_LE_GRAPHIQUE));

    expect(
      screen.getByRole('status', {
        name: 'export du graphique des sous-indicateurs',
      })
    ).toBeDefined();
    expect(
      screen.queryByRole('status', { name: 'export du graphique du parent' })
    ).toBeNull();
  });
});
