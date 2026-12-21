import { describe, expect, it } from 'vitest';
import { PlanNode } from '@tet/domain/plans';
import {
  getPlansForAxesFilter,
  pruneAxesOfPlans,
  pruneAxesOfUnselectedPlans,
} from '../axes-filter.utils';
import { fromFormFiltersToFilters } from '../filter-converter';
import { FormFilters } from '../types';

const toAxe = (id: number, parent: number | null, depth: number): PlanNode => ({
  id,
  nom: `Axe ${id}`,
  depth,
  parent,
  fiches: [],
});

const planA = {
  id: 1,
  nom: 'Plan A',
  axes: [toAxe(1, null, 0), toAxe(11, 1, 1), toAxe(111, 11, 2)],
};
const planB = {
  id: 2,
  nom: 'Plan B',
  axes: [toAxe(2, null, 0), toAxe(21, 2, 1)],
};

describe('getPlansForAxesFilter', () => {
  it('propose les axes de tous les plans quand aucun plan n’est choisi', () => {
    expect(getPlansForAxesFilter([planA, planB], undefined)).toEqual([
      planA,
      planB,
    ]);
    expect(getPlansForAxesFilter([planA, planB], [])).toEqual([planA, planB]);
  });

  it('se limite aux plans choisis', () => {
    expect(getPlansForAxesFilter([planA, planB], [2])).toEqual([planB]);
  });
});

describe('pruneAxesOfPlans', () => {
  it('garde les axes et sous-axes des plans donnés', () => {
    expect(pruneAxesOfPlans([11, 111, 21], [planA])).toEqual([11, 111]);
  });

  it('ne garde jamais la racine d’un plan', () => {
    expect(pruneAxesOfPlans([1, 11], [planA])).toEqual([11]);
  });

  it('accepte une sélection vide', () => {
    expect(pruneAxesOfPlans(undefined, [planA])).toEqual([]);
  });
});

describe('pruneAxesOfUnselectedPlans', () => {
  it('retire les axes d’un plan retiré du filtre (badge, catégorie…)', () => {
    expect(
      pruneAxesOfUnselectedPlans({ planActionIds: [2], axesId: [11, 21] }, [
        planA,
        planB,
      ])
    ).toEqual({ planActionIds: [2], axesId: [21] });
  });

  it('retire la clé quand plus aucun axe ne reste', () => {
    expect(
      pruneAxesOfUnselectedPlans({ planActionIds: [2], axesId: [11] }, [
        planA,
        planB,
      ])
    ).toEqual({ planActionIds: [2] });
  });

  it('garde tous les axes quand aucun plan n’est choisi', () => {
    const filters = { axesId: [11, 21] };
    expect(pruneAxesOfUnselectedPlans(filters, [planA, planB])).toBe(filters);
  });

  it('ne touche à rien tant que les plans ne sont pas chargés', () => {
    const filters = { planActionIds: [2], axesId: [11] };
    expect(pruneAxesOfUnselectedPlans(filters, [])).toBe(filters);
  });
});

describe('fromFormFiltersToFilters', () => {
  it('étend les axes choisis à leurs sous-axes', () => {
    expect(
      fromFormFiltersToFilters({ axesId: [11], sort: 'titre' })
    ).toMatchObject({ axesId: [11], withSousAxes: true });
  });

  it('retire une portée enregistrée quand plus aucun axe n’est choisi', () => {
    // filtre d'un module enregistré, relu dans le formulaire
    const filters: Partial<FormFilters> & { withSousAxes?: boolean } = {
      axesId: [],
      withSousAxes: true,
    };
    expect(fromFormFiltersToFilters(filters).withSousAxes).toBeUndefined();
  });
});
