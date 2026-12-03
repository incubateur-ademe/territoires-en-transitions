import { computeAvancementObjectif } from '@tet/domain/plans';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { IndicateurObjectifAvancement } from './indicateur-objectif.avancement';

// l'exemple d'Ugo : 152 en 2015, 124 en 2024, objectif 90 en 2030
const ges = {
  depart: { annee: 2015, valeur: 152 },
  dernier: { annee: 2024, valeur: 124 },
  cible: { annee: 2030, valeur: 90 },
  anneeCourante: 2026,
};

const renderAvancement = (params: Partial<typeof ges> = {}) => {
  const avancement = computeAvancementObjectif({ ...ges, ...params });
  if (!avancement) {
    throw new Error('avancement attendu');
  }
  return render(
    <IndicateurObjectifAvancement
      avancement={avancement}
      formatValeur={(valeur) => `${valeur} kteq`}
    />
  );
};

const getBadge = () =>
  screen.getByText(
    (_, element) =>
      element?.getAttribute('data-test') ===
      'Badge-plans.suivi.indicateurs-objectifs.avancement-rythme'
  );

const getInfobulle = async () => {
  fireEvent.mouseEnter(screen.getByRole('progressbar'));
  // laisse passer le délai d'ouverture du Tooltip
  await act(
    () =>
      new Promise<void>((resolve) => {
        setTimeout(resolve, 20);
      })
  );
  return (
    document.querySelector(
      '[data-test="plans.suivi.indicateurs-objectifs.avancement-infobulle"]'
    )?.textContent ?? ''
  );
};

describe('IndicateurObjectifAvancement', () => {
  it('pose le repère « aujourd’hui » entre l’année de départ et l’objectif', () => {
    renderAvancement();

    const barre = screen.getByRole('progressbar', {
      name: "Chemin parcouru vers l'objectif",
    });
    expect(barre.getAttribute('aria-valuenow')).toBe('45');
    expect(screen.getByText("aujourd'hui")).toBeDefined();
    expect(screen.getByText('2015')).toBeDefined();
    expect(screen.getByText('obj. 2030')).toBeDefined();
    expect(screen.queryByText(/du chemin/)).toBeNull();
  });

  it('dit l’écart sous le rythme linéaire dans un badge', () => {
    renderAvancement();

    expect(getBadge().textContent).toMatch(/^15\s%\ssous le rythme linéaire$/);
  });

  it('dit l’écart au-dessus du rythme linéaire', () => {
    renderAvancement({ dernier: { annee: 2024, valeur: 108 } });

    expect(getBadge().textContent).toMatch(
      /^11\s%\sau-dessus du rythme linéaire$/
    );
  });

  it('détaille au survol le chemin parcouru, l’attendu et le reste', async () => {
    renderAvancement();

    const infobulle = await getInfobulle();
    expect(infobulle).toMatch(/Chemin parcouru : 45\s%/);
    expect(infobulle).toMatch(/Attendu en 2024 : 60\s%/);
    expect(infobulle).toMatch(/Reste à parcourir : 55\s%/);
  });

  it('dit le recul en évolution depuis le départ, sans pourcentage négatif', async () => {
    renderAvancement({ dernier: { annee: 2024, valeur: 163.4 } });

    expect(getBadge().textContent).toMatch(
      /^En recul : \+7[,.]5\s%\sdepuis 2015$/
    );
    const infobulle = await getInfobulle();
    expect(infobulle).toMatch(/Évolution depuis 2015 : \+7[,.]5\s%/);
    expect(infobulle).toMatch(/Chemin parcouru : 0\s%/);
    expect(infobulle).not.toMatch(/Reste à parcourir/);
  });

  it('dit l’objectif atteint', () => {
    renderAvancement({ dernier: { annee: 2024, valeur: 85 } });

    expect(getBadge().textContent).toBe('Objectif atteint');
  });

  it('après l’échéance, ne garde que le verdict, sans barre', () => {
    renderAvancement({ anneeCourante: 2031 });

    expect(screen.queryByRole('progressbar')).toBeNull();
    expect(getBadge().textContent).toBe(
      'Objectif 2030 non atteint (124 kteq au lieu de 90 kteq)'
    );
  });

  it('après l’échéance, dit l’objectif atteint à temps', () => {
    renderAvancement({
      anneeCourante: 2031,
      dernier: { annee: 2030, valeur: 88 },
    });

    expect(getBadge().textContent).toBe('Objectif 2030 atteint');
  });
});
