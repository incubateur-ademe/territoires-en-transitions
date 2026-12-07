import { describe, expect, it } from 'vitest';
import { DocumentLabels } from './document-labels.rules';

describe('DocumentLabels', () => {
  it.each(["'", '\u2018', '\u2019', '`'])(
    'normalise accents, espaces et apostrophe %s sans effacer la ponctuation',
    (apostrophe) => {
      expect(
        DocumentLabels.normalize(
          `  INTITULE\u0301\u00a0DE L${apostrophe}ACTION\n: `
        )
      ).toBe("intitule de l'action :");
    }
  );

  it('conserve les distinctions entre codes et unités', () => {
    expect(DocumentLabels.normalize('A-1 / MWh')).toBe('a-1 / mwh');
    expect(DocumentLabels.normalize('A1 / MWh')).not.toBe(
      DocumentLabels.normalize('A-1 / MWh')
    );
  });
});
