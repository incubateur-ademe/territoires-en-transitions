import type { RemixiconComponentType } from '@remixicon/react';
import type { ReactElement } from 'react';

type SvgElement = ReactElement<{ children: ReactElement<{ d: string }> }>;

/** Sélecteur CSS du SVG rendu par l'icône Remix `icon`. */
export const remixIconSelector = (icon: RemixiconComponentType): string => {
  const svg = (icon as unknown as (props: object) => SvgElement)({});
  return `svg.remixicon:has(> path[d="${svg.props.children.props.d}"])`;
};
