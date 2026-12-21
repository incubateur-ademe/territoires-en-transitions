import { act, fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { IndicateurResultat } from '@tet/domain/plans';
import {
  IndicateurObjectifSparkline,
  type TendanceProjetee,
} from './indicateur-objectif.sparkline';

const COLLECTIVITE = { type: 'collectivite' } as const;

const VIEWBOX_WIDTH = 320;

const renderTicks = (
  resultats: IndicateurResultat[],
  objectifs: { annee: number; valeur: number }[] = []
) => {
  const { container } = render(
    <IndicateurObjectifSparkline
      resultats={resultats}
      objectifs={objectifs}
      cible={objectifs.at(-1) ?? null}
      formatValeur={String}
    />
  );
  return [...container.querySelectorAll('text')]
    .filter((text) => /^\d{4}$/.test(text.textContent ?? ''))
    .map((text) => ({
      annee: text.textContent,
      x: Number(text.getAttribute('x')),
    }));
};

const isInsideViewBox = ({ x }: { x: number }) => x >= 0 && x <= VIEWBOX_WIDTH;

describe('IndicateurObjectifSparkline', () => {
  it('garde dans le dessin l’année d’un résultat infra-annuel seul', () => {
    const ticks = renderTicks([
      { dateValeur: '2025-10-01', valeur: 12, source: COLLECTIVITE },
    ]);

    expect(ticks).toEqual([expect.objectContaining({ annee: '2025' })]);
    expect(ticks.every(isInsideViewBox)).toBe(true);
  });

  it('garde dans le dessin l’année d’un résultat au 1er janvier', () => {
    const ticks = renderTicks([
      { dateValeur: '2025-01-01', valeur: 12, source: COLLECTIVITE },
    ]);

    expect(ticks.every(isInsideViewBox)).toBe(true);
  });

  it('place les années de résultats mensuels et de l’objectif dans le dessin', () => {
    const ticks = renderTicks(
      [
        { dateValeur: '2024-03-01', valeur: 10, source: COLLECTIVITE },
        { dateValeur: '2025-09-01', valeur: 14, source: COLLECTIVITE },
      ],
      [{ annee: 2030, valeur: 20 }]
    );

    expect(ticks.map(({ annee }) => annee)).toEqual(
      expect.arrayContaining(['2030', '2024'])
    );
    expect(ticks.every(isInsideViewBox)).toBe(true);
  });

  it('marque le départ du dépôt même hors de la série, avec son année', () => {
    const { container } = render(
      <IndicateurObjectifSparkline
        resultats={[
          { dateValeur: '2021-01-01', valeur: 140, source: COLLECTIVITE },
          { dateValeur: '2024-01-01', valeur: 124, source: COLLECTIVITE },
        ]}
        objectifs={[{ annee: 2030, valeur: 90 }]}
        cible={{ annee: 2030, valeur: 90 }}
        depart={{ annee: 2015, valeur: 152 }}
        formatValeur={String}
      />
    );

    const depart = container.querySelector(
      '[data-test="plans.suivi.indicateurs-objectifs.depart"]'
    );
    expect(depart).not.toBeNull();
    const anneeDepart = [...container.querySelectorAll('text')].find(
      (text) => text.textContent === '2015'
    );
    expect(anneeDepart?.getAttribute('class')).toContain('fill-primary-9');
    // le libellé reste centré sous son point, même au bord gauche du dessin
    expect(anneeDepart?.getAttribute('text-anchor')).toBe('middle');
    expect(anneeDepart?.getAttribute('x')).toBe(depart?.getAttribute('cx'));
  });

  it('relie les objectifs en orange : plein jusqu’à l’année en cours, pointillés ensuite', () => {
    const { container } = render(
      <IndicateurObjectifSparkline
        resultats={[
          { dateValeur: '2021-01-01', valeur: 140, source: COLLECTIVITE },
        ]}
        objectifs={[
          { annee: 2030, valeur: 90 },
          { annee: 2022, valeur: 130 },
          { annee: 2024, valeur: 120 },
        ]}
        cible={{ annee: 2030, valeur: 90 }}
        formatValeur={String}
        anneeCourante={2026}
      />
    );

    const passes = container.querySelector('[data-test$="objectifs-passes"]');
    const aVenir = container.querySelector('[data-test$="objectifs-a-venir"]');
    expect(passes?.getAttribute('class')).toContain('stroke-orange-1');
    expect(passes?.getAttribute('stroke-dasharray')).toBeNull();
    expect(aVenir?.getAttribute('stroke-dasharray')).toBe('4 4');
    // deux segments pour les objectifs échus, un vers l'objectif à venir
    expect(passes?.getAttribute('d')?.match(/[ML]/g)).toHaveLength(2);
    expect(aVenir?.getAttribute('d')?.match(/[ML]/g)).toHaveLength(2);
  });
});

// jsdom n'a pas PointerEvent : on envoie un événement pointeur avec sa position
const moverCurseur = (svg: SVGSVGElement, clientX: number) =>
  act(() => {
    svg.dispatchEvent(
      new MouseEvent('pointermove', { clientX, bubbles: true })
    );
  });

describe('IndicateurObjectifSparkline : survol et valeur du premier point', () => {
  const rendreAvecSurvol = () => {
    const { container } = render(
      <IndicateurObjectifSparkline
        resultats={[
          { dateValeur: '2021-01-01', valeur: 133, source: COLLECTIVITE },
          { dateValeur: '2023-01-01', valeur: 100, source: COLLECTIVITE },
        ]}
        objectifs={[]}
        cible={null}
        formatValeur={String}
      />
    );
    const svg = container.querySelector('svg') as SVGSVGElement;
    vi.spyOn(svg, 'getBoundingClientRect').mockReturnValue({
      left: 0,
      top: 0,
      width: VIEWBOX_WIDTH,
      height: 120,
      right: VIEWBOX_WIDTH,
      bottom: 120,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    });
    return { container, svg };
  };

  it('affiche la valeur du premier point', () => {
    const { container } = rendreAvecSurvol();
    expect(
      container.querySelector(
        '[data-test="plans.suivi.indicateurs-objectifs.valeur-depart"]'
      )?.textContent
    ).toBe('133');
  });

  it('montre l’année et la valeur du point survolé, puis les efface en quittant', () => {
    const { container, svg } = rendreAvecSurvol();
    expect(container.querySelector('[data-test$="survol"]')).toBeNull();

    // le premier point est à l'abscisse 30 du dessin, ici 1 pour 1
    moverCurseur(svg, 30);
    expect(container.querySelector('[data-test$="survol"]')).not.toBeNull();
    expect(screen.getAllByText('2021').length).toBeGreaterThan(0);
    expect(
      container.querySelector('[data-test$="survol"]')?.parentElement
    ).toBeTruthy();

    fireEvent.pointerLeave(svg);
    expect(container.querySelector('[data-test$="survol"]')).toBeNull();
  });

  it('désigne le point le plus proche du curseur, année, série et valeur', () => {
    const { container, svg } = rendreAvecSurvol();

    // le second résultat (2023) est à l'abscisse 292 du dessin
    moverCurseur(svg, 292);
    const infobulle = container.querySelector(
      '.pointer-events-none'
    ) as HTMLElement;

    expect(infobulle.textContent).toContain('2023');
    expect(infobulle.textContent).toContain('Résultats de la collectivité');
    expect(infobulle.textContent).toContain('100');
    expect(infobulle.textContent).not.toContain('133');
  });
});

describe('IndicateurObjectifSparkline : survol des objectifs et de la référence', () => {
  const rendre = () => {
    const { container } = render(
      <IndicateurObjectifSparkline
        resultats={[
          { dateValeur: '2021-01-01', valeur: 140, source: COLLECTIVITE },
          { dateValeur: '2024-01-01', valeur: 124, source: COLLECTIVITE },
        ]}
        objectifs={[{ annee: 2030, valeur: 90 }]}
        cible={{ annee: 2030, valeur: 90 }}
        depart={{ annee: 2015, valeur: 152 }}
        formatValeur={String}
      />
    );
    const svg = container.querySelector('svg') as SVGSVGElement;
    vi.spyOn(svg, 'getBoundingClientRect').mockReturnValue({
      left: 0,
      top: 0,
      width: VIEWBOX_WIDTH,
      height: 120,
      right: VIEWBOX_WIDTH,
      bottom: 120,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    });
    const infobulle = () =>
      container.querySelector('[data-test$="infobulle"]')?.textContent ?? '';
    return { container, svg, infobulle };
  };

  it('survole l’objectif et le légende en orange', () => {
    const { container, svg, infobulle } = rendre();

    // l'objectif 2030 est au bord droit du dessin
    moverCurseur(svg, VIEWBOX_WIDTH - 28);
    expect(infobulle()).toContain('2030');
    expect(infobulle()).toContain('Objectif');
    expect(infobulle()).toContain('90');
    expect(
      container
        .querySelector('[data-test$="survol-objectif"]')
        ?.getAttribute('class')
    ).toContain('stroke-orange-1');
    expect(container.querySelector('.bg-orange-1')).not.toBeNull();
  });

  it('survole le point de l’année de référence', () => {
    const { container, svg, infobulle } = rendre();

    // l'année de référence 2015 est au bord gauche du dessin
    moverCurseur(svg, 30);
    expect(infobulle()).toContain('2015');
    expect(infobulle()).toContain('Année de référence');
    expect(infobulle()).toContain('152');
    expect(
      container.querySelector('[data-test$="survol-depart"]')
    ).not.toBeNull();
  });

  it('ne répète pas en résultat l’année de référence qui en est un', () => {
    const { container } = render(
      <IndicateurObjectifSparkline
        resultats={[
          { dateValeur: '2018-01-01', valeur: 139, source: COLLECTIVITE },
          { dateValeur: '2024-01-01', valeur: 120, source: COLLECTIVITE },
        ]}
        objectifs={[{ annee: 2050, valeur: 62 }]}
        cible={{ annee: 2050, valeur: 62 }}
        depart={{ annee: 2018, valeur: 139 }}
        formatValeur={String}
      />
    );
    const svg = container.querySelector('svg') as SVGSVGElement;
    vi.spyOn(svg, 'getBoundingClientRect').mockReturnValue({
      left: 0,
      top: 0,
      width: VIEWBOX_WIDTH,
      height: 120,
      right: VIEWBOX_WIDTH,
      bottom: 120,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    });

    moverCurseur(svg, 30);
    const infobulle =
      container.querySelector('[data-test$="infobulle"]')?.textContent ?? '';
    // une seule ligne : la référence, avec sa provenance
    expect(infobulle).toContain(
      'Année de référence (Résultats de la collectivité)'
    );
    expect(infobulle.split('Résultats de la collectivité')).toHaveLength(2);
  });

  it('donne sans survol toutes les séries en texte, référence et objectifs compris', () => {
    const { container } = rendre();
    const lignes = [
      ...container.querySelectorAll('[data-test$="resultats-texte"] li'),
    ].map((li) => li.textContent);
    expect(lignes).toEqual([
      '2015 : Année de référence 152',
      '2021 : Résultats de la collectivité 140',
      '2024 : Résultats de la collectivité 124',
      '2030 : Objectif 90',
    ]);
  });

  it('dessine les lignes horizontales de cadrage', () => {
    const { container } = rendre();
    expect(container.querySelectorAll('[data-test$="grille"]')).toHaveLength(3);
  });
});

describe('IndicateurObjectifSparkline : sources mêlées', () => {
  it('donne à chaque résultat le libellé et la couleur de sa source', () => {
    const { container } = render(
      <IndicateurObjectifSparkline
        resultats={[
          {
            dateValeur: '2018-01-01',
            valeur: 152,
            source: { type: 'depot-pcaet' },
          },
          {
            dateValeur: '2021-01-01',
            valeur: 140,
            source: { type: 'open-data', libelle: 'CITEPA' },
          },
          { dateValeur: '2024-01-01', valeur: 124, source: COLLECTIVITE },
        ]}
        objectifs={[]}
        cible={null}
        formatValeur={String}
      />
    );

    const lignes = [
      ...container.querySelectorAll('[data-test$="resultats-texte"] li'),
    ].map((li) => li.textContent);
    expect(lignes).toEqual([
      '2018 : Dépôt PCAET 152',
      '2021 : CITEPA 140',
      '2024 : Résultats de la collectivité 124',
    ]);
    expect(
      container
        .querySelector('[data-test$="resultat-open-data"]')
        ?.getAttribute('class')
    ).toContain('fill-info-1');
    expect(
      container
        .querySelector('[data-test$="resultat-collectivite"]')
        ?.getAttribute('class')
    ).toContain('fill-current');
  });
});

describe('IndicateurObjectifSparkline : référence issue d’une source', () => {
  it('garde la provenance d’un résultat qui sert de référence', () => {
    const { container } = render(
      <IndicateurObjectifSparkline
        resultats={[
          {
            dateValeur: '2018-01-01',
            valeur: 152,
            source: { type: 'depot-pcaet' },
          },
          { dateValeur: '2024-01-01', valeur: 124, source: COLLECTIVITE },
        ]}
        objectifs={[{ annee: 2030, valeur: 90 }]}
        cible={{ annee: 2030, valeur: 90 }}
        depart={{ annee: 2018, valeur: 152 }}
        formatValeur={String}
      />
    );

    const lignes = [
      ...container.querySelectorAll('[data-test$="resultats-texte"] li'),
    ].map((li) => li.textContent);
    expect(lignes).toEqual([
      '2018 : Année de référence (Dépôt PCAET) 152',
      '2024 : Résultats de la collectivité 124',
      '2030 : Objectif 90',
    ]);
  });
});

describe('IndicateurObjectifSparkline : tendance', () => {
  const renderAvecTendance = (
    tendance: TendanceProjetee | null,
    dernierResultat = '2024-01-01'
  ) =>
    render(
      <IndicateurObjectifSparkline
        resultats={[
          { dateValeur: '2021-01-01', valeur: 133, source: COLLECTIVITE },
          { dateValeur: dernierResultat, valeur: 124, source: COLLECTIVITE },
        ]}
        objectifs={[{ annee: 2030, valeur: 90 }]}
        cible={{ annee: 2030, valeur: 90 }}
        tendance={tendance}
        formatValeur={String}
      />
    ).container;

  it('prolonge la courbe en pointillés jusqu’à la valeur projetée', () => {
    const container = renderAvecTendance({
      annee: 2030,
      valeur: 106,
      rythmeAnnuel: -3,
    });

    const ligne = container.querySelector('[data-test$="tendance-ligne"]');
    expect(ligne?.getAttribute('stroke-dasharray')).toMatch(/^4 /);
    expect(container.querySelector('[data-test$="tendance-point"]')).not.toBe(
      null
    );
    const lignes = [
      ...container.querySelectorAll('[data-test$="resultats-texte"] li'),
    ].map((li) => li.textContent);
    expect(lignes).toContain('2030 : Au rythme actuel 106');
  });

  const getLignes = (container: HTMLElement) =>
    [...container.querySelectorAll('[data-test$="tendance-ligne"]')].map(
      (ligne) => ({
        pointilles: (ligne.getAttribute('stroke-dasharray') ?? '')
          .split(' ')
          .map(Number),
        opacite: Number(ligne.getAttribute('stroke-opacity')),
        decalage: Number(ligne.getAttribute('stroke-dashoffset')),
        points: [
          ...(ligne.getAttribute('d') ?? '').matchAll(/([\d.]+),([\d.]+)/g),
        ].map(([, x, y]) => ({ x: Number(x), y: Number(y) })),
      })
    );

  it('espace et estompe les pointillés à chaque horizon franchi', () => {
    const lignes = getLignes(
      renderAvecTendance({ annee: 2050, valeur: 46, rythmeAnnuel: -3 })
    );

    expect(lignes).toHaveLength(3);
    const espaces = lignes.map(({ pointilles }) => pointilles[1]);
    expect(espaces[0]).toBeLessThan(espaces[1]);
    expect(espaces[1]).toBeLessThan(espaces[2]);
    expect(lignes.map(({ opacite }) => opacite)).toEqual([1, 0.7, 0.45]);
    // les segments se suivent
    expect(lignes[1].points[0]).toEqual(lignes[0].points.at(-1));
    expect(lignes[2].points[0]).toEqual(lignes[1].points.at(-1));
  });

  it('garde des espaces croissants même quand le premier segment est court', () => {
    const lignes = getLignes(
      renderAvecTendance(
        { annee: 2050, valeur: 124, rythmeAnnuel: 0 },
        '2028-12-01'
      )
    );

    expect(lignes.map(({ pointilles }) => pointilles[1])).toEqual([4, 5.5, 7]);
  });

  it('suit l’horizon du segment quand le dernier résultat en a déjà franchi un', () => {
    const lignes = getLignes(
      renderAvecTendance(
        { annee: 2050, valeur: 70, rythmeAnnuel: -3 },
        '2032-01-01'
      )
    );

    expect(lignes.map(({ opacite }) => opacite)).toEqual([0.7, 0.45]);
    expect(lignes.map(({ pointilles }) => pointilles[1])).toEqual([5.5, 7]);
  });

  it('reprend le motif là où le segment précédent l’a laissé', () => {
    const lignes = getLignes(
      renderAvecTendance({ annee: 2050, valeur: 46, rythmeAnnuel: -3 })
    );

    expect(lignes[0].decalage).toBe(0);
    lignes.slice(1).forEach(({ decalage }, index) => {
      const { points, pointilles, decalage: depart } = lignes[index];
      const longueur = Math.hypot(
        points[1].x - points[0].x,
        points[1].y - points[0].y
      );
      const motif = pointilles[0] + pointilles[1];
      expect(decalage).toBeCloseTo((depart + longueur) % motif, 1);
    });
  });

  it('garde la pente du rythme récent jusqu’à zéro, puis reste à plat', () => {
    // 124 en 2024 à −10/an : zéro en 2036,4, bien avant 2050
    const [premier, , dernier] = getLignes(
      renderAvecTendance({ annee: 2050, valeur: 0, rythmeAnnuel: -10 })
    );

    expect(dernier.points).toHaveLength(3);
    expect(dernier.points[1].y).toBe(dernier.points[2].y);
    const [debut, fin] = premier.points;
    const pente = (fin.y - debut.y) / (fin.x - debut.x);
    expect(
      (dernier.points[1].y - debut.y) / (dernier.points[1].x - debut.x)
    ).toBeCloseTo(pente, 1);
  });

  it('ne dessine rien de plus sans tendance', () => {
    const container = renderAvecTendance(null);

    expect(container.querySelector('[data-test$="tendance-ligne"]')).toBe(null);
  });
});
