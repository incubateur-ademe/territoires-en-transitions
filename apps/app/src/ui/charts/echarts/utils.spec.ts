import { describe, expect, it } from 'vitest';
import { makeOption } from './utils';

const toXAxis = (max: number | undefined) =>
  (makeOption({ option: {}, timeAxis: { max } }).xAxis ?? {}) as {
    max?: number;
  };

describe('makeOption : borne de l’axe du temps', () => {
  it('borne l’axe des x quand un maximum est fourni', () => {
    expect(toXAxis(Date.UTC(2027, 0, 1)).max).toBe(Date.UTC(2027, 0, 1));
  });

  it('laisse l’axe s’adapter aux données sans maximum', () => {
    expect('max' in toXAxis(undefined)).toBe(false);
  });
});
