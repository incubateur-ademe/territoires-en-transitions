import { renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useIndicateursObjectifsLecture } from './use-indicateurs-objectifs-lecture';

const FEATURE = '$feature/plan-suivi-indicateurs-objectifs-lecture';

const env = vi.hoisted(() => ({ application_env: 'prod' }));
vi.mock('@tet/api/environmentVariables', () => ({ ENV: env }));

const state = vi.hoisted(() => ({
  lectureUrl: null as string | null,
  variant: null as string | null,
}));
vi.mock('nuqs', async (importOriginal) => ({
  ...(await importOriginal<typeof import('nuqs')>()),
  useQueryState: () => [state.lectureUrl],
}));
vi.mock('@/app/utils/posthog/use-list-feature-flags', () => ({
  useListFeatureFlags: () => ({
    data: { 'plan-suivi-indicateurs-objectifs-lecture': state.variant },
  }),
}));

const renderLecture = () =>
  renderHook(() => useIndicateursObjectifsLecture()).result.current;

describe('useIndicateursObjectifsLecture', () => {
  beforeEach(() => {
    env.application_env = 'prod';
    state.lectureUrl = null;
    state.variant = null;
  });

  it.each([
    ['control', 'rythme-lineaire'],
    ['test', 'tendance'],
  ])('suit la variante tirée au sort : %s → %s', (variant, lecture) => {
    state.variant = variant;

    expect(renderLecture()).toEqual({
      lecture,
      isLectureForcee: false,
      isInExperiment: true,
      experimentProperties: { [FEATURE]: variant },
    });
  });

  it('garde la lecture actuelle hors du test', () => {
    expect(renderLecture()).toMatchObject({
      lecture: 'rythme-lineaire',
      isInExperiment: false,
      experimentProperties: {},
    });
  });

  it("l'URL prime sur le tirage, sans compter dans le test", () => {
    state.variant = 'test';
    state.lectureUrl = 'rythme-lineaire';

    expect(renderLecture()).toEqual({
      lecture: 'rythme-lineaire',
      isLectureForcee: true,
      isInExperiment: false,
      experimentProperties: {},
    });
  });

  it('montre la tendance en preview, sans compter dans le test', () => {
    env.application_env = 'preview';

    expect(renderLecture()).toEqual({
      lecture: 'tendance',
      isLectureForcee: true,
      isInExperiment: true,
      experimentProperties: {},
    });
  });
});
