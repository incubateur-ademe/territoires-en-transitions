/**
 * Parcours de la grille au clavier : Tab passe d'une cellule éditable à celle
 * de droite, puis, en fin de ligne, à l'interrupteur d'applicabilité de la
 * ligne suivante. Maj+Tab fait le chemin inverse.
 *
 * Les étapes se lisent dans le DOM : les colonnes éditables varient selon la
 * période, l'année de référence et l'applicabilité de chaque ligne.
 */

export type GridTabDirection = 'forward' | 'backward';

/** Posé sur l'interrupteur d'applicabilité de chaque ligne. */
export const GRID_TOGGLE_ATTRIBUTE = 'data-grid-toggle';

const STOP_SELECTOR = `[${GRID_TOGGLE_ATTRIBUTE}], td[data-inline-edit]`;

export const findAdjacentGridStop = (
  from: HTMLElement,
  direction: GridTabDirection
): HTMLElement | null => {
  const tbody = from.closest('tbody');
  if (tbody === null) return null;
  const stops = Array.from(tbody.querySelectorAll<HTMLElement>(STOP_SELECTOR));
  const index = stops.indexOf(from);
  if (index === -1) return null;
  return stops[direction === 'forward' ? index + 1 : index - 1] ?? null;
};

/** Une cellule s'ouvre en édition, l'interrupteur prend simplement le focus. */
export const activateGridStop = (stop: HTMLElement): void => {
  stop.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  if (stop.matches('td')) {
    stop.click();
  } else {
    stop.focus();
  }
};

export const toGridTabDirection = (event: {
  key: string;
  shiftKey: boolean;
}): GridTabDirection | null => {
  if (event.key !== 'Tab') return null;
  return event.shiftKey ? 'backward' : 'forward';
};
