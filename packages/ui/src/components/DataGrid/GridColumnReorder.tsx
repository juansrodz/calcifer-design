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
  type Modifier,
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

/** Where an element's box starts in the viewport, in CSS pixels. */
export interface ViewportOffset {
  left: number;
  top: number;
}

/* eslint-disable id-length -- dnd-kit's transform names its coordinates "x" and "y" */
/** A column moves along the header row only: the drag's vertical movement is dropped. */
export const lockToHorizontalAxis: Modifier = ({ transform }) => ({ ...transform, y: 0 });

/**
 * dnd-kit places the copy that follows a drag with `position: fixed` at viewport coordinates. A
 * transformed ancestor (a theme scope embedded in a host's frame, say) is the containing block of a
 * fixed element, so the copy would land that block's offset away from the pointer: this takes the
 * offset back off.
 */
export function subtractContainingBlockOffset(offset: ViewportOffset): Modifier {
  return ({ transform }) => ({
    ...transform,
    x: transform.x - offset.left,
    y: transform.y - offset.top,
  });
}
/* eslint-enable id-length */

/**
 * Where a fixed element placed at the viewport's origin from inside `container` actually lands:
 * zero in a plain page, the containing block's offset under a transformed ancestor. Measured with a
 * hidden probe that leaves at once.
 */
export function containingBlockOffsetOf(container: HTMLElement): ViewportOffset {
  const probe = container.ownerDocument.createElement('div');
  probe.setAttribute('aria-hidden', 'true');
  Object.assign(probe.style, {
    position: 'fixed',
    top: '0px',
    left: '0px',
    visibility: 'hidden',
    pointerEvents: 'none',
  });
  container.append(probe);
  const { left, top } = probe.getBoundingClientRect();
  probe.remove();
  return { left, top };
}

const noOffset: ViewportOffset = { left: 0, top: 0 };
const horizontalModifiers = [lockToHorizontalAxis];

/** A column's name with its place among the columns that can move, counted from 1. */
interface PickedUpColumn extends ReorderableColumn {
  position: number;
  count: number;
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
  // The picked-up column, for the copy that follows the drag, and where the copy's containing
  // block starts, measured as the drag starts.
  const [activeColumn, setActiveColumn] = useState<ReorderableColumn | null>(null);
  const [overlayOffset, setOverlayOffset] = useState<ViewportOffset>(noOffset);
  // The column place last announced, so that the place a column is picked up from, which dnd-kit
  // reports as the first place it is over, is not announced as a move.
  const announcedOverIdRef = useRef<UniqueIdentifier | null>(null);
  // The picked-up column's name and place as of the pick-up, for announcing it should it leave
  // the columns mid-drag (hidden, or the columns changed).
  const pickedUpRef = useRef<PickedUpColumn | null>(null);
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

  /**
   * A column's name and place among the columns that show now; for the picked-up column once it
   * has gone from them, its own as of the pick-up; `null` for any other column that has gone.
   */
  const placeOf = (columnId: UniqueIdentifier): PickedUpColumn | null => {
    const index = columns.findIndex((column) => column.id === columnId);
    const column = columns[index];
    if (column !== undefined) {
      return { ...column, position: index + 1, count: columns.length };
    }
    const pickedUp = pickedUpRef.current;
    return pickedUp?.id === columnId ? pickedUp : null;
  };
  const announcements: Announcements = {
    onDragStart: ({ active }) => {
      announcedOverIdRef.current = active.id;
      const picked = placeOf(active.id);
      pickedUpRef.current = picked;
      return picked ? labels.columnPickedUp(picked.name, picked.position, picked.count) : undefined;
    },
    onDragOver: ({ active, over }) => {
      if (over === null || over.id === announcedOverIdRef.current) return undefined;
      announcedOverIdRef.current = over.id;
      const picked = placeOf(active.id);
      const target = placeOf(over.id);
      if (picked === null || target === null) return undefined;
      return labels.columnMovedOver(picked.name, target.position, target.count);
    },
    onDragEnd: ({ active, over }) => {
      const picked = placeOf(active.id);
      const target = over === null ? null : placeOf(over.id);
      if (picked === null) return undefined;
      return target === null
        ? labels.columnMoveCancelled(picked.name, picked.position, picked.count)
        : labels.columnDropped(picked.name, target.position, target.count);
    },
    onDragCancel: ({ active }) => {
      const picked = placeOf(active.id);
      return picked
        ? labels.columnMoveCancelled(picked.name, picked.position, picked.count)
        : undefined;
    },
  };

  const handleDragEnd = ({ active, over, activatorEvent }: DragEndEvent) => {
    setActiveColumn(null);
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
      modifiers={horizontalModifiers}
      onDragStart={({ active }) => {
        setActiveColumn(columns.find((column) => column.id === active.id) ?? null);
        setOverlayOffset(
          portalTarget === undefined ? noOffset : containingBlockOffsetOf(portalTarget),
        );
      }}
      onDragEnd={handleDragEnd}
      onDragCancel={() => setActiveColumn(null)}
    >
      <SortableContext
        items={columns.map((column) => column.id)}
        strategy={horizontalListSortingStrategy}
      >
        {children}
      </SortableContext>
      {activeColumn !== null && portalTarget !== undefined
        ? createPortal(
            <DragOverlay
              dropAnimation={null}
              modifiers={[subtractContainingBlockOffset(overlayOffset)]}
            >
              <div className={styles.columnDragCopy} aria-hidden="true">
                <GripIcon />
                {activeColumn.name}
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
  ...headerProps
}: Omit<GridHeaderCellProps<Row>, 'reorder'> & { gripLabel: string }) {
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    isDragging,
    isSorting,
  } = useSortable({ id: headerProps.header.column.id, transition: null });
  const {
    role: _role,
    tabIndex: _tabIndex,
    // Untranslated English ("sortable") no label covers, which would replace "button" (R10).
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
      >
        <GripIcon />
      </button>
    ),
  };
  const { onKeyDown: handleCellKeyDown } = headerProps.cellProps;
  return (
    <GridHeaderCell
      {...headerProps}
      cellProps={{
        ...headerProps.cellProps,
        onKeyDown: (event) => {
          // dnd-kit hears a picked-up column's keys on the document, after the cell has had them.
          // Claimed first, from any of the cell's controls, Escape cancels the move and does not
          // also leave the cell.
          if (isSorting && event.key === 'Escape') event.preventDefault();
          handleCellKeyDown(event);
        },
      }}
      reorder={reorder}
    />
  );
}
