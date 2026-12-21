import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useIndicateursObjectifsAvis } from './use-indicateurs-objectifs-avis';

// sans sondage créé dans PostHog, l'avis ne s'affiche qu'en dev et preview
const env = vi.hoisted(() => ({ application_env: 'preview' }));
vi.mock('@tet/api/environmentVariables', () => ({ ENV: env }));

const brouillon = {
  submissionId: 'soumission-1',
  utile: 'Oui',
  note: 4,
  commentaire: 'En cours',
};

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
    act(() => first.result.current.onChange(brouillon));
    act(() => first.result.current.onSent());
    expect(first.result.current.isOpen).toBe(true);
    first.unmount();

    expect(renderHook(useIndicateursObjectifsAvis).result.current.isOpen).toBe(
      false
    );
  });

  it('revient avec son brouillon après un rechargement, jusqu’à l’envoi', () => {
    const first = renderHook(useIndicateursObjectifsAvis);
    act(() => first.result.current.onChange(brouillon));
    first.unmount();

    const second = renderHook(useIndicateursObjectifsAvis);
    expect(second.result.current.isOpen).toBe(true);
    expect(second.result.current.brouillon).toEqual(brouillon);
    act(() => second.result.current.onSent());
    second.unmount();

    expect(renderHook(useIndicateursObjectifsAvis).result.current.isOpen).toBe(
      false
    );
  });

  it('se masque dans un onglet en attente quand un autre onglet répond', () => {
    const autreOnglet = renderHook(useIndicateursObjectifsAvis);
    expect(autreOnglet.result.current.isOpen).toBe(true);

    const onglet = renderHook(useIndicateursObjectifsAvis);
    act(() => onglet.result.current.onChange(brouillon));
    act(() => {
      window.dispatchEvent(
        new StorageEvent('storage', {
          key: 'plans.suivi.indicateurs-objectifs.avis-repondu',
          newValue: new Date().toISOString(),
        })
      );
    });

    expect(autreOnglet.result.current.isOpen).toBe(false);
    expect(onglet.result.current.isOpen).toBe(true);
  });

  it('garde ouvert un brouillon repris quand un autre onglet répond', () => {
    const first = renderHook(useIndicateursObjectifsAvis);
    act(() => first.result.current.onChange(brouillon));
    first.unmount();

    const repris = renderHook(useIndicateursObjectifsAvis);
    act(() => {
      window.dispatchEvent(
        new StorageEvent('storage', {
          key: 'plans.suivi.indicateurs-objectifs.avis-repondu',
          newValue: new Date().toISOString(),
        })
      );
    });

    expect(repris.result.current.isOpen).toBe(true);
  });

  it('oublie le brouillon une fois fermé', () => {
    const first = renderHook(useIndicateursObjectifsAvis);
    act(() => first.result.current.onChange(brouillon));
    act(() => first.result.current.onClose());
    first.unmount();

    const second = renderHook(useIndicateursObjectifsAvis);
    expect(second.result.current.isOpen).toBe(false);
    expect(second.result.current.brouillon).toBeNull();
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
