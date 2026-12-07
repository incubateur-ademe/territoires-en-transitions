import type { Segmentation } from '@tet/domain/indicateurs';
import { describe, expect, it } from 'vitest';
import {
  listSegmentationOptions,
  resolveSegmentationChoice,
  toSegmentationLabel,
} from './type-segmentation.rules';

describe('toSegmentationLabel', () => {
  it('nomme les segmentations par secteurs et par vecteurs', () => {
    expect([
      toSegmentationLabel('secteur'),
      toSegmentationLabel('vecteur'),
    ]).toEqual(['Par secteurs', 'Par vecteurs']);
  });
});

describe('listSegmentationOptions', () => {
  it('propose les types de l’indicateur dans l’ordre de priorité', () => {
    expect(
      listSegmentationOptions(['filiere', 'secteur', 'autre', 'vecteur'])
    ).toEqual(['secteur', 'vecteur', 'filiere', 'autre']);
  });
});

describe('resolveSegmentationChoice', () => {
  const PRODUCTION_ENR: Segmentation[] = [
    'autre',
    'filiere',
    'vecteur',
    'vecteur_filiere',
  ];

  it('laisse choisir parmi les quatre segmentations de la production d’énergie renouvelable et prend vecteur_filiere par défaut', () => {
    expect(
      resolveSegmentationChoice({
        typesSegmentation: PRODUCTION_ENR,
        segmentation: undefined,
      })
    ).toEqual({
      options: ['vecteur_filiere', 'vecteur', 'filiere', 'autre'],
      canChoose: true,
      segmentation: 'vecteur_filiere',
    });
  });

  it('garde la segmentation choisie quand l’indicateur la propose', () => {
    expect(
      resolveSegmentationChoice({
        typesSegmentation: PRODUCTION_ENR,
        segmentation: 'vecteur',
      }).segmentation
    ).toBe('vecteur');
  });

  it('retombe sur la segmentation par défaut quand la segmentation choisie n’existe pas', () => {
    expect(
      resolveSegmentationChoice({
        typesSegmentation: ['secteur', 'vecteur'],
        segmentation: 'filiere',
      }).segmentation
    ).toBe('secteur');
  });

  it('ne propose aucun choix mais garde l’unique segmentation du graphique quand l’indicateur n’en a qu’une', () => {
    expect(
      resolveSegmentationChoice({
        typesSegmentation: ['autre'],
        segmentation: undefined,
      })
    ).toEqual({ options: ['autre'], canChoose: false, segmentation: 'autre' });
  });

  it('garde la seule segmentation qui a des valeurs, même si l’indicateur en compte d’autres', () => {
    expect(
      resolveSegmentationChoice({
        typesSegmentation: ['vecteur'],
        segmentation: 'vecteur',
      }).segmentation
    ).toBe('vecteur');
  });

  it('ne rend aucune segmentation quand l’indicateur n’en propose aucune', () => {
    expect(
      resolveSegmentationChoice({
        typesSegmentation: [],
        segmentation: undefined,
      })
    ).toEqual({ options: [], canChoose: false, segmentation: undefined });
  });
});
