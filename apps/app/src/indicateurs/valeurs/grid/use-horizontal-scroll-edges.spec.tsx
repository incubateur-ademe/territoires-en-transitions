import { fireEvent, render } from '@testing-library/react';
import { useRef } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useHorizontalScrollEdges } from './use-horizontal-scroll-edges';

const ScrollArea = () => {
  const scrollRef = useRef<HTMLDivElement>(null);
  const { canScrollLeft, canScrollRight } = useHorizontalScrollEdges(scrollRef);
  return (
    <div
      ref={scrollRef}
      data-can-scroll-left={canScrollLeft}
      data-can-scroll-right={canScrollRight}
    />
  );
};

describe('useHorizontalScrollEdges', () => {
  let scrollLeft = 0;

  // jsdom ne calcule aucune mise en page : la zone mesure 100px pour 300px de contenu.
  beforeEach(() => {
    scrollLeft = 0;
    vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockReturnValue(300);
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(100);
    vi.spyOn(Element.prototype, 'scrollLeft', 'get').mockImplementation(
      () => scrollLeft
    );
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('signale le contenu masqué à droite dès le montage, puis à gauche une fois la zone défilée jusqu’au bout', () => {
    const { container } = render(<ScrollArea />);
    const zone = container.firstElementChild as HTMLElement;
    const before = { ...zone.dataset };

    scrollLeft = 200;
    fireEvent.scroll(zone);

    expect({ before, after: { ...zone.dataset } }).toEqual({
      before: { canScrollLeft: 'false', canScrollRight: 'true' },
      after: { canScrollLeft: 'true', canScrollRight: 'false' },
    });
  });
});
