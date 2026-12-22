// @vitest-environment node
import { SnapshotJalonEnum } from '@tet/domain/referentiels';
import * as echarts from 'echarts';
import { describe, expect, it } from 'vitest';
import { buildScoreEvolutionSeries } from './build-score-evolution-series';

const courant = {
  jalon: SnapshotJalonEnum.COURANT,
  pointFait: 40,
  pointPotentiel: 100,
  pointProgramme: 30,
  pointPasFait: 20,
  pointNonRenseigne: 10,
};
const audit = {
  jalon: SnapshotJalonEnum.AUDIT_EXTERNE_PARTIEL,
  pointFait: 137.58,
  pointPotentiel: 437.5,
  pointProgramme: null,
  pointPasFait: null,
  pointNonVentile: 299.92,
};

describe('Évolution des scores', () => {
  it('distingue la répartition inconnue des points non renseignés', () => {
    const series = buildScoreEvolutionSeries([audit, courant], 'sans-serif');
    expect(
      Object.fromEntries(series.map(({ name, data }) => [name, data]))
    ).toEqual({
      Fait: [31.45, 40],
      Programmé: [0, 30],
      'Pas fait': [0, 20],
      'Non renseigné': [0, 10],
      'Répartition inconnue': [68.55, 0],
    });

    const chart = echarts.init(null, undefined, {
      renderer: 'svg',
      ssr: true,
      width: 800,
      height: 500,
    });
    try {
      chart.setOption({
        xAxis: { type: 'category', data: ['Audit', 'Actuel'] },
        yAxis: { max: 101 },
        series,
      });
      const svg = chart.renderToSVGString();
      expect(svg).toContain('31,45%');
      expect(svg).toContain('137,58/437,5 pts');
      expect(svg).toContain('40/100 pts');
    } finally {
      chart.dispose();
    }
  });

  it('conserve les quatre catégories pour les sauvegardes complètes', () => {
    expect(buildScoreEvolutionSeries([courant], 'sans-serif')).toHaveLength(4);
  });
});
