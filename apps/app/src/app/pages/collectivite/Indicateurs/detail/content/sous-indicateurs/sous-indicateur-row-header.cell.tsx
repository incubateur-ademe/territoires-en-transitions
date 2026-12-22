'use client';

import { SeriesLineSymbol } from '@/app/ui/charts/series-line.symbol';
import { cn, TableHeaderCell } from '@tet/ui';
import type { JSX, PropsWithChildren, ReactNode } from 'react';

type Props = PropsWithChildren<{
  color?: string;
  indentationRem?: number;
  isBold?: boolean;
  toggle?: ReactNode;
  actions?: ReactNode;
}>;

export const SousIndicateurRowHeaderCell = ({
  color,
  indentationRem = 0,
  isBold = false,
  toggle = null,
  actions = null,
  children,
}: Props): JSX.Element => (
  <TableHeaderCell
    scope="row"
    className={cn(
      'group/row-header max-w-80 border-b border-r border-primary-4 align-middle',
      isBold && 'font-bold'
    )}
  >
    <div
      className="relative flex w-full items-center justify-between gap-2"
      style={{ paddingLeft: `${indentationRem}rem` }}
    >
      <div className="flex min-w-0 flex-1 items-center gap-2">
        {toggle !== null && (
          <span className="order-first flex w-6 shrink-0 justify-center">
            {toggle}
          </span>
        )}
        <SeriesLineSymbol color={color} variant="solid" />
        <div className="min-w-0 flex-1">{children}</div>
      </div>
      {actions !== null && (
        <div className="absolute inset-y-0 right-0 hidden items-center group-hover/row-header:flex group-has-[:focus-visible]/row-header:flex">
          <div className="flex items-center gap-1 rounded-lg border border-grey-3 bg-white p-1 shadow-card group-has-[input]/row-header:hidden">
            {actions}
          </div>
        </div>
      )}
    </div>
  </TableHeaderCell>
);
