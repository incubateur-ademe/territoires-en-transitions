import {
  computeCheminParcouru,
  computeTendanceObjectif,
  IndicateurResultat,
} from '@tet/domain/plans';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { toLocaleFixed } from '@/app/utils/to-locale-fixed';
import { IndicateurObjectifTendance } from './indicateur-objectif.tendance';

const serie = (valeurs: Record<number, number>): IndicateurResultat[] =>
  Object.entries(valeurs).map(([annee, valeur]) => ({
    dateValeur: `${annee}-01-01`,
    valeur,
    source: { type: 'collectivite' },
  }));

// l'exemple du proto : 152 en 2015, −3/an de 2021 à 2024, objectif 90 en 2030
const depart = { annee: 2015, valeur: 152 };
const cible = { annee: 2030, valeur: 90 };
const GES = { 2015: 152, 2021: 133, 2022: 130, 2024: 124 };

const renderTendance = ({
  valeurs = GES,
  unite = 'kteq',
  precision = 1,
}: {
  valeurs?: Record<number, number>;
  unite?: string;
  precision?: number;
} = {}) => {
  const points = serie(valeurs);
  const dernier = points.at(-1);
  if (!dernier) {
    throw new Error('résultat attendu');
  }
  return render(
    <IndicateurObjectifTendance
      depart={depart}
      cible={cible}
      chemin={computeCheminParcouru(
        depart,
        {
          annee: Number(dernier.dateValeur.slice(0, 4)),
          valeur: dernier.valeur,
        },
        cible
      )}
      tendance={computeTendanceObjectif({ points, depart, cible })}
      unite={unite}
      precision={precision}
      formatNombre={(valeur) => toLocaleFixed(valeur, precision)}
    />
  );
};

const getByDataTest = (suffixe: string) =>
  screen.getByText(
    (_, element) =>
      element?.getAttribute('data-test') ===
      `plans.suivi.indicateurs-objectifs.${suffixe}`
  );

// le Badge préfixe son `data-test`
const getVerdict = () =>
  screen.getByText(
    (_, element) =>
      element?.getAttribute('data-test') ===
      'Badge-plans.suivi.indicateurs-objectifs.tendance-verdict'
  );

describe('IndicateurObjectifTendance', () => {
  it('dit la part de l’objectif atteinte au rythme actuel et le rythme retenu', () => {
    renderTendance();
    expect(getVerdict().textContent).toBe(
      "Au rythme actuel : 74 % de l'objectif en 2030"
    );
    expect(getByDataTest('tendance-detail').textContent).toBe(
      'Tendance 2021-2024 : −3 kteq/an'
    );
    expect(screen.getByText("aujourd'hui · 45 %")).toBeTruthy();
    expect(screen.getByRole('progressbar').getAttribute('aria-valuenow')).toBe(
      '45'
    );
  });

  it.each([
    ['au début', 146],
    ['presque au bout', 93],
  ])('garde les années de départ et d’objectif %s du chemin', (_, valeur) => {
    renderTendance({ valeurs: { 2015: 152, 2024: valeur } });
    expect(screen.getByText('2015')).toBeTruthy();
    expect(screen.getByText('obj. 2030')).toBeTruthy();
  });

  it('étend les hachures jusqu’à la part projetée', () => {
    const { container } = renderTendance();
    const projete = container.querySelector<HTMLElement>(
      '[data-test="plans.suivi.indicateurs-objectifs.tendance-projete"]'
    );
    expect(parseFloat(projete?.style.width ?? '')).toBeCloseTo(74.19, 1);
  });

  it('annonce un objectif atteint à l’échéance quand le rythme suffit', () => {
    renderTendance({ valeurs: { 2015: 152, 2021: 140, 2022: 128, 2024: 110 } });
    expect(getVerdict().textContent).toBe(
      'Au rythme actuel : objectif atteint en 2030'
    );
  });

  it('signale une tendance qui s’éloigne de l’objectif', () => {
    renderTendance({ valeurs: { 2015: 152, 2021: 140, 2022: 143, 2024: 146 } });
    expect(getVerdict().textContent).toBe(
      "La tendance s'éloigne de l'objectif"
    );
  });

  it('ne répète pas « /an » pour une unité déjà annuelle', () => {
    renderTendance({ unite: 'logements/an' });
    expect(getByDataTest('tendance-detail').textContent).toBe(
      'Tendance 2021-2024 : −3 logements/an'
    );
  });

  it('garde un chiffre significatif à un rythme sous la précision', () => {
    renderTendance({
      valeurs: { 2015: 152, 2021: 130, 2022: 130, 2024: 129 },
      unite: 'logements/an',
      precision: 0,
    });
    expect(getByDataTest('tendance-detail').textContent).toBe(
      'Tendance 2021-2024 : −0,3 logements/an'
    );
  });

  it('garde le chemin parcouru sans tendance calculable', () => {
    renderTendance({ valeurs: { 2015: 152, 2024: 124 } });
    expect(getVerdict().textContent).toBe(
      'Pas assez de résultats pour estimer une tendance'
    );
    expect(screen.getByText("aujourd'hui · 45 %")).toBeTruthy();
    expect(
      screen.queryByText((_, element) =>
        (element?.getAttribute('data-test') ?? '').endsWith('tendance-detail')
      )
    ).toBeNull();
  });
});
