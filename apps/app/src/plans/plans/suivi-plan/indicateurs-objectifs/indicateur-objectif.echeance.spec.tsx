import { computeAvancementObjectif } from '@tet/domain/plans';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { IndicateurObjectifEcheance } from './indicateur-objectif.echeance';

// l'exemple d'Ugo : 152 en 2015, 124 en 2024, objectif 90 en 2030
const ges = {
  depart: { annee: 2015, valeur: 152 },
  dernier: { annee: 2024, valeur: 124 },
  cible: { annee: 2030, valeur: 90 },
  anneeCourante: 2031,
};

const renderEcheance = (params: Partial<typeof ges> = {}) => {
  const avancement = computeAvancementObjectif({ ...ges, ...params });
  if (!avancement) {
    throw new Error('avancement attendu');
  }
  render(
    <IndicateurObjectifEcheance
      avancement={avancement}
      formatValeur={(valeur) => `${valeur} kteq`}
    />
  );
  // le Badge préfixe son `data-test`
  return screen.getByText(
    (_, element) =>
      element?.getAttribute('data-test') ===
      'Badge-plans.suivi.indicateurs-objectifs.echeance-verdict'
  ).textContent;
};

describe('IndicateurObjectifEcheance', () => {
  it('dit l’objectif manqué, avec le dernier résultat', () => {
    expect(renderEcheance()).toBe(
      'Objectif 2030 non atteint (124 kteq au lieu de 90 kteq)'
    );
  });

  it('dit l’objectif atteint à temps', () => {
    expect(renderEcheance({ dernier: { annee: 2030, valeur: 88 } })).toBe(
      'Objectif 2030 atteint'
    );
  });
});
