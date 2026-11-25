import { appLabels } from '@/app/labels/catalog';
import { fireEvent, render, screen } from '@testing-library/react';
import type { IndicateurDetaille } from '@tet/domain/indicateurs';
import { describe, expect, it, vi } from 'vitest';
import type { IndicateurChartInfo } from '../../../data/use-indicateur-chart';
import { toIndicateurActions } from '../../../table/to-indicateur-actions.fixture';
import { IndicateurActionsProvider } from '../../context/indicateur-actions.context';
import { IndicateurDataProvider } from '../../context/indicateur-data.context';
import { IndicateurPredefiniToolbar } from './indicateur-predefini-toolbar.view';

vi.mock('../../../chart/indicateur-chart.png-export', () => ({
  IndicateurChartPngExport: () => (
    <div role="status" aria-label="export du graphique du parent" />
  ),
}));
const toIndicateur = ({
  sansValeurUtilisateur,
  enfants,
}: {
  sansValeurUtilisateur: boolean;
  enfants: { id: number; titre: string }[];
}): IndicateurDetaille =>
  ({
    id: 10,
    collectiviteId: null,
    groupementId: null,
    identifiantReferentiel: 'emission_polluants_atmo',
    titre: 'Émissions de polluants atmosphériques',
    unite: 'tonnes',
    periodicite: 'annuelle',
    totalEstCumulDesSousIndicateurs: true,
    sansValeurUtilisateur,
    estFavori: false,
    enfants,
  } as IndicateurDetaille);

const renderToolbar = ({
  sansValeurUtilisateur,
  hasValeurPropre = false,
  enfants = [{ id: 11, titre: 'NOx' }],
}: {
  sansValeurUtilisateur: boolean;
  hasValeurPropre?: boolean;
  enfants?: { id: number; titre: string }[];
}) =>
  render(
    <IndicateurDataProvider
      value={{
        indicateur: toIndicateur({ sansValeurUtilisateur, enfants }),
        canMutateIndicateur: true,
        canMutateValeur: true,
      }}
    >
      <IndicateurActionsProvider value={toIndicateurActions()}>
        <IndicateurPredefiniToolbar
          chartInfo={{ hasValeur: hasValeurPropre } as IndicateurChartInfo}
          hasCollectivitePermission={() => true}
        />
      </IndicateurActionsProvider>
    </IndicateurDataProvider>
  );

const TELECHARGER_LE_GRAPHIQUE = { name: appLabels.telechargerLeGraphiquePng };

const openOptions = (): void => {
  fireEvent.click(
    screen.getByRole('button', { name: appLabels.indicateurOptions })
  );
};

describe('IndicateurPredefiniToolbar : téléchargement du graphique', () => {
  it.each([
    ['avec valeurs propres', false],
    ['composé sans valeur propre', true],
  ])(
    'télécharge le graphique de la page pour un indicateur %s qui a des sous-indicateurs',
    (_, sansValeurUtilisateur) => {
      renderToolbar({ sansValeurUtilisateur, hasValeurPropre: true });

      openOptions();
      fireEvent.click(screen.getByRole('button', TELECHARGER_LE_GRAPHIQUE));

      expect(
        screen.getByRole('status', { name: 'export du graphique du parent' })
      ).toBeDefined();
    }
  );

  it("télécharge le graphique de l'indicateur quand il n'a pas de sous-indicateur", () => {
    renderToolbar({
      sansValeurUtilisateur: false,
      hasValeurPropre: true,
      enfants: [],
    });

    openOptions();
    fireEvent.click(screen.getByRole('button', TELECHARGER_LE_GRAPHIQUE));

    expect(
      screen.getByRole('status', { name: 'export du graphique du parent' })
    ).toBeDefined();
  });

  it.each([
    ['sans sous-indicateur', []],
    ['avec sous-indicateurs', [{ id: 11, titre: 'NOx' }]],
  ])(
    "ne propose pas de télécharger le graphique d'un indicateur %s quand il n'a aucune valeur",
    (_, enfants) => {
      renderToolbar({ sansValeurUtilisateur: false, enfants });

      openOptions();

      expect(screen.queryByRole('button', TELECHARGER_LE_GRAPHIQUE)).toBeNull();
    }
  );
});
