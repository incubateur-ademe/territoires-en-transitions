import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  activateGridStop,
  findAdjacentGridStop,
  toGridTabDirection,
} from '../grid-keyboard-navigation';

/**
 * Deux lignes : la première applicable (interrupteur + deux cellules
 * éditables + une cellule figée), la seconde non applicable (interrupteur
 * seul).
 */
const buildGrid = () => {
  document.body.innerHTML = `
    <table><tbody>
      <tr>
        <th><input type="checkbox" data-grid-toggle id="toggle-1" /></th>
        <td data-inline-edit="true" id="cell-1a"></td>
        <td id="cell-1-figee"></td>
        <td data-inline-edit="true" id="cell-1b"></td>
      </tr>
      <tr>
        <th><input type="checkbox" data-grid-toggle id="toggle-2" /></th>
        <td id="cell-2-non-applicable"></td>
      </tr>
    </tbody></table>`;
  const byId = (id: string) => document.getElementById(id) as HTMLElement;
  return byId;
};

describe('findAdjacentGridStop', () => {
  let byId: ReturnType<typeof buildGrid>;
  beforeEach(() => {
    byId = buildGrid();
  });

  it('passe à la cellule éditable de droite, en sautant les cellules figées', () => {
    expect(findAdjacentGridStop(byId('cell-1a'), 'forward')).toBe(
      byId('cell-1b')
    );
  });

  it("va en fin de ligne à l'interrupteur de la ligne suivante", () => {
    expect(findAdjacentGridStop(byId('cell-1b'), 'forward')).toBe(
      byId('toggle-2')
    );
  });

  it('entre dans la ligne depuis son interrupteur', () => {
    expect(findAdjacentGridStop(byId('toggle-1'), 'forward')).toBe(
      byId('cell-1a')
    );
  });

  it('revient en arrière avec Maj+Tab', () => {
    expect(findAdjacentGridStop(byId('cell-1a'), 'backward')).toBe(
      byId('toggle-1')
    );
    expect(findAdjacentGridStop(byId('toggle-2'), 'backward')).toBe(
      byId('cell-1b')
    );
  });

  it('rend la main au navigateur aux bords de la grille', () => {
    expect(findAdjacentGridStop(byId('toggle-2'), 'forward')).toBeNull();
    expect(findAdjacentGridStop(byId('toggle-1'), 'backward')).toBeNull();
  });
});

describe('activateGridStop', () => {
  it("ouvre une cellule en édition et donne le focus à l'interrupteur", () => {
    const byId = buildGrid();
    const onClick = vi.fn();
    byId('cell-1a').addEventListener('click', onClick);

    activateGridStop(byId('cell-1a'));
    activateGridStop(byId('toggle-2'));

    expect(onClick).toHaveBeenCalledOnce();
    expect(document.activeElement).toBe(byId('toggle-2'));
  });
});

describe('toGridTabDirection', () => {
  it('ne réagit qu’à Tab', () => {
    expect(toGridTabDirection({ key: 'Tab', shiftKey: false })).toBe('forward');
    expect(toGridTabDirection({ key: 'Tab', shiftKey: true })).toBe('backward');
    expect(toGridTabDirection({ key: 'Enter', shiftKey: false })).toBeNull();
  });
});
