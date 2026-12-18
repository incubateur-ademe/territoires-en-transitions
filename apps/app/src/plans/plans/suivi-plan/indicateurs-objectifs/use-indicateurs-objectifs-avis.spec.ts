import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useIndicateursObjectifsAvis } from './use-indicateurs-objectifs-avis';

// sans sondage créé dans PostHog, l'avis ne s'affiche qu'en dev et preview
const env = vi.hoisted(() => ({ application_env: 'preview' }));
vi.mock('@tet/api/environmentVariables', () => ({ ENV: env }));

describe('useIndicateursObjectifsAvis', () => {
  beforeEach(() => {
    localStorage.clear();
    env.application_env = 'preview';
  });

  it('s’affiche à chaque visite tant qu’il est sans réponse', () => {
    const first = renderHook(useIndicateursObjectifsAvis);
    expect(first.result.current.isOpen).toBe(true);
    first.unmount();

    expect(renderHook(useIndicateursObjectifsAvis).result.current.isOpen).toBe(
      true
    );
  });

  it('ne revient plus après une réponse, sans se fermer aussitôt', () => {
    const first = renderHook(useIndicateursObjectifsAvis);
    act(() => first.result.current.onAnswered());
    expect(first.result.current.isOpen).toBe(true);
    first.unmount();

    expect(renderHook(useIndicateursObjectifsAvis).result.current.isOpen).toBe(
      false
    );
  });

  it('se ferme et ne revient plus une fois fermé', () => {
    const first = renderHook(useIndicateursObjectifsAvis);
    act(() => first.result.current.onClose());
    expect(first.result.current.isOpen).toBe(false);
    first.unmount();

    expect(renderHook(useIndicateursObjectifsAvis).result.current.isOpen).toBe(
      false
    );
  });

  it('ne s’affiche pas en production tant que le sondage n’est pas créé', () => {
    env.application_env = 'prod';
    expect(renderHook(useIndicateursObjectifsAvis).result.current.isOpen).toBe(
      false
    );
  });
});
