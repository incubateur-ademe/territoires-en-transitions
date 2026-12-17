import { describe, expect, it } from 'vitest';
import { sortOptionByAlphabet } from './utils';

describe('sortOptionByAlphabet', () => {
  it('trie les options par ordre alphabétique', () => {
    expect(
      sortOptionByAlphabet([
        { value: 2, label: 'Bob' },
        { value: 1, label: 'Alice' },
      ])
    ).toEqual([
      { value: 1, label: 'Alice' },
      { value: 2, label: 'Bob' },
    ]);
  });

  it('garde les options épinglées en tête, hors du tri', () => {
    const sansPilote = { value: 'none', label: 'Sans pilote', pinned: true };
    expect(
      sortOptionByAlphabet([
        { value: 2, label: 'Bob' },
        sansPilote,
        { value: 1, label: 'Alice' },
      ])
    ).toEqual([
      sansPilote,
      { value: 1, label: 'Alice' },
      { value: 2, label: 'Bob' },
    ]);
  });
});
