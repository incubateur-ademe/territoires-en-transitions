import { failure, success } from '@tet/backend/utils/result.type';
import { describe, expect, it } from 'vitest';
import { ImportReferenceEvidence } from './import-reference-evidence.rules';

const target =
  'https://app.territoiresentransitions.fr/collectivite/1/plans/fiches/123';
const link = (text: string, target: string | null) => ({
  text,
  target,
  kind: 'hyperlink' as const,
  location: { pageIndex: 0 },
});

describe('ImportReferenceEvidence', () => {
  it('résout la destination réelle des liens identiques, même sans libellé', () => {
    const source = {
      text: 'Fiche existante',
      links: [link('Fiche existante', target), link('', target)],
    };
    for (const value of ['Fiche existante', target, null]) {
      expect(ImportReferenceEvidence.resolve(value, source)).toEqual(
        success(target)
      );
    }
  });

  it('refuse une destination illisible même si une autre est lisible', () => {
    expect(
      ImportReferenceEvidence.resolve(target, {
        text: target,
        links: [link(target, target), link('Fiche', null)],
      })
    ).toEqual(failure('unreadable-link'));
  });

  it('refuse deux destinations différentes ou une valeur étrangère au lien', () => {
    expect(
      ImportReferenceEvidence.resolve(null, {
        text: 'Fiche',
        links: [link('Fiche', target), link('Fiche', `${target}4`)],
      })
    ).toEqual(failure('conflicting-links'));
    expect(
      ImportReferenceEvidence.resolve('A-1', {
        text: 'A-1 Fiche',
        links: [link('Fiche', target)],
      })
    ).toEqual(failure('conflicting-links'));
  });

  it('exige un code entier présent dans la source', () => {
    for (const text of ['A-10', 'préA-1', 'A-1.2', 'A-1/B', 'A-1_suite']) {
      expect(
        ImportReferenceEvidence.resolve('A-1', { text, links: [] })
      ).toEqual(failure('invalid'));
    }
    expect(
      ImportReferenceEvidence.resolve('A-1', {
        text: 'Référence : (A-1)',
        links: [],
      })
    ).toEqual(success('A-1'));
    expect(
      ImportReferenceEvidence.resolve(null, { text: 'A-1', links: [] })
    ).toEqual(failure('invalid'));
  });

  it('refuse plusieurs codes sans confondre la ponctuation des URL', () => {
    const codes = 'A-1 / B-2';
    expect(
      ImportReferenceEvidence.resolve(codes, { text: codes, links: [] })
    ).toEqual(failure('multiple-codes'));
    const url = `${target}?a=1;b=2,3`;
    expect(
      ImportReferenceEvidence.resolve(url, { text: url, links: [] })
    ).toEqual(success(url));
  });
});
