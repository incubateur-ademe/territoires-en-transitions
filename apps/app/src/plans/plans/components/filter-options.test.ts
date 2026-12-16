import { secteurReglementaireEnumValues } from '@tet/domain/plans';
import { describe, expect, it } from 'vitest';
import { isSecteursFilterVisible } from './filter-options';

const secteur = secteurReglementaireEnumValues[0];
const countsByPlanId = new Map<number, unknown>([[1, {}]]);

describe('isSecteursFilterVisible', () => {
  it('affiche le filtre quand un plan concerné est dans le périmètre', () => {
    expect(
      isSecteursFilterVisible({
        selected: undefined,
        planIds: [2, 1],
        countsByPlanId,
      })
    ).toBe(true);
  });

  it('masque le filtre quand aucun plan du périmètre n’est concerné', () => {
    expect(
      isSecteursFilterVisible({ selected: [], planIds: [2], countsByPlanId })
    ).toBe(false);
  });

  it('masque le filtre sans plan dans le périmètre', () => {
    expect(
      isSecteursFilterVisible({
        selected: undefined,
        planIds: [],
        countsByPlanId,
      })
    ).toBe(false);
  });

  it('garde le filtre visible tant qu’un secteur est sélectionné', () => {
    expect(
      isSecteursFilterVisible({
        selected: [secteur],
        planIds: [],
        countsByPlanId: new Map(),
      })
    ).toBe(true);
  });
});
