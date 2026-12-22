import type { JSX } from 'react';

const LineSegment = ({ color }: { color?: string }): JSX.Element => (
  <span className="h-1 grow rounded-sm" style={{ backgroundColor: color }} />
);

export const SeriesLineSymbol = ({
  color,
  variant,
}: {
  color?: string;
  variant: 'solid' | 'dashed';
}): JSX.Element => (
  <span aria-hidden className="flex w-5 shrink-0 gap-1">
    <LineSegment color={color} />
    {variant === 'dashed' && <LineSegment color={color} />}
  </span>
);
