import { appLabels } from '@/app/labels/catalog';
import {
  Announcements,
  closestCenter,
  DndContext,
  DragEndEvent,
  KeyboardSensor,
  Modifier,
  PointerSensor,
  UniqueIdentifier,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { ReactNode, useId, useRef } from 'react';

const restrictToVerticalAxis: Modifier = ({ transform }) => ({
  ...transform,
  x: 0,
});

type Props = {
  sousActionIds: number[];
  onReorder: (sousActionIds: number[]) => void;
  isDisabled?: boolean;
  children: ReactNode;
};

export const SousActionsSortable = ({
  sousActionIds,
  onReorder,
  isDisabled,
  children,
}: Props) => {
  const contextId = useId();
  const isFirstDragOver = useRef(false);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  const getPosition = (id: UniqueIdentifier) => ({
    position: sousActionIds.indexOf(Number(id)) + 1,
    total: sousActionIds.length,
  });

  const announcements: Announcements = {
    onDragStart: ({ active }) => {
      isFirstDragOver.current = true;
      return appLabels.sousActionDeplacementDebut(getPosition(active.id));
    },
    onDragOver: ({ over }) => {
      // dnd-kit émet un premier survol dès la saisie : l'annoncer effacerait
      // l'annonce de la saisie
      if (isFirstDragOver.current) {
        isFirstDragOver.current = false;
        return;
      }
      return over
        ? appLabels.sousActionDeplacementEnCours(getPosition(over.id))
        : undefined;
    },
    onDragEnd: ({ over }) =>
      over
        ? appLabels.sousActionDeplacementFin(getPosition(over.id))
        : undefined,
    onDragCancel: () => appLabels.sousActionDeplacementAnnule,
  };

  const handleDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) {
      return;
    }
    onReorder(
      arrayMove(
        sousActionIds,
        sousActionIds.indexOf(Number(active.id)),
        sousActionIds.indexOf(Number(over.id))
      )
    );
  };

  return (
    <DndContext
      id={contextId}
      sensors={sensors}
      collisionDetection={closestCenter}
      modifiers={[restrictToVerticalAxis]}
      accessibility={{
        announcements,
        screenReaderInstructions: {
          draggable: appLabels.sousActionDeplacementConsigne,
        },
      }}
      onDragEnd={handleDragEnd}
    >
      <SortableContext
        items={sousActionIds}
        strategy={verticalListSortingStrategy}
        disabled={isDisabled}
      >
        {children}
      </SortableContext>
    </DndContext>
  );
};
