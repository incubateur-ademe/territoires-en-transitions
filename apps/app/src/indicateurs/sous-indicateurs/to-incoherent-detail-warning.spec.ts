import { appLabels } from '@/app/labels/catalog';
import { describe, expect, it } from 'vitest';
import { toIncoherentDetailWarning } from './to-incoherent-detail-warning';

describe('toIncoherentDetailWarning', () => {
  it('arrondit la somme à deux décimales dans le libellé de somme', () => {
    const warning = toIncoherentDetailWarning({
      detailSum: 0.1 + 0.2,
      canRevert: false,
    });

    expect(warning.sumLabel).toBe(
      appLabels.indicateurTotalSaisiSomme({ detailSum: 0.3 })
    );
  });

  it('arrondit aussi la somme du libellé de retour', () => {
    const warning = toIncoherentDetailWarning({
      detailSum: 0.1 + 0.2,
      canRevert: true,
    });

    expect(warning.revertLabel).toBe(
      appLabels.indicateurTotalSaisiRevenirSomme({ detailSum: 0.3 })
    );
  });

  it("n'offre pas de retour quand il n'est pas possible", () => {
    expect(
      toIncoherentDetailWarning({ detailSum: 90, canRevert: false })
    ).toEqual({
      message: appLabels.indicateurTotalSaisiIncoherent,
      sumLabel: appLabels.indicateurTotalSaisiSomme({ detailSum: 90 }),
    });
  });
});
