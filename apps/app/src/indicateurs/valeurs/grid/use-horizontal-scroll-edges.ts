'use client';

import { isEqual } from 'es-toolkit';
import { RefObject, useCallback, useRef, useSyncExternalStore } from 'react';

/** Le défilement rend des valeurs fractionnaires : un pixel de tolérance. */
const SCROLL_EPSILON = 1;

export type HorizontalScrollEdges = {
  /** Du contenu est masqué à gauche, sous la colonne de titres. */
  canScrollLeft: boolean;
  /** Du contenu est masqué à droite. */
  canScrollRight: boolean;
  scrollLeft: number;
  viewportWidth: number;
  contentWidth: number;
};

const NO_EDGES: HorizontalScrollEdges = {
  canScrollLeft: false,
  canScrollRight: false,
  scrollLeft: 0,
  viewportWidth: 0,
  contentWidth: 0,
};

const measureEdges = (node: HTMLElement): HorizontalScrollEdges => {
  const maxScrollLeft = node.scrollWidth - node.clientWidth;
  return {
    canScrollLeft: node.scrollLeft > SCROLL_EPSILON,
    canScrollRight: node.scrollLeft < maxScrollLeft - SCROLL_EPSILON,
    scrollLeft: Math.max(0, Math.min(node.scrollLeft, maxScrollLeft)),
    viewportWidth: node.clientWidth,
    contentWidth: node.scrollWidth,
  };
};

/**
 * Bords atteints par le défilement horizontal d'une zone : de quoi n'afficher
 * l'ombre d'une colonne figée que du côté où il reste réellement du contenu
 * caché (cf. `scroll-shadow.ts`).
 *
 * La largeur du contenu bouge avec les colonnes d'années : c'est le
 * `ResizeObserver` posé sur la table qui reprend la mesure, l'événement
 * `scroll` ne suffirait pas.
 */
export const useHorizontalScrollEdges = (
  scrollRef: RefObject<HTMLElement | null>
): HorizontalScrollEdges => {
  const edgesRef = useRef(NO_EDGES);

  const subscribe = useCallback(
    (onChange: () => void) => {
      const node = scrollRef.current;
      if (!node) return () => undefined;

      node.addEventListener('scroll', onChange, { passive: true });
      // jsdom n'implémente pas ResizeObserver : les tests de rendu de la grille
      // se contentent alors de la mesure initiale.
      const observer =
        typeof ResizeObserver === 'undefined'
          ? null
          : new ResizeObserver(onChange);
      observer?.observe(node);
      const content = node.firstElementChild;
      if (content !== null) observer?.observe(content);

      return () => {
        node.removeEventListener('scroll', onChange);
        observer?.disconnect();
      };
    },
    [scrollRef]
  );

  // Une mesure inchangée rend le même objet : sinon chaque lecture relancerait un rendu.
  const getSnapshot = (): HorizontalScrollEdges => {
    const node = scrollRef.current;
    if (!node) return edgesRef.current;
    const edges = measureEdges(node);
    if (!isEqual(edges, edgesRef.current)) edgesRef.current = edges;
    return edgesRef.current;
  };

  return useSyncExternalStore(subscribe, getSnapshot, () => NO_EDGES);
};
