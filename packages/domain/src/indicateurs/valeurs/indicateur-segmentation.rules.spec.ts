import {
  filterRattachesOfSegmentation,
  isInSegmentation,
  listSegmentationsOfEnfants,
  pickDefaultSegmentation,
  resolveSegmentation,
} from './indicateur-segmentation.rules';

const enfant = (...categoryNames: string[]) => ({ categoryNames });

describe('listSegmentationsOfEnfants', () => {
  it('range un enfant sans catégorie de segmentation dans « autre »', () => {
    expect(
      listSegmentationsOfEnfants([enfant('cae', 'clef'), enfant()])
    ).toEqual(['autre']);
  });

  it('liste chaque segmentation une seule fois dans l’ordre de priorité, quel que soit l’ordre des enfants', () => {
    expect(
      listSegmentationsOfEnfants([
        enfant('vecteur'),
        enfant('secteur', 'cae'),
        enfant('vecteur'),
        enfant('vecteur_filiere'),
        enfant('filiere'),
        enfant(),
      ])
    ).toEqual(['vecteur_filiere', 'secteur', 'vecteur', 'filiere', 'autre']);
  });

  it('rend une liste vide sans enfant', () => {
    expect(listSegmentationsOfEnfants([])).toEqual([]);
  });
});

describe('pickDefaultSegmentation', () => {
  it('choisit la première segmentation dans l’ordre de priorité', () => {
    expect(pickDefaultSegmentation(['vecteur', 'filiere', 'secteur'])).toBe(
      'secteur'
    );
  });

  it('choisit vecteur_filiere pour un parent qui a aussi secteur, vecteur, filiere et autre', () => {
    expect(
      pickDefaultSegmentation([
        'autre',
        'filiere',
        'vecteur',
        'secteur',
        'vecteur_filiere',
      ])
    ).toBe('vecteur_filiere');
  });

  it('ne choisit aucune segmentation quand il n’y en a pas', () => {
    expect(pickDefaultSegmentation([])).toBeUndefined();
  });
});

describe('resolveSegmentation', () => {
  it('garde la segmentation demandée quand elle est disponible', () => {
    expect(
      resolveSegmentation({
        availableSegmentations: ['secteur', 'vecteur'],
        requestedSegmentation: 'vecteur',
      })
    ).toBe('vecteur');
  });

  it('retombe sur la segmentation par défaut quand la demandée n’est pas disponible', () => {
    expect(
      resolveSegmentation({
        availableSegmentations: ['secteur', 'vecteur'],
        requestedSegmentation: 'filiere',
      })
    ).toBe('secteur');
  });

  it('retombe sur la segmentation par défaut quand rien n’est demandé ou que la demande n’est pas une segmentation', () => {
    expect(
      resolveSegmentation({
        availableSegmentations: ['vecteur', 'filiere'],
        requestedSegmentation: undefined,
      })
    ).toBe('vecteur');
    expect(
      resolveSegmentation({
        availableSegmentations: ['vecteur', 'filiere'],
        requestedSegmentation: 'inconnue',
      })
    ).toBe('vecteur');
  });

  it('ne rend aucune segmentation quand aucune n’est disponible', () => {
    expect(
      resolveSegmentation({
        availableSegmentations: [],
        requestedSegmentation: 'secteur',
      })
    ).toBeUndefined();
  });
});

describe('isInSegmentation', () => {
  it('reconnaît un enfant qui porte la catégorie de la segmentation', () => {
    expect(isInSegmentation(enfant('cae', 'secteur'), 'secteur')).toBe(true);
  });

  it('écarte un enfant qui porte une autre segmentation', () => {
    expect(isInSegmentation(enfant('vecteur'), 'secteur')).toBe(false);
  });

  it('range dans « autre » un enfant sans catégorie de segmentation, et seulement lui', () => {
    expect(isInSegmentation(enfant('cae'), 'autre')).toBe(true);
    expect(isInSegmentation(enfant('secteur'), 'autre')).toBe(false);
  });
});

describe('filterRattachesOfSegmentation', () => {
  const rattaches = [
    { id: 2, parentId: 1, confidentiel: false },
    { id: 3, parentId: 1, confidentiel: false },
    { id: 4, parentId: 2, confidentiel: false },
    { id: 5, parentId: 4, confidentiel: false },
    { id: 6, parentId: 3, confidentiel: false },
  ];
  const categoryNamesById = { 2: ['secteur'], 3: ['vecteur'] };

  it('garde les enfants de la segmentation et tous leurs descendants', () => {
    expect(
      filterRattachesOfSegmentation({
        parentId: 1,
        rattaches,
        categoryNamesById,
        segmentation: 'secteur',
      }).map(({ id }) => id)
    ).toEqual([2, 4, 5]);
  });

  it('écarte les enfants d’une autre segmentation avec leurs descendants', () => {
    expect(
      filterRattachesOfSegmentation({
        parentId: 1,
        rattaches,
        categoryNamesById,
        segmentation: 'vecteur',
      }).map(({ id }) => id)
    ).toEqual([3, 6]);
  });

  it('ne garde aucun descendant quand aucun enfant n’est dans la segmentation', () => {
    expect(
      filterRattachesOfSegmentation({
        parentId: 1,
        rattaches,
        categoryNamesById,
        segmentation: 'filiere',
      })
    ).toEqual([]);
  });

  it('garde tout quand les enfants n’ont aucune catégorie de segmentation et que la segmentation est « autre »', () => {
    expect(
      filterRattachesOfSegmentation({
        parentId: 1,
        rattaches,
        categoryNamesById: {},
        segmentation: 'autre',
      })
    ).toEqual(rattaches);
  });

  it('applique la segmentation par défaut à chaque niveau sous la racine', () => {
    const nestedRattaches = [
      { id: 2, parentId: 1, confidentiel: false },
      { id: 4, parentId: 2, confidentiel: false },
      { id: 5, parentId: 2, confidentiel: false },
      { id: 6, parentId: 4, confidentiel: false },
    ];

    expect(
      filterRattachesOfSegmentation({
        parentId: 1,
        rattaches: nestedRattaches,
        categoryNamesById: { 2: ['secteur'], 4: ['secteur'], 5: ['vecteur'] },
        segmentation: 'secteur',
      }).map(({ id }) => id)
    ).toEqual([2, 4, 6]);
  });
});
