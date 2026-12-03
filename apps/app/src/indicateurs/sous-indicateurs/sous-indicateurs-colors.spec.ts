import { describe, expect, it } from 'vitest';
import {
  SOUS_INDICATEURS_TOTAL_COLOR,
  toRootChildColorOf,
} from './sous-indicateurs-colors';

describe('toRootChildColorOf', () => {
  it('donne les couleurs de la palette dans l’ordre croissant des identifiants, quel que soit l’ordre de la liste', () => {
    const colorOf = toRootChildColorOf([12, 10, 11]);

    expect([10, 11, 12].map(colorOf)).toEqual([
      '#91B2EE',
      '#FFCA79',
      '#1CC272',
    ]);
  });

  it("garde la couleur d'un sous-indicateur quel que soit le nombre de fois où il est listé", () => {
    expect(toRootChildColorOf([10, 11, 10, 12])(12)).toBe(
      toRootChildColorOf([10, 11, 12])(12)
    );
  });

  it('reprend les couleurs depuis le début quand il y a plus de sous-indicateurs que de couleurs', () => {
    const ids = Array.from({ length: 40 }, (_, index) => index);
    const colorOf = toRootChildColorOf(ids);
    const distinctColors = new Set(ids.map(colorOf));

    expect(distinctColors.size).toBeLessThan(ids.length);
    expect(colorOf(0)).toBe(colorOf(distinctColors.size));
  });

  it('donne la première couleur à un identifiant absent de la liste', () => {
    expect(toRootChildColorOf([1, 2])(99)).toBe('#91B2EE');
  });

  it('ne réutilise pas la couleur du total pour un sous-indicateur', () => {
    const ids = Array.from({ length: 15 }, (_, index) => index);

    expect(ids.map(toRootChildColorOf(ids))).not.toContain(
      SOUS_INDICATEURS_TOTAL_COLOR
    );
  });
});
