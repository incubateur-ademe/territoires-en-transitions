import { appLabels } from '@/app/labels/catalog';
import { describe, expect, it } from 'vitest';
import { formatIndicateurFiltersToCategories } from './format-indicateur-filters-to-categories';

const categoryOf = (
  categories: ReturnType<typeof formatIndicateurFiltersToCategories>,
  key: string | string[]
) =>
  categories.find(
    (category) => JSON.stringify(category.key) === JSON.stringify(key)
  );

describe('formatIndicateurFiltersToCategories', () => {
  it('regroupe les pilotes sous les deux clés réelles, valeurs en chaîne', () => {
    const categories = formatIndicateurFiltersToCategories(
      { utilisateurPiloteIds: ['uuid-1'], personnePiloteIds: [7] },
      { piloteIds: (id) => (id === 'uuid-1' ? 'Camille Dupont' : undefined) }
    );

    expect(
      categoryOf(categories, ['utilisateurPiloteIds', 'personnePiloteIds'])
        ?.selectedFilters
    ).toEqual([
      { value: 'uuid-1', label: 'Camille Dupont' },
      // sans libellé résolu, la valeur sert de libellé
      { value: '7', label: '7' },
    ]);
  });

  it('transmet les identifiants numériques en chaîne, avec leur libellé', () => {
    const categories = formatIndicateurFiltersToCategories(
      { thematiqueIds: [1, 2], planIds: [10] },
      {
        thematiqueIds: (id) => (id === 1 ? 'Énergie' : undefined),
        planIds: () => 'Plan Climat',
      }
    );

    expect(categoryOf(categories, 'thematiqueIds')?.selectedFilters).toEqual([
      { value: '1', label: 'Énergie' },
      { value: '2', label: '2' },
    ]);
    expect(categoryOf(categories, 'planIds')?.selectedFilters).toEqual([
      { value: '10', label: 'Plan Climat' },
    ]);
  });

  it('distingue la valeur de estRempli de son libellé, y compris pour false', () => {
    expect(
      categoryOf(
        formatIndicateurFiltersToCategories({ estRempli: true }),
        'estRempli'
      )?.selectedFilters
    ).toEqual([{ value: 'true', label: appLabels.complet }]);
    expect(
      categoryOf(
        formatIndicateurFiltersToCategories({ estRempli: false }),
        'estRempli'
      )?.selectedFilters
    ).toEqual([{ value: 'false', label: appLabels.incomplet }]);
  });

  it('utilise la valeur comme libellé pour la recherche, les référentiels et la mesure', () => {
    const categories = formatIndicateurFiltersToCategories({
      text: 'vélo',
      identifiantsReferentiel: ['cae_1.a'],
      mesureId: 'eci_2',
    });

    expect(categoryOf(categories, 'text')?.selectedFilters).toEqual([
      { value: 'vélo', label: 'vélo' },
    ]);
    expect(
      categoryOf(categories, 'identifiantsReferentiel')?.selectedFilters
    ).toEqual([{ value: 'cae_1.a', label: 'cae_1.a' }]);
    expect(categoryOf(categories, 'mesureId')?.selectedFilters).toEqual([
      { value: 'eci_2', label: 'eci_2' },
    ]);
  });

  it('affiche seulement la catégorie pour les filtres booléens', () => {
    expect(
      categoryOf(
        formatIndicateurFiltersToCategories({ estPerso: true }),
        'estPerso'
      )
    ).toMatchObject({ selectedFilters: [], onlyShowCategory: true });
  });
});
