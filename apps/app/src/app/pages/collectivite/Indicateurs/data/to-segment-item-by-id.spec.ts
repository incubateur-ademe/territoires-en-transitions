import { describe, expect, it } from 'vitest';
import { toSegmentItemById } from './to-segment-item-by-id';

const SOUS_INDICATEURS = [
  { id: 30, titre: 'Vélo', titreCourt: null, identifiantReferentiel: 'm_a' },
  {
    id: 10,
    titre: 'Voiture particulière',
    titreCourt: 'Voiture',
    identifiantReferentiel: 'm_c',
  },
  { id: 20, titre: 'Bus', titreCourt: null, identifiantReferentiel: 'm_b' },
];

describe('toSegmentItemById', () => {
  it('liste les sous-indicateurs par identifiant référentiel, colorés comme leur ligne du tableau : par identifiant croissant', () => {
    expect(
      [...toSegmentItemById(SOUS_INDICATEURS).values()].map(({ id, color }) => [
        id,
        color,
      ])
    ).toEqual([
      [30, '#1CC272'],
      [20, '#FFCA79'],
      [10, '#91B2EE'],
    ]);
  });

  it('nomme chaque sous-indicateur par son titre court, sinon son titre', () => {
    expect(
      [...toSegmentItemById(SOUS_INDICATEURS).values()].map(({ name }) => name)
    ).toEqual(['Vélo', 'Bus', 'Voiture']);
  });

  it('garde l’ordre reçu entre sous-indicateurs sans identifiant référentiel', () => {
    expect([
      ...toSegmentItemById([
        { id: 2, titre: 'B', titreCourt: null, identifiantReferentiel: null },
        { id: 1, titre: 'A', titreCourt: null, identifiantReferentiel: null },
      ]).keys(),
    ]).toEqual([2, 1]);
  });
});
