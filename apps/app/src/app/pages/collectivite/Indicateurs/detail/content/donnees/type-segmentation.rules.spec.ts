import { describe, expect, it } from 'vitest';
import { listSegmentationOptions } from './type-segmentation.rules';

describe('listSegmentationOptions', () => {
  it('ne propose que les types demandés que l’indicateur possède, dans l’ordre demandé', () => {
    expect(
      listSegmentationOptions({
        typesSegmentation: ['vecteur_filiere', 'vecteur', 'secteur', 'autre'],
        allowedTypes: ['secteur', 'vecteur'],
      })
    ).toEqual(['secteur', 'vecteur']);
  });

  it("ne propose pas un type demandé que l'indicateur n'a pas", () => {
    expect(
      listSegmentationOptions({
        typesSegmentation: ['secteur', 'autre'],
        allowedTypes: ['secteur', 'vecteur'],
      })
    ).toEqual(['secteur']);
  });

  it('propose tous les types de l’indicateur quand aucune restriction n’est demandée', () => {
    expect(
      listSegmentationOptions({
        typesSegmentation: ['filiere', 'secteur', 'autre'],
      })
    ).toEqual(['secteur', 'filiere', 'autre']);
  });
});
