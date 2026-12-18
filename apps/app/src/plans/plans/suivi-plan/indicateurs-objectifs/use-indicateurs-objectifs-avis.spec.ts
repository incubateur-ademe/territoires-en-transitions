import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  AVIS_DELAI_MS,
  useIndicateursObjectifsAvis,
} from './use-indicateurs-objectifs-avis';

// sans sondage créé dans PostHog, l'avis ne s'affiche qu'en dev et preview
const env = vi.hoisted(() => ({ application_env: 'preview' }));
vi.mock('@tet/api/environmentVariables', () => ({ ENV: env }));

const props = { isVisible: true, hasCartes: true };

describe('useIndicateursObjectifsAvis', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    localStorage.clear();
    env.application_env = 'preview';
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

  it('reste ouvert quand le bloc sort de l’écran', () => {
    const { result, rerender } = renderHook(useIndicateursObjectifsAvis, {
      initialProps: props,
    });
    act(() => vi.advanceTimersByTime(AVIS_DELAI_MS));
    rerender({ ...props, isVisible: false });
    expect(result.current.isOpen).toBe(true);
  });

  it('ne s’ouvre pas sans carte affichée', () => {
    const { result } = renderHook(() =>
      useIndicateursObjectifsAvis({ ...props, hasCartes: false })
    );
    act(() => vi.advanceTimersByTime(AVIS_DELAI_MS));
    expect(result.current.isOpen).toBe(false);
  });

  it('se masque quand plus aucune carte n’est affichée', () => {
    const { result, rerender } = renderHook(useIndicateursObjectifsAvis, {
      initialProps: props,
    });
    act(() => vi.advanceTimersByTime(AVIS_DELAI_MS));
    rerender({ ...props, hasCartes: false });
    expect(result.current.isOpen).toBe(false);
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

  it('ne s’ouvre pas en production tant que le sondage n’est pas créé', () => {
    env.application_env = 'prod';
    const { result } = renderHook(() => useIndicateursObjectifsAvis(props));
    act(() => vi.advanceTimersByTime(AVIS_DELAI_MS));
    expect(result.current.isOpen).toBe(false);
  });
});
