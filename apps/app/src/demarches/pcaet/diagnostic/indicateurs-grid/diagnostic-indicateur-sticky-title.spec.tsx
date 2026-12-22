import { act, fireEvent, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DiagnosticIndicateurStickyTitle } from './diagnostic-indicateur-sticky-title';

const BANNER = 'demarches.pcaet.diagnostic.indicateur-sticky-title';

const rectWithBottom = (bottom: number) => ({ bottom } as DOMRect);

describe('DiagnosticIndicateurStickyTitle', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('affiche le bandeau du titre quand la page fait sortir l’en-tête de la grille de l’écran', async () => {
    const { container } = render(
      <DiagnosticIndicateurStickyTitle title="Consommation">
        <table>
          <thead>
            <tr>
              <th>{2024}</th>
            </tr>
          </thead>
        </table>
      </DiagnosticIndicateurStickyTitle>
    );
    const banner = container.querySelector(`[data-test="${BANNER}"]`);
    const isBannerVisible = () =>
      banner?.classList.contains('opacity-100') ?? false;
    const beforeScroll = isBannerVisible();

    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(
      function (this: Element) {
        return rectWithBottom(this.tagName === 'THEAD' ? -10 : 500);
      }
    );
    fireEvent.scroll(window);
    await act(
      () => new Promise((resolve) => requestAnimationFrame(() => resolve(null)))
    );

    expect({ beforeScroll, afterScroll: isBannerVisible() }).toEqual({
      beforeScroll: false,
      afterScroll: true,
    });
  });
});
