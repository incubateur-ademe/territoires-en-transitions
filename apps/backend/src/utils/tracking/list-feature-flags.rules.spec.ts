import { FEATURE_FLAG_EXPERIMENTS, FEATURE_FLAGS } from '@tet/domain/utils';
import { describe, expect, test } from 'vitest';
import {
  buildUniformFeatureFlags,
  toFeatureFlags,
} from './list-feature-flags.rules';

const EXPERIMENT = 'plan-suivi-indicateurs-objectifs-lecture';
const ALL_KEYS = [...FEATURE_FLAGS, ...Object.keys(FEATURE_FLAG_EXPERIMENTS)];

describe('toFeatureFlags', () => {
  test('renvoie chaque flag connu, inactif par défaut', () => {
    const flags = toFeatureFlags(undefined);

    expect(Object.keys(flags).sort()).toEqual([...ALL_KEYS].sort());
    expect(FEATURE_FLAGS.every((key) => flags[key] === false)).toBe(true);
    expect(flags[EXPERIMENT]).toBeNull();
  });

  test.each([
    ['control', 'control'],
    ['test', 'test'],
    ['variante-inconnue', null],
    [true, null],
    [false, null],
  ])('un test A/B garde le nom de sa variante : %s → %s', (value, variant) => {
    expect(toFeatureFlags({ [EXPERIMENT]: value })[EXPERIMENT]).toBe(variant);
  });

  test('un booléen est repris tel quel, un variant vaut actif', () => {
    const flags = toFeatureFlags({
      'is-share-fiche-enabled': true,
      'is-priorisation-enabled': false,
      'is-plan-suivi-enabled': 'test',
    });

    expect(flags['is-share-fiche-enabled']).toBe(true);
    expect(flags['is-priorisation-enabled']).toBe(false);
    expect(flags['is-plan-suivi-enabled']).toBe(true);
  });

  test('ignore les flags inconnus de l’application', () => {
    const flags = toFeatureFlags({ 'flag-inconnu': true });

    expect(flags).not.toHaveProperty('flag-inconnu');
  });
});

describe('buildUniformFeatureFlags', () => {
  test('met tous les flags connus à la valeur donnée', () => {
    const flags = buildUniformFeatureFlags(true);

    expect(Object.keys(flags)).toHaveLength(ALL_KEYS.length);
    expect(FEATURE_FLAGS.every((key) => flags[key] === true)).toBe(true);
  });

  test('les tests A/B suivent : variante à l’essai ou hors test', () => {
    expect(buildUniformFeatureFlags(true)[EXPERIMENT]).toBe('test');
    expect(buildUniformFeatureFlags(false)[EXPERIMENT]).toBeNull();
  });
});
