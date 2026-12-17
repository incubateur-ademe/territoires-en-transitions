import { describe, expect, it } from 'vitest';
import { removeFilterValue } from './remove-filter-value';

type Filters = {
  statuts?: string[];
  thematiqueIds?: number[];
  utilisateurPiloteIds?: string[];
  personnePiloteIds?: number[];
  estRempli?: boolean;
  text?: string;
};

const filters: Filters = {
  statuts: ['En cours', 'Réalisé'],
  thematiqueIds: [1, 2, 3],
  utilisateurPiloteIds: ['uuid-1', 'uuid-2'],
  personnePiloteIds: [7],
  estRempli: false,
  text: 'vélo',
};

describe('removeFilterValue', () => {
  it('retire une valeur texte et garde les autres filtres', () => {
    expect(removeFilterValue(filters, 'statuts', 'En cours')).toEqual({
      ...filters,
      statuts: ['Réalisé'],
    });
  });

  it('retrouve un identifiant numérique transmis en chaîne, sans convertir les autres', () => {
    expect(
      removeFilterValue(filters, 'thematiqueIds', '2').thematiqueIds
    ).toEqual([1, 3]);
  });

  it('distingue deux valeurs différentes, même si leurs libellés sont homonymes', () => {
    expect(
      removeFilterValue(filters, 'utilisateurPiloteIds', 'uuid-1')
        .utilisateurPiloteIds
    ).toEqual(['uuid-2']);
  });

  it('ignore une valeur absente', () => {
    expect(
      removeFilterValue(filters, 'thematiqueIds', '99').thematiqueIds
    ).toEqual([1, 2, 3]);
  });

  it('supprime la clé quand sa dernière valeur est retirée', () => {
    const result = removeFilterValue(
      { ...filters, statuts: ['En cours'] },
      'statuts',
      'En cours'
    );
    expect(result).not.toHaveProperty('statuts');
  });

  it('retire entièrement une valeur unique (booléen, texte)', () => {
    expect(removeFilterValue(filters, 'estRempli', 'false')).not.toHaveProperty(
      'estRempli'
    );
    expect(removeFilterValue(filters, 'text', 'vélo')).not.toHaveProperty(
      'text'
    );
  });

  it('supprime une clé vide ou absente', () => {
    expect(
      removeFilterValue({ ...filters, statuts: [] }, 'statuts', 'x')
    ).not.toHaveProperty('statuts');
    expect(removeFilterValue<Filters>({}, 'statuts', 'x')).toEqual({});
  });

  it('retire la valeur de chaque clé d’une catégorie multiple, et ne supprime que la clé vidée', () => {
    const result = removeFilterValue(
      filters,
      ['utilisateurPiloteIds', 'personnePiloteIds'],
      '7'
    );
    expect(result.utilisateurPiloteIds).toEqual(['uuid-1', 'uuid-2']);
    expect(result).not.toHaveProperty('personnePiloteIds');
  });

  it('ne modifie pas l’objet d’origine', () => {
    const original = structuredClone(filters);
    const result = removeFilterValue(filters, 'statuts', 'En cours');

    expect(result).not.toBe(filters);
    expect(filters).toEqual(original);
    expect(result.thematiqueIds).toBe(filters.thematiqueIds);
  });
});
