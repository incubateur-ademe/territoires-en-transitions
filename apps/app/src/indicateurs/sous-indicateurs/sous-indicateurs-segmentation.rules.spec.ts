import { describe, expect, it } from 'vitest';
import {
  resolveRootSegmentation,
  scopeNodesToSegmentation,
} from './sous-indicateurs-segmentation.rules';
import type { SousIndicateurNode } from './sous-indicateurs-table.rules';

const node = ({
  id,
  enfantIds = [],
  categoryNames,
}: {
  id: number;
  enfantIds?: number[];
  categoryNames?: string[];
}): SousIndicateurNode => ({
  id,
  label: `Indicateur ${id}`,
  enfantIds,
  categoryNames,
});

const nodes = [
  node({ id: 1, enfantIds: [2, 3, 4] }),
  node({ id: 2, enfantIds: [5], categoryNames: ['secteur'] }),
  node({ id: 3, categoryNames: ['vecteur'] }),
  node({ id: 4, categoryNames: ['vecteur'] }),
  node({ id: 5 }),
];

const idsAndEnfants = (scoped: readonly SousIndicateurNode[]) =>
  scoped.map(({ id, enfantIds }) => [id, [...enfantIds]]);

describe('scopeNodesToSegmentation', () => {
  it('garde les enfants de la segmentation choisie pour la racine et leurs descendants', () => {
    expect(
      idsAndEnfants(
        scopeNodesToSegmentation({
          rootId: 1,
          nodes,
          rootSegmentation: 'vecteur',
        })
      )
    ).toEqual([
      [1, [3, 4]],
      [3, []],
      [4, []],
    ]);
  });

  it('garde la segmentation par défaut de la racine quand aucune n’est choisie', () => {
    expect(
      idsAndEnfants(scopeNodesToSegmentation({ rootId: 1, nodes }))
    ).toEqual([
      [1, [2]],
      [2, [5]],
      [5, []],
    ]);
  });

  it('retombe sur la segmentation par défaut quand la segmentation choisie n’existe pas chez la racine', () => {
    expect(
      idsAndEnfants(
        scopeNodesToSegmentation({
          rootId: 1,
          nodes,
          rootSegmentation: 'filiere',
        })
      )
    ).toEqual([
      [1, [2]],
      [2, [5]],
      [5, []],
    ]);
  });

  it('ne change rien quand tous les enfants sont dans « autre »', () => {
    const flatNodes = [
      node({ id: 1, enfantIds: [2, 3] }),
      node({ id: 2 }),
      node({ id: 3 }),
    ];

    expect(
      idsAndEnfants(scopeNodesToSegmentation({ rootId: 1, nodes: flatNodes }))
    ).toEqual([
      [1, [2, 3]],
      [2, []],
      [3, []],
    ]);
  });

  it('applique la segmentation par défaut à un nœud intermédiaire qui en a plusieurs', () => {
    const deepNodes = [
      node({ id: 1, enfantIds: [2] }),
      node({ id: 2, enfantIds: [3, 4] }),
      node({ id: 3, categoryNames: ['secteur'] }),
      node({ id: 4, categoryNames: ['vecteur'] }),
    ];

    expect(
      idsAndEnfants(scopeNodesToSegmentation({ rootId: 1, nodes: deepNodes }))
    ).toEqual([
      [1, [2]],
      [2, [3]],
      [3, []],
    ]);
  });

  it('s’arrête sur un cycle', () => {
    const cyclicNodes = [
      node({ id: 1, enfantIds: [2] }),
      node({ id: 2, enfantIds: [1] }),
    ];

    expect(
      idsAndEnfants(scopeNodesToSegmentation({ rootId: 1, nodes: cyclicNodes }))
    ).toEqual([
      [1, [2]],
      [2, [1]],
    ]);
  });
});

describe('resolveRootSegmentation', () => {
  it('rend la segmentation choisie quand la racine l’a', () => {
    expect(
      resolveRootSegmentation({ rootId: 1, nodes, rootSegmentation: 'vecteur' })
    ).toBe('vecteur');
  });

  it('rend la segmentation par défaut quand la segmentation choisie n’existe pas chez la racine', () => {
    expect(
      resolveRootSegmentation({ rootId: 1, nodes, rootSegmentation: 'filiere' })
    ).toBe('secteur');
  });

  it('rend la segmentation par défaut quand aucune n’est choisie', () => {
    expect(resolveRootSegmentation({ rootId: 1, nodes })).toBe('secteur');
  });

  it('rend autre pour une racine dont les enfants n’ont aucune catégorie de segmentation', () => {
    expect(
      resolveRootSegmentation({
        rootId: 1,
        nodes: [node({ id: 1, enfantIds: [2] }), node({ id: 2 })],
      })
    ).toBe('autre');
  });

  it('ne rend aucune segmentation pour une racine sans enfant', () => {
    expect(
      resolveRootSegmentation({ rootId: 1, nodes: [node({ id: 1 })] })
    ).toBeUndefined();
  });
});
