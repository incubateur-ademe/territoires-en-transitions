'use client';

import { RiArticleLine } from '@remixicon/react';
import { FichesActionLiees } from '@/app/referentiels/action.show/FichesActionLiees';
import { ActionListItem } from '@/app/referentiels/actions/use-list-actions';
import { useSidePanel } from '@/app/ui/layout/side-panel/side-panel.context';
import { CellContext } from '@tanstack/react-table';
import { ActionType, ActionTypeEnum } from '@tet/domain/referentiels';
import { Button, cn, TableCell } from '@tet/ui';
import { useCallback } from 'react';
import { EmptyCell } from './empty-cell';
import { getTableMeta, ReferentielTableFeatures } from './utils';

type Props = {
  info: CellContext<ReferentielTableFeatures, ActionListItem, unknown>;
};

function FichesCellContent({
  info,
  action,
  cellId,
}: {
  info: CellContext<ReferentielTableFeatures, ActionListItem, unknown>;
  action: ActionListItem;
  cellId: string;
}) {
  const { fichesByActionId = {} } = getTableMeta(info.table);
  const fichesCount = fichesByActionId[action.actionId]?.length ?? 0;

  const { setPanel, panel } = useSidePanel();

  const panelTitle = `${action.identifiant} ${action.nom}`;
  const panelId = `fiches:${action.actionId}`;
  const isActive = panel.isOpen && panel.id === panelId;

  const toggleFichesPanel = useCallback(() => {
    if (isActive) {
      setPanel({ type: 'close' });
      return;
    }

    setPanel({
      type: 'open',
      id: panelId,
      title: panelTitle,
      content: <FichesActionLiees actionId={action.actionId} />,
    });
  }, [isActive, setPanel, panelId, panelTitle, action]);

  return (
    <TableCell
      tabIndex={-1}
      data-cell-id={cellId}
      data-inline-edit="true"
      className="!text-center cursor-pointer"
      onClick={toggleFichesPanel}
    >
      <Button
        variant="grey"
        size="xs"
        icon={<RiArticleLine />}
        onClick={(e: React.MouseEvent<HTMLButtonElement>) =>
          e.stopPropagation()
        }
        onClickCapture={toggleFichesPanel}
        aria-pressed={isActive}
        className={cn(
          isActive
            ? 'bg-primary-9 hover:!bg-primary-9 text-white hover:!text-white'
            : 'text-grey-8 border-grey-4'
        )}
      >
        {fichesCount}
      </Button>
    </TableCell>
  );
}

const ACTIONABLE_TYPES = new Set<ActionType>([
  ActionTypeEnum.ACTION,
  ActionTypeEnum.SOUS_ACTION,
]);

export const ReferentielTableFichesCell = ({ info }: Props) => {
  const data = info.row.original;
  const cellId = info.cell.id;

  if (ACTIONABLE_TYPES.has(data.actionType)) {
    return <FichesCellContent info={info} action={data} cellId={cellId} />;
  }

  return <EmptyCell cellId={cellId} />;
};
