import {
  closestCenter,
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type Announcements,
  type DragEndEvent,
  type UniqueIdentifier,
} from '@dnd-kit/core';
import {
  horizontalListSortingStrategy,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import type { RowData } from '@tanstack/react-table';
import { useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { GripIcon } from '../../icons/GripIcon';
import { usePortalContainer } from '../ThemeScope/PortalContainerContext';
import styles from './DataGrid.module.css';
import { GridHeaderCell, type GridHeaderCellProps, type GridHeaderReorder } from './GridHeaderCell';
import type { DataGridLabels } from './labels';

/** A column that can move: a visible, unpinned one. */
export interface ReorderableColumn {
  id: string;
  /** The column's name in the announcements and on the copy that follows a drag. */
  name: string;
}

export type GridColumnReorderLabels = Pick<
  DataGridLabels,
  | 'moveColumnInstructions'
  | 'columnPickedUp'
  | 'columnMovedOver'
  | 'columnDropped'
  | 'columnMoveCancelled'
>;

export interface GridColumnReorderProps {
  /** The columns that can move, in the order they show. */
  columns: readonly ReorderableColumn[];
  /** Moves a column to the place of another; called on a drop over another column. */
  onMove: (columnId: string, overColumnId: string) => void;
  /**
   * Called after the commit that moved a column whose grip (or cell) held focus through the drop,
   * with that element, which has focus again: the grid holds the cell it is in now.
   */
  onDropFocus: (focused: HTMLElement) => void;
  labels: GridColumnReorderLabels;
  /** The header cells, the reorderable ones rendered as `ReorderableHeaderCell`. */
  children: ReactNode;
}

/**
 * Lets the user move the header row's unpinned columns among themselves, with the pointer (a drag
 * of at least 4px from a grip) or the keyboard (Space on a grip, the arrow keys, Space to drop,
 * Escape to cancel). Every step is announced through dnd-kit's live region, and a copy of the
 * header follows a drag; both go into the theme scope's portal host. Renders no element of its
 * own, so it can wrap cells inside the header row.
 */
export function GridColumnReorder({
  columns,
  onMove,
  onDropFocus,
  labels,
  children,
}: GridColumnReorderProps) {
  const contextId = useId();
  const portalContainer = usePortalContainer();
  // Outside a theme scope, or before the scope's host attaches, the page's body. Read only on the
  // client: dnd-kit renders its announcements after mounting, and the copy only during a drag.
  const portalTarget = portalContainer ?? globalThis.document?.body;
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const [activeColumnId, setActiveColumnId] = useState<string | null>(null);
  // The column place last announced, so that the place a column is picked up from, which dnd-kit
  // reports as the first place it is over, is not announced as a move.
  const announcedOverIdRef = useRef<UniqueIdentifier | null>(null);
  // What held focus in a column just dropped elsewhere (its grip, as a rule), until the commit
  // that moves the column: moving the cell can take focus from it, and the grid still holds the
  // column's old index. A drop always renders this component again, as it clears the column.
  const droppedFocusRef = useRef<HTMLElement | null>(null);

  // A layout effect of this component runs before the grid's own, so the grid finds focus where
  // it was rather than lost, and the cell it holds is already the moved column's.
  useLayoutEffect(() => {
    const focused = droppedFocusRef.current;
    if (focused === null) return;
    droppedFocusRef.current = null;
    if (!focused.isConnected) return;
    if (document.activeElement !== focused) focused.focus();
    onDropFocus(focused);
  });

  const positionOf = (columnId: UniqueIdentifier) =>
    columns.findIndex((column) => column.id === columnId) + 1;
  const nameOf = (columnId: UniqueIdentifier) =>
    columns.find((column) => column.id === columnId)?.name ?? String(columnId);
  const columnCount = columns.length;
  const announcements: Announcements = {
    onDragStart: ({ active }) => {
      announcedOverIdRef.current = active.id;
      return labels.columnPickedUp(nameOf(active.id), positionOf(active.id), columnCount);
    },
    onDragOver: ({ active, over }) => {
      if (over === null || over.id === announcedOverIdRef.current) return undefined;
      announcedOverIdRef.current = over.id;
      return labels.columnMovedOver(nameOf(active.id), positionOf(over.id), columnCount);
    },
    onDragEnd: ({ active, over }) =>
      over === null
        ? labels.columnMoveCancelled(nameOf(active.id), positionOf(active.id), columnCount)
        : labels.columnDropped(nameOf(active.id), positionOf(over.id), columnCount),
    onDragCancel: ({ active }) =>
      labels.columnMoveCancelled(nameOf(active.id), positionOf(active.id), columnCount),
  };

  const handleDragEnd = ({ active, over, activatorEvent }: DragEndEvent) => {
    setActiveColumnId(null);
    if (over === null || over.id === active.id) return;
    // The grip that started the drag, when it still has focus: after a key press on it, or a
    // pointer press in a browser that focuses the buttons it presses.
    const focused = document.activeElement;
    const pressed = activatorEvent?.target;
    if (focused instanceof HTMLElement && pressed instanceof Node && focused.contains(pressed)) {
      droppedFocusRef.current = focused;
    }
    onMove(String(active.id), String(over.id));
  };

  return (
    <DndContext
      id={contextId}
      sensors={sensors}
      collisionDetection={closestCenter}
      accessibility={{
        announcements,
        screenReaderInstructions: { draggable: labels.moveColumnInstructions },
        container: portalTarget,
      }}
      onDragStart={({ active }) => setActiveColumnId(String(active.id))}
      onDragEnd={handleDragEnd}
      onDragCancel={() => setActiveColumnId(null)}
    >
      <SortableContext
        items={columns.map((column) => column.id)}
        strategy={horizontalListSortingStrategy}
      >
        {children}
      </SortableContext>
      {activeColumnId !== null && portalTarget !== undefined
        ? createPortal(
            <DragOverlay dropAnimation={null}>
              <div className={styles.columnDragCopy} aria-hidden="true">
                <GripIcon />
                {nameOf(activeColumnId)}
              </div>
            </DragOverlay>,
            portalTarget,
          )
        : null}
    </DndContext>
  );
}

/**
 * A header cell that moves: dnd-kit measures and slides the cell, and the grip before its label
 * picks it up. The grip is a native button, so the grid's control tab order owns it: dnd-kit's
 * `role` and `tabIndex` are left off, and its role description too, which would replace "button"
 * with an English word no label covers.
 */
export function ReorderableHeaderCell<Row extends RowData>({
  gripLabel,
  ...cellProps
}: Omit<GridHeaderCellProps<Row>, 'reorder'> & { gripLabel: string }) {
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    isDragging,
    isSorting,
  } = useSortable({ id: cellProps.header.column.id, transition: null });
  const {
    role: _role,
    tabIndex: _tabIndex,
    'aria-roledescription': _roleDescription,
    ...gripAttributes
  } = attributes;
  const reorder: GridHeaderReorder = {
    cellRef: setNodeRef,
    style: transform ? { transform: CSS.Translate.toString(transform) } : undefined,
    dragging: isDragging,
    sorting: isSorting,
    grip: (
      <button
        type="button"
        ref={setActivatorNodeRef}
        className={styles.grip}
        aria-label={gripLabel}
        {...gripAttributes}
        {...listeners}
        onKeyDown={(event) => {
          // dnd-kit hears a picked-up column's keys on the document, after the cell has had
          // them; claimed here, Escape cancels the move instead of leaving the cell as well.
          if (isDragging && event.key === 'Escape') event.preventDefault();
          listeners?.onKeyDown?.(event);
        }}
      >
        <GripIcon />
      </button>
    ),
  };
  return <GridHeaderCell {...cellProps} reorder={reorder} />;
}
