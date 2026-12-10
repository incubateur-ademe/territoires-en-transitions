import { describe, expect, it } from 'vitest';
import {
  findFreeProvisionalNumero,
  toSousIndicateurLabels,
} from './sous-indicateur-provisional-numero.rules';

const toProvisionalLabel = (numero: number) => `Sous ${numero}`;

describe('toSousIndicateurLabels', () => {
  it('prend le titre court quand il existe, sinon le titre, comme le tableau', () => {
    expect(
      toSousIndicateurLabels([
        { titre: 'Papier carton', titreCourt: 'Papier' },
        { titre: 'Verre', titreCourt: null },
        { titre: 'Métaux', titreCourt: '' },
      ])
    ).toEqual(['Papier', 'Verre', 'Métaux']);
  });
});

describe('findFreeProvisionalNumero', () => {
  it.each([
    { siblingLabels: [], expected: 1 },
    { siblingLabels: ['Sous 1', 'Sous 2'], expected: 3 },
    { siblingLabels: ['Sous 2'], expected: 3 },
    { siblingLabels: ['Sous 2', 'Sous 3'], expected: 4 },
    { siblingLabels: ['Verre', 'Papier'], expected: 3 },
    { siblingLabels: ['Sous 3', 'Sous 3', 'Sous 3'], expected: 4 },
  ])(
    'renvoie $expected pour les frères $siblingLabels',
    ({ siblingLabels, expected }) => {
      expect(
        findFreeProvisionalNumero({ siblingLabels, toProvisionalLabel })
      ).toBe(expected);
    }
  );
});
