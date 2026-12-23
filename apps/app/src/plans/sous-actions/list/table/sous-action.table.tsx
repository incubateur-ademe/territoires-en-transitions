import {
  columnVisibilityFeature,
  createColumnHelper,
  rowSortingFeature,
  SortingState,
  tableFeatures,
  useTable,
} from '@tanstack/react-table';
import { useState } from 'react';

import { appLabels } from '@/app/labels/catalog';
import PictoAction from '@/app/ui/pictogrammes/PictoAction';
import { FicheWithRelations } from '@tet/domain/plans';
import { ReactTable, ReactTableProps, TableHeaderCell } from '@tet/ui';
import { SousActionActionParenteCell } from './sous-action.action-parente.cell';
import { SousActionActionsCell } from './sous-action.actions.cell';
import { SousActionDateDebutCell } from './sous-action.date-debut.cell';
import { SousActionDateCell } from './sous-action.date.cell';
import { SousActionDescriptionCell } from './sous-action.description.cell';
import { SousActionPilotesCell } from './sous-action.pilotes.cell';
import {
  SousActionPoigneeCell,
  SousActionSortableRow,
} from './sous-action.sortable-row';
import { SousActionStatutCell } from './sous-action.statut.cell';
import { SousActionTitleCell } from './sous-action.title.cell';

const features = tableFeatures({ columnVisibilityFeature, rowSortingFeature });

const columnHelper = createColumnHelper<typeof features, FicheWithRelations>();

const columns = columnHelper.columns([
  columnHelper.display({
    id: 'poignee',
    header: () => (
      <TableHeaderCell
        className="w-9"
        aria-label={appLabels.sousActionDeplacer}
      />
    ),
    cell: () => <SousActionPoigneeCell />,
  }),
  columnHelper.accessor('titre', {
    header: () => (
      <TableHeaderCell title={appLabels.tableauTitre} className="w-80" />
    ),
    cell: (info) => <SousActionTitleCell sousAction={info.row.original} />,
  }),
  columnHelper.accessor('description', {
    header: () => (
      <TableHeaderCell
        title={appLabels.description()}
        className="max-2xl:w-[32rem]"
      />
    ),
    cell: (info) => (
      <SousActionDescriptionCell sousAction={info.row.original} />
    ),
  }),
  columnHelper.accessor('parentId', {
    header: () => (
      <TableHeaderCell
        title={appLabels.sousActionHeaderActionParente}
        className="w-64"
      />
    ),
    cell: (info) => (
      <SousActionActionParenteCell parentId={info.row.original.parentId} />
    ),
  }),
  columnHelper.accessor('statut', {
    header: () => (
      <TableHeaderCell title={appLabels.ficheStatut} className="w-32" />
    ),
    cell: (info) => <SousActionStatutCell sousAction={info.row.original} />,
  }),
  columnHelper.accessor('pilotes', {
    header: () => (
      <TableHeaderCell title={appLabels.personnePilote()} className="w-44" />
    ),
    cell: (info) => <SousActionPilotesCell sousAction={info.row.original} />,
  }),
  columnHelper.accessor('dateDebut', {
    header: () => (
      <TableHeaderCell title={appLabels.dateDebut} className="w-32" />
    ),
    cell: (info) => <SousActionDateDebutCell sousAction={info.row.original} />,
  }),
  columnHelper.accessor('dateFin', {
    header: () => (
      <TableHeaderCell title={appLabels.dateFin} className="w-32" />
    ),
    cell: (info) => <SousActionDateCell sousAction={info.row.original} />,
  }),
  columnHelper.display({
    id: 'actions',
    header: () => <TableHeaderCell className="w-16" icon="more-2-line" />,
    cell: (info) => <SousActionActionsCell sousAction={info.row.original} />,
  }),
]);

type Props = Omit<
  ReactTableProps<typeof features, FicheWithRelations>,
  'table'
> & {
  sousActions: FicheWithRelations[];
  createSousAction?: () => void;
  hiddenColumns?: (keyof FicheWithRelations | 'actions')[];
  isReadOnly?: boolean;
  isReorderable?: boolean;
};

export const SousActionTable = ({
  sousActions,
  isLoading,
  isEmpty,
  createSousAction,
  hiddenColumns,
  nbLoadingRows = 3,
  isLoadingNewRow,
  isReadOnly,
  isReorderable = false,
  emptyCard,
}: Props) => {
  const [sorting, setSorting] = useState<SortingState>([]);

  const table = useTable({
    features,
    columns,
    data: sousActions,
    manualSorting: true,
    getRowId: (row) => row.id.toString(),
    state: {
      columnVisibility: {
        actions: !isReadOnly,
        poignee: isReorderable,
        ...Object.fromEntries(
          (hiddenColumns ?? []).map((column) => [column, false])
        ),
      },
      sorting,
    },
    onSortingChange: setSorting,
  });

  return (
    <div className="max-2xl:overflow-x-auto">
      <ReactTable
        table={table}
        isLoading={isLoading}
        nbLoadingRows={nbLoadingRows}
        isLoadingNewRow={isLoadingNewRow}
        isEmpty={isEmpty}
        rowWrapper={
          isReorderable
            ? ({ row, children }) => (
                <SousActionSortableRow sousActionId={row.original.id}>
                  {children}
                </SousActionSortableRow>
              )
            : undefined
        }
        emptyCard={{
          picto: (props) => <PictoAction {...props} />,
          title: appLabels.aucuneSousAction,
          description: appLabels.aucuneSousActionDescription,
          actions:
            isReadOnly || !createSousAction
              ? undefined
              : [
                  {
                    onClick: () => createSousAction?.(),
                    children: appLabels.sousActionAjouter,
                    icon: 'add-line',
                  },
                ],
          ...emptyCard,
        }}
      />
    </div>
  );
};
