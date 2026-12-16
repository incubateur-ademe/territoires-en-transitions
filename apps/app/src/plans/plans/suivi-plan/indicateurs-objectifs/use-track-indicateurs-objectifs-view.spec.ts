import { renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useTrackIndicateursObjectifsView } from './use-track-indicateurs-objectifs-view';

const trackEvent = vi.hoisted(() => vi.fn());
vi.mock('@tet/ui', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@tet/ui')>()),
  useEventTracker: () => trackEvent,
}));

type Props = Parameters<typeof useTrackIndicateursObjectifsView>[0];

const props: Props = {
  isVisible: true,
  planId: 1,
  horizon: 2030,
  indicateurs: [],
  lecture: {
    lecture: 'tendance',
    isLectureForcee: false,
    isInExperiment: true,
    experimentProperties: { '$feature/mon-flag': 'test' },
  },
};

describe('useTrackIndicateursObjectifsView', () => {
  beforeEach(() => trackEvent.mockClear());

  it('attend que le bloc soit à l’écran et ses indicateurs chargés', () => {
    const { rerender } = renderHook(useTrackIndicateursObjectifsView, {
      initialProps: { ...props, isVisible: false },
    });
    rerender({ ...props, indicateurs: undefined });
    expect(trackEvent).not.toHaveBeenCalled();

    rerender(props);
    expect(trackEvent).toHaveBeenCalledTimes(1);
    expect(trackEvent).toHaveBeenCalledWith(
      'plans:suivi:indicateurs_objectifs:vu',
      expect.objectContaining({
        planId: 1,
        lecture: 'tendance',
        lectureForcee: false,
        nbIndicateurs: 0,
        '$feature/mon-flag': 'test',
      })
    );
  });

  it('ne compte qu’une vue par plan, même si l’horizon change', () => {
    const { rerender } = renderHook(useTrackIndicateursObjectifsView, {
      initialProps: props,
    });
    rerender({ ...props, horizon: 2050 });
    rerender({ ...props, isVisible: false });
    rerender(props);
    expect(trackEvent).toHaveBeenCalledTimes(1);

    rerender({ ...props, planId: 2 });
    expect(trackEvent).toHaveBeenCalledTimes(2);
  });
});
