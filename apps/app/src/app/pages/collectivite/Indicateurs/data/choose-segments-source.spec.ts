import { describe, expect, it } from 'vitest';
import {
  listSourcesWithValeurs,
  pickSourceBySegmentation,
} from './choose-segments-source';

const toSource = ({
  source,
  ordreAffichage = null,
  valeur = 10,
}: {
  source: string;
  ordreAffichage?: number | null;
  valeur?: number | null;
}) => ({ source, ordreAffichage, valeurs: [{ valeur }] });

describe('listSourcesWithValeurs', () => {
  it('garde les sources qui ont au moins une valeur', () => {
    const sources = listSourcesWithValeurs({
      sources: [
        toSource({ source: 'collectivite', valeur: null }),
        toSource({ source: 'rare', ordreAffichage: 0 }),
      ],
      avecSecteursSNBC: false,
    });

    expect(sources.map(({ source }) => source)).toEqual(['rare']);
  });

  it('ignore une trajectoire sauf quand son filtre est le seul sélectionné', () => {
    const sources = [
      toSource({ source: 'snbc', ordreAffichage: 1 }),
      toSource({ source: 'rare', ordreAffichage: 2 }),
    ];

    expect(
      listSourcesWithValeurs({ sources, avecSecteursSNBC: false }).map(
        ({ source }) => source
      )
    ).toEqual(['rare']);
    expect(
      listSourcesWithValeurs({ sources, avecSecteursSNBC: true }).map(
        ({ source }) => source
      )
    ).toEqual(['snbc', 'rare']);
  });

  it('ne renvoie rien quand aucune source n’a de valeur', () => {
    expect(
      listSourcesWithValeurs({
        sources: [toSource({ source: 'rare', valeur: null })],
        avecSecteursSNBC: false,
      })
    ).toEqual([]);
  });
});

describe('pickSourceBySegmentation', () => {
  const rare = { source: 'rare', ordreAffichage: 0 };
  const insee = { source: 'insee', ordreAffichage: 1 };
  const aldo = { source: 'aldo', ordreAffichage: null };
  const collectivite = { source: 'collectivite', ordreAffichage: null };

  it("retient l'open data qui couvre tous les sous-indicateurs quand la collectivité n'en couvre qu'un", () => {
    const sourceBySegmentation = pickSourceBySegmentation([
      { segmentations: ['secteur'], sources: [collectivite, rare] },
      { segmentations: ['secteur'], sources: [rare] },
      { segmentations: ['secteur'], sources: [rare] },
    ]);

    expect(Object.fromEntries(sourceBySegmentation)).toEqual({
      secteur: 'rare',
    });
  });

  it("retient la collectivité quand elle couvre autant de sous-indicateurs que l'open data", () => {
    const sourceBySegmentation = pickSourceBySegmentation([
      { segmentations: ['secteur'], sources: [collectivite, rare] },
      { segmentations: ['secteur'], sources: [collectivite, rare] },
    ]);

    expect(Object.fromEntries(sourceBySegmentation)).toEqual({
      secteur: 'collectivite',
    });
  });

  it('retient la source open data la plus couverte même quand une autre est mieux classée', () => {
    const sourceBySegmentation = pickSourceBySegmentation([
      { segmentations: ['secteur'], sources: [rare, insee] },
      { segmentations: ['secteur'], sources: [insee] },
    ]);

    expect(Object.fromEntries(sourceBySegmentation)).toEqual({
      secteur: 'insee',
    });
  });

  it('départage à couverture égale par le meilleur ordre d’affichage, un ordre nul passant après', () => {
    expect(
      Object.fromEntries(
        pickSourceBySegmentation([
          { segmentations: ['secteur'], sources: [insee, rare] },
        ])
      )
    ).toEqual({ secteur: 'rare' });
    expect(
      Object.fromEntries(
        pickSourceBySegmentation([
          { segmentations: ['secteur'], sources: [aldo, insee] },
        ])
      )
    ).toEqual({ secteur: 'insee' });
  });

  it("compte une source une seule fois par sous-indicateur, même s'il en a plusieurs versions", () => {
    const sourceBySegmentation = pickSourceBySegmentation([
      { segmentations: ['secteur'], sources: [rare, rare, rare] },
      { segmentations: ['secteur'], sources: [insee] },
      { segmentations: ['secteur'], sources: [insee] },
    ]);

    expect(Object.fromEntries(sourceBySegmentation)).toEqual({
      secteur: 'insee',
    });
  });

  it('choisit chaque type de segmentation séparément, un sous-indicateur comptant dans chacun de ses types', () => {
    const sourceBySegmentation = pickSourceBySegmentation([
      { segmentations: ['secteur', 'vecteur'], sources: [collectivite] },
      { segmentations: ['vecteur'], sources: [rare] },
      { segmentations: ['secteur'], sources: [collectivite] },
    ]);

    expect(Object.fromEntries(sourceBySegmentation)).toEqual({
      secteur: 'collectivite',
      vecteur: 'collectivite',
    });
  });

  it('ignore un sous-indicateur sans source valorisée et ne crée pas de type pour lui seul', () => {
    const sourceBySegmentation = pickSourceBySegmentation([
      { segmentations: ['vecteur'], sources: [] },
      { segmentations: ['secteur'], sources: [rare] },
    ]);

    expect(Object.fromEntries(sourceBySegmentation)).toEqual({
      secteur: 'rare',
    });
  });

  it('ne renvoie rien sans sous-indicateur', () => {
    expect(pickSourceBySegmentation([]).size).toBe(0);
  });
});
