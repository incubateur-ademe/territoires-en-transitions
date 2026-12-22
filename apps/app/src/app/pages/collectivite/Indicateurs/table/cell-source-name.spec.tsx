import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { IndicateurChartProvider } from '../detail/context/indicateur-chart.context';
import type { IndicateurChartInfo } from '../data/use-indicateur-chart';
import type { SourceType } from '../types';
import { CellSourceName } from './cell-source-name';

type Source = Parameters<typeof CellSourceName>[0]['source'];

const toSource = (overrides: Partial<Source>): Source =>
  ({
    source: 'snbc',
    libelle: 'SNBC',
    calculAuto: false,
    metadonnees: [],
    ...overrides,
  } as Source);

const toChartInfo = (
  overrides: Pick<IndicateurChartInfo, 'getColorBySourceId' | 'getSourceLabel'>
): IndicateurChartInfo => overrides as IndicateurChartInfo;

const renderCell = (
  source: Source,
  getSourceLabel = vi.fn(),
  type: SourceType = 'resultat'
) => {
  const chartInfo = toChartInfo({
    getColorBySourceId: vi.fn(() => '#123456'),
    getSourceLabel: getSourceLabel.mockReturnValue('Libellé injecté'),
  });
  render(
    <IndicateurChartProvider value={{ chartInfo }}>
      <table>
        <tbody>
          <tr>
            <CellSourceName source={source} type={type} />
          </tr>
        </tbody>
      </table>
    </IndicateurChartProvider>
  );
  return chartInfo;
};

describe('CellSourceName', () => {
  it('affiche le libellé fourni par le contexte du graphique', () => {
    const getSourceLabel = vi.fn();
    renderCell(toSource({}), getSourceLabel);

    expect(screen.getByText('Libellé injecté')).toBeTruthy();
    expect(getSourceLabel).toHaveBeenCalledWith('snbc', 'SNBC', 'resultat');
  });

  it('demande la couleur de la source au contexte du graphique', () => {
    const chartInfo = renderCell(toSource({}));

    expect(chartInfo.getColorBySourceId).toHaveBeenCalledWith(
      'snbc',
      'resultat'
    );
  });

  it('n’utilise pas le libellé du contexte pour la source de la collectivité', () => {
    const getSourceLabel = vi.fn();
    renderCell(toSource({ source: 'collectivite' }), getSourceLabel);

    expect(getSourceLabel).not.toHaveBeenCalled();
  });

  it.each<SourceType>(['resultat', 'objectif'])(
    'affiche pour les données de la collectivité la ligne continue des résultats de la collectivité, même quand la ligne porte des objectifs (%s)',
    (type) => {
      const chartInfo = renderCell(
        toSource({ source: 'collectivite' }),
        vi.fn(),
        type
      );

      const lineSegments = screen
        .getByRole('rowheader')
        .querySelectorAll<HTMLElement>('[style]');

      expect({
        colorRequest: vi.mocked(chartInfo.getColorBySourceId).mock.calls,
        lineSegmentColors: [...lineSegments].map(
          ({ style }) => style.backgroundColor
        ),
      }).toEqual({
        colorRequest: [['collectivite', 'resultat']],
        lineSegmentColors: ['rgb(18, 52, 86)'],
      });
    }
  );

  describe("icône d'information", () => {
    const METADONNEE = { id: 1, nomDonnees: 'Données', dateVersion: '2024' };

    it('prend toute la largeur restante après le libellé pour que l’icône soit toujours à droite, quelle que soit la longueur du libellé', () => {
      renderCell(
        toSource({ metadonnees: [METADONNEE] as Source['metadonnees'] })
      );

      expect(screen.getByText('Libellé injecté').className).toContain('flex-1');
    });

    it('ne se réduit pas quand le libellé est long', () => {
      renderCell(
        toSource({ metadonnees: [METADONNEE] as Source['metadonnees'] })
      );

      const icon = document.querySelector('[class*="information-line"]');

      expect(icon?.className).toContain('shrink-0');
    });
  });
});
