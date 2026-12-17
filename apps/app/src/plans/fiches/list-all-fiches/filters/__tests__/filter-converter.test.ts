import { describe, expect, it } from 'vitest';
import {
  fromFiltersToFormFilters,
  fromFormFiltersToFilters,
} from '../filter-converter';
import { WITH, WITH_OR_WITHOUT_FILTERS_KEYS, WITHOUT } from '../types';

describe('filtres « avec / sans »', () => {
  describe.each(WITH_OR_WITHOUT_FILTERS_KEYS)('%s', (key) => {
    it.each([
      [true, WITH],
      [false, WITHOUT],
      [undefined, undefined],
    ] as const)(
      'convertit %s en %s pour le formulaire, et inversement',
      (apiValue, formValue) => {
        const formFilters = fromFiltersToFormFilters({ [key]: apiValue });
        expect(formFilters[key]).toBe(formValue);
        expect(fromFormFiltersToFilters(formFilters)[key]).toBe(apiValue);
      }
    );

    it('ne filtre pas quand le choix est effacé', () => {
      expect(
        fromFormFiltersToFilters({ [key]: '' } as never)[key]
      ).toBeUndefined();
    });
  });
});

describe('fromFormFiltersToFilters', () => {
  it('ignore les champs effacés', () => {
    const filters = fromFormFiltersToFilters({
      typePeriode: '',
      debutPeriode: '',
      notes: '',
    } as never);
    expect(filters).not.toHaveProperty('typePeriode');
    expect(filters).not.toHaveProperty('debutPeriode');
    expect(filters).not.toHaveProperty('notes');
  });
});
