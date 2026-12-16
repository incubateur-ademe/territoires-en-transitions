import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  AVIS_DELAI_MS,
  useIndicateursObjectifsAvis,
} from './use-indicateurs-objectifs-avis';

// lecture forcée : le cas du dev et de la preview, où l'avis s'affiche même
// sans sondage créé dans PostHog
const props = { isVisible: true, isInExperiment: true, isLectureForcee: true };

describe('useIndicateursObjectifsAvis', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    localStorage.clear();
  });
  afterEach(() => vi.useRealTimers());

  it('s’ouvre après le délai de lecture, si le bloc reste à l’écran', () => {
    const { result, rerender } = renderHook(useIndicateursObjectifsAvis, {
      initialProps: props,
    });
    act(() => vi.advanceTimersByTime(AVIS_DELAI_MS - 1));
    rerender({ ...props, isVisible: false });
    act(() => vi.advanceTimersByTime(AVIS_DELAI_MS));
    expect(result.current.isOpen).toBe(false);

    rerender(props);
    act(() => vi.advanceTimersByTime(AVIS_DELAI_MS));
    expect(result.current.isOpen).toBe(true);
  });

  it('ne se rouvre pas une fois vu', () => {
    const first = renderHook(() => useIndicateursObjectifsAvis(props));
    act(() => vi.advanceTimersByTime(AVIS_DELAI_MS));
    act(() => first.result.current.onShown());
    expect(first.result.current.isOpen).toBe(true);
    first.unmount();

    const second = renderHook(() => useIndicateursObjectifsAvis(props));
    act(() => vi.advanceTimersByTime(AVIS_DELAI_MS));
    expect(second.result.current.isOpen).toBe(false);
  });

  it('ne se rouvre pas une fois fermé, même sans avoir compté comme vu', () => {
    const first = renderHook(() => useIndicateursObjectifsAvis(props));
    act(() => vi.advanceTimersByTime(AVIS_DELAI_MS));
    act(() => first.result.current.onClose());
    expect(first.result.current.isOpen).toBe(false);
    first.unmount();

    const second = renderHook(() => useIndicateursObjectifsAvis(props));
    act(() => vi.advanceTimersByTime(AVIS_DELAI_MS));
    expect(second.result.current.isOpen).toBe(false);
  });

  it('ne s’ouvre pas hors du test A/B', () => {
    const { result } = renderHook(() =>
      useIndicateursObjectifsAvis({ ...props, isInExperiment: false })
    );
    act(() => vi.advanceTimersByTime(AVIS_DELAI_MS));
    expect(result.current.isOpen).toBe(false);
  });
});
