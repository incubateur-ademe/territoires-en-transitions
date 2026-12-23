import { appLabels } from '@/app/labels/catalog';
import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { cn, Icon, TableCell, TableRow } from '@tet/ui';
import { createContext, ReactNode, useContext } from 'react';

const PoigneeContext = createContext<ReactNode>(null);

type Props = {
  sousActionId: number;
  children: ReactNode;
};

export const SousActionSortableRow = ({ sousActionId, children }: Props) => {
  const {
    attributes,
    listeners,
    setActivatorNodeRef,
    setNodeRef,
    transform,
    transition,
    isDragging,
    items,
  } = useSortable({ id: sousActionId });

  const poignee = items.length > 1 && (
    <button
      ref={setActivatorNodeRef}
      type="button"
      aria-label={appLabels.sousActionDeplacer}
      title={appLabels.sousActionDeplacer}
      className="flex cursor-grab touch-none text-grey-6 hover:text-primary-9 active:cursor-grabbing"
      data-test="plans.sous-actions.deplacer"
      {...attributes}
      {...listeners}
    >
      <Icon icon="draggable" size="sm" />
    </button>
  );

  return (
    <PoigneeContext.Provider value={poignee}>
      <TableRow
        ref={setNodeRef}
        style={{ transform: CSS.Translate.toString(transform), transition }}
        className={cn('text-sm', { 'relative z-10 shadow-md': isDragging })}
      >
        {children}
      </TableRow>
    </PoigneeContext.Provider>
  );
};

export const SousActionPoigneeCell = () => (
  <TableCell className="px-2 align-top">{useContext(PoigneeContext)}</TableCell>
);
