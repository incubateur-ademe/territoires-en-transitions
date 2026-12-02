import { appLabels } from '@/app/labels/catalog';
import type { IndicateurPeriode } from '@tet/domain/indicateurs';
import { cn, TableCell } from '@tet/ui';
import type { ReactNode, RefObject } from 'react';
import { IndicateurValeursTableFrame } from '../grid/indicateur-valeurs.table-frame';
import { IndicateurValeursTableLegend } from '../grid/indicateur-valeurs.table-legend';
import {
  hasCommentairesFooter,
  PeriodesTableCommentairesFooter,
} from './periodes-table.commentaires.footer';
import { PeriodesTableHeader } from './periodes-table.header';
import { PeriodesTableRow } from './periodes-table.row';
import type {
  PeriodeTableCommentaires,
  PeriodeTableRow,
} from './periodes-table.types';

type Props = {
  title: string;
  label?: string;
  unite: string;
  periodes: readonly IndicateurPeriode[];
  rows: readonly PeriodeTableRow[];
  deletablePeriodeKeys?: ReadonlySet<string>;
  privatePeriodeKey?: string;
  readonly?: boolean;
  addPeriode?: ReactNode;
  commentaires?: PeriodeTableCommentaires;
  scrollRef?: RefObject<HTMLDivElement | null>;
  onDelete?: (periode: IndicateurPeriode) => void;
};

export const PeriodesTable = ({
  title,
  label = title,
  unite,
  periodes,
  rows,
  deletablePeriodeKeys,
  privatePeriodeKey,
  readonly,
  addPeriode,
  commentaires,
  scrollRef,
  onDelete,
}: Props) => {
  const showAddPeriodeColumn = Boolean(addPeriode);
  const isEmptyReadonly = readonly && periodes.length === 0;
  const isClosedByFooter =
    commentaires !== undefined &&
    hasCommentairesFooter({ periodes, commentaires });

  return (
    <div className="flex flex-col gap-2">
      <IndicateurValeursTableLegend />
      <IndicateurValeursTableFrame
        scrollRef={scrollRef}
        persistentScrollbar
        className="border-primary-3"
        maxHeight="none"
        layout="auto"
        role="table"
        aria-label={label}
        data-test="indicateurs.valeurs.table"
      >
        <PeriodesTableHeader
          title={title}
          unite={unite}
          periodes={periodes}
          deletablePeriodeKeys={deletablePeriodeKeys}
          privatePeriodeKey={privatePeriodeKey}
          readonly={readonly}
          addPeriode={addPeriode}
          onDelete={onDelete}
        />
        <tbody
          className={cn(!isClosedByFooter && '[&>tr:last-child>*]:border-b-0')}
        >
          {isEmptyReadonly ? (
            <tr>
              <TableCell className="text-center text-sm text-grey-7">
                {appLabels.aucuneDonneeDisponible}
              </TableCell>
            </tr>
          ) : (
            rows.map((row) => (
              <PeriodesTableRow
                key={row.key}
                row={row}
                periodes={periodes}
                showAddPeriodeColumn={showAddPeriodeColumn}
              />
            ))
          )}
        </tbody>
        {commentaires && (
          <PeriodesTableCommentairesFooter
            periodes={periodes}
            commentaires={commentaires}
            showAddPeriodeColumn={showAddPeriodeColumn}
          />
        )}
      </IndicateurValeursTableFrame>
    </div>
  );
};
