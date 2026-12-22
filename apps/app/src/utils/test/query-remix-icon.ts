import type { RemixiconComponentType } from '@remixicon/react';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

/** Le SVG de l'icône Remix `icon` rendu dans `container`, ou `null`. */
export const queryRemixIcon = (
  container: ParentNode,
  icon: RemixiconComponentType
): SVGSVGElement | null => {
  const expected = document.createElement('div');
  expected.innerHTML = renderToStaticMarkup(createElement(icon));
  const glyph = expected.firstElementChild?.innerHTML;
  return (
    [...container.querySelectorAll('svg')].find(
      (svg) => svg.innerHTML === glyph
    ) ?? null
  );
};
