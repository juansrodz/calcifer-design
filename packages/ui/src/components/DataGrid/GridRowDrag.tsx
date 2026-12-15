import {
  DndContext,
  DragOverlay,
  KeyboardCode,
  KeyboardSensor,
  MeasuringStrategy,
  PointerSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type Announcements,
  type DraggableAttributes,
  type DraggableSyntheticListeners,
  type DragEndEvent,
  type DragOverEvent,
  type ClientRect,
  type DragStartEvent,
  type KeyboardCodes,
  type MeasuringConfiguration,
  type Modifier,
  type UniqueIdentifier,
} from '@dnd-kit/core';
import type { RowData } from '@tanstack/react-table';
import {
  createContext,
  useCallback,
  useContext,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import { GripIcon } from '../../icons/GripIcon';
import { usePortalContainer } from '../ThemeScope/PortalContainerContext';
import styles from './DataGrid.module.css';
import {
  containingBlockOffsetOf,
  subtractContainingBlockOffset,
  type ViewportOffset,
} from './GridColumnReorder';
import { isRightToLeft } from './direction';
import { GridRow, type GridRowProps } from './GridRow';
import type { DataGridLabels } from './labels';
import { draggedRowIdsOf, rowCollisionDetectionWithin, rowKeyboardCoordinates } from './rowDrag';

/** A shown row, as the grid's row model holds it. */
export interface DragRow<Row> {
  id: string;
  original: Row;
}

export type GridRowDragLabels = Pick<
  DataGridLabels,
  | 'moveRowInstructions'
  | 'draggedRows'
  | 'rowsPickedUp'
  | 'rowDropTarget'
  | 'rowNoDropTarget'
  | 'rowsDropped'
  | 'rowMoveCancelled'
>;

export interface GridRowDragProps<Row extends RowData> {
  /** The shown rows, in the order shown. */
  rows: readonly DragRow<Row>[];
  /** A row's name in the announcements and on the label that follows a drag. */
  rowLabelOf: (row: DragRow<Row>) => string;
  selectedIds: ReadonlySet<string>;
  canDropOnRow?: (target: Row, dragged: Row[]) => boolean;
  onRowDrop: (target: Row, dragged: Row[]) => void;
  /** The row whose grip carries a drag, as the drag starts, and `null` as it ends. */
  onDragRowChange: (rowId: string | null) => void;
  labels: GridRowDragLabels;
  /** The part of the body the user can see, below the header band, or `null` before layout. */
  visibleBodyOf: () => ClientRect | null;
  /** The body rows, the draggable ones rendered as `DraggableGridRow`. */
  children: ReactNode;
}

/** The rows a drag carries, as of the pick-up. */
interface PickedUpRows<Row> {
  rowId: string;
  /** The grabbed row's label. */
  label: string;
  ids: ReadonlySet<string>;
  rows: Row[];
}

interface RowDragState {
  draggedIds: ReadonlySet<string>;
  /** The row the drag is over, when it takes the dragged rows. */
  dropTargetId: string | null;
}

const noRowIds: ReadonlySet<string> = new Set();
const RowDragStateContext = createContext<RowDragState>({
  draggedIds: noRowIds,
  dropTargetId: null,
});

// Rows the virtualiser renders mid-drag become targets as soon as they are measured.
const rowMeasuring: MeasuringConfiguration = {
  droppable: { strategy: MeasuringStrategy.Always },
};

const noOffset: ViewportOffset = { left: 0, top: 0 };

/** Where the label sits beside the grabbed row: its sideways shift, and the row's direction. */
interface LabelPlacement {
  shift: number;
  direction: 'ltr' | 'rtl';
}

const rowStartPlacement: LabelPlacement = { shift: 0, direction: 'ltr' };

/**
 * Lines the label's start up with the grip's, which stays in view when the row is scrolled sideways
 * and is where the pointer took hold.
 */
function labelPlacementOf(activatorEvent: Event): LabelPlacement {
  const grip =
    activatorEvent.target instanceof Element ? activatorEvent.target.closest('button') : null;
  const row = grip?.closest('tr');
  if (grip == null || row == null) return rowStartPlacement;
  const gripRect = grip.getBoundingClientRect();
  const rowRect = row.getBoundingClientRect();
  return isRightToLeft(grip)
    ? { shift: gripRect.right - rowRect.right, direction: 'rtl' }
    : { shift: gripRect.left - rowRect.left, direction: 'ltr' };
}

/* eslint-disable id-length -- dnd-kit's coordinates are named "x" and "y" */
function shiftSideways(shift: number): Modifier {
  return ({ transform }) => ({ ...transform, x: transform.x + shift });
}
/* eslint-enable id-length */

// dnd-kit drops on Tab as well; the instructions name only Space, so Tab cancels like Escape.
const rowKeyboardCodes: KeyboardCodes = {
  start: [KeyboardCode.Space, KeyboardCode.Enter],
  cancel: [KeyboardCode.Esc, KeyboardCode.Tab],
  end: [KeyboardCode.Space, KeyboardCode.Enter],
};

/**
 * Lets the user drop rows onto another row, with the pointer (a drag of at least 4px from a grip)
 * or the keyboard (Space on a grip, the up and down arrow keys, Space to drop, Escape to cancel).
 * A grabbed row that is selected carries the whole selection. Every step is announced through
 * dnd-kit's live region, and a label follows a drag; both go into the theme scope's portal host.
 * Renders no element of its own, so it can wrap the rows inside the body.
 */
export function GridRowDrag<Row extends RowData>({
  rows,
  rowLabelOf,
  selectedIds,
  canDropOnRow,
  onRowDrop,
  onDragRowChange,
  labels,
  visibleBodyOf,
  children,
}: GridRowDragProps<Row>) {
  const contextId = useId();
  const portalContainer = usePortalContainer();
  // Outside a theme scope, or before the scope's host attaches, the page's body.
  const portalTarget = portalContainer ?? globalThis.document?.body;
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: rowKeyboardCoordinates,
      keyboardCodes: rowKeyboardCodes,
    }),
  );
  const [pickedUp, setPickedUp] = useState<PickedUpRows<Row> | null>(null);
  const [dropTargetId, setDropTargetId] = useState<string | null>(null);
  const [overlayOffset, setOverlayOffset] = useState<ViewportOffset>(noOffset);
  const [labelPlacement, setLabelPlacement] = useState<LabelPlacement>(rowStartPlacement);
  // Read by the announcements, which dnd-kit calls after the handlers in the same update.
  const pickedUpRef = useRef<PickedUpRows<Row> | null>(null);
  // The row last announced, so the row a drag starts over, its own, is not announced.
  const announcedOverIdRef = useRef<UniqueIdentifier | null>(null);
  // Whether each row takes the dragged rows, asked once per row per drag.
  const verdictsRef = useRef(new Map<string, boolean>());
  // How the last drag ended, worked out by its handler for the announcement that follows.
  const endingRef = useRef<string | undefined>(undefined);
  const rowsById = useMemo(() => new Map(rows.map((row) => [row.id, row])), [rows]);
  const collisionDetection = useMemo(
    () => rowCollisionDetectionWithin(visibleBodyOf),
    [visibleBodyOf],
  );

  /** A dragged row never takes the drop, and `canDropOnRow` is not asked about it. */
  const dropAllowedOn = (targetId: string): boolean => {
    const picked = pickedUpRef.current;
    const target = rowsById.get(targetId);
    if (picked === null || target === undefined || picked.ids.has(targetId)) return false;
    const known = verdictsRef.current.get(targetId);
    if (known !== undefined) return known;
    const allowed = canDropOnRow?.(target.original, picked.rows) ?? true;
    verdictsRef.current.set(targetId, allowed);
    return allowed;
  };

  const draggedText = (picked: PickedUpRows<Row>) =>
    labels.draggedRows(picked.label, picked.rows.length);

  const takeEnding = () => {
    const ending = endingRef.current;
    endingRef.current = undefined;
    return ending;
  };

  const announcements: Announcements = {
    onDragStart: ({ active }) => {
      const picked = pickedUpRef.current;
      return picked?.rowId === String(active.id)
        ? labels.rowsPickedUp(draggedText(picked))
        : undefined;
    },
    onDragOver: ({ over }) => {
      if (over === null || over.id === announcedOverIdRef.current) return undefined;
      announcedOverIdRef.current = over.id;
      const target = rowsById.get(String(over.id));
      if (target === undefined) return undefined;
      const targetLabel = rowLabelOf(target);
      return dropAllowedOn(target.id)
        ? labels.rowDropTarget(targetLabel)
        : labels.rowNoDropTarget(targetLabel);
    },
    onDragEnd: takeEnding,
    onDragCancel: takeEnding,
  };

  const handleDragStart = ({ active, activatorEvent }: DragStartEvent) => {
    const rowId = String(active.id);
    const grabbed = rowsById.get(rowId);
    if (grabbed === undefined) return;
    const draggedIds = draggedRowIdsOf(
      rowId,
      selectedIds,
      rows.map((row) => row.id),
    );
    const picked: PickedUpRows<Row> = {
      rowId,
      label: rowLabelOf(grabbed),
      ids: new Set(draggedIds),
      rows: draggedIds.flatMap((draggedId) => {
        const draggedRow = rowsById.get(draggedId);
        return draggedRow === undefined ? [] : [draggedRow.original];
      }),
    };
    pickedUpRef.current = picked;
    announcedOverIdRef.current = active.id;
    verdictsRef.current = new Map();
    setPickedUp(picked);
    setDropTargetId(null);
    setOverlayOffset(portalTarget === undefined ? noOffset : containingBlockOffsetOf(portalTarget));
    setLabelPlacement(labelPlacementOf(activatorEvent));
    onDragRowChange(rowId);
  };

  const handleDragOver = ({ over }: DragOverEvent) => {
    const overId = over === null ? null : String(over.id);
    setDropTargetId(overId !== null && dropAllowedOn(overId) ? overId : null);
  };

  const finishDrag = (ending: string | undefined) => {
    endingRef.current = ending;
    pickedUpRef.current = null;
    verdictsRef.current = new Map();
    setPickedUp(null);
    setDropTargetId(null);
    onDragRowChange(null);
  };

  const handleDragCancel = () => {
    const picked = pickedUpRef.current;
    finishDrag(picked === null ? undefined : labels.rowMoveCancelled(draggedText(picked)));
  };

  const handleDragEnd = ({ over }: DragEndEvent) => {
    const picked = pickedUpRef.current;
    if (picked === null) {
      finishDrag(undefined);
      return;
    }
    const target = over === null ? undefined : rowsById.get(String(over.id));
    // A drag whose grabbed row the app has since taken away drops nothing.
    if (target === undefined || !rowsById.has(picked.rowId) || !dropAllowedOn(target.id)) {
      finishDrag(labels.rowMoveCancelled(draggedText(picked)));
      return;
    }
    // The dragged rows as the app holds them now, less any it has taken away.
    const dragged = [...picked.ids].flatMap((draggedId) => {
      const draggedRow = rowsById.get(draggedId);
      return draggedRow === undefined ? [] : [draggedRow.original];
    });
    finishDrag(labels.rowsDropped(draggedText(picked), rowLabelOf(target)));
    onRowDrop(target.original, dragged);
  };

  const dragState = useMemo<RowDragState>(
    () => ({ draggedIds: pickedUp?.ids ?? noRowIds, dropTargetId }),
    [pickedUp, dropTargetId],
  );
  const draggedCount = pickedUp?.rows.length ?? 0;

  return (
    <DndContext
      id={contextId}
      sensors={sensors}
      collisionDetection={collisionDetection}
      measuring={rowMeasuring}
      accessibility={{
        announcements,
        screenReaderInstructions: { draggable: labels.moveRowInstructions },
        container: portalTarget,
      }}
      onDragStart={handleDragStart}
      onDragOver={handleDragOver}
      onDragEnd={handleDragEnd}
      onDragCancel={handleDragCancel}
    >
      <RowDragStateContext.Provider value={dragState}>{children}</RowDragStateContext.Provider>
      {pickedUp !== null && portalTarget !== undefined
        ? createPortal(
            <DragOverlay
              dropAnimation={null}
              modifiers={[
                shiftSideways(labelPlacement.shift),
                subtractContainingBlockOffset(overlayOffset),
              ]}
              // The label sits at the row's start, which is its right end in a right-to-left page.
              style={{ direction: labelPlacement.direction }}
            >
              <div className={styles.rowDragCopy} aria-hidden="true">
                <GripIcon />
                <span className={styles.rowDragLabel}>{pickedUp.label}</span>
                {draggedCount > 1 ? (
                  <span className={styles.rowDragCount}>{draggedCount}</span>
                ) : null}
              </div>
            </DragOverlay>,
            portalTarget,
          )
        : null}
    </DndContext>
  );
}

export interface RowDragItem {
  /** For the row's `<tr>`: the drop target, and the node a drag measures. */
  rowRef: (element: HTMLTableRowElement | null) => void;
  gripRef: (element: HTMLElement | null) => void;
  gripListeners: DraggableSyntheticListeners;
  /** dnd-kit's grip attributes, less its `role`, `tabIndex` and role description. */
  gripAttributes: Omit<DraggableAttributes, 'role' | 'tabIndex' | 'aria-roledescription'>;
  /** A drag is on, from any row. */
  dragging: boolean;
  /** This row is among the rows the drag carries. */
  dragged: boolean;
  /** The drag is over this row, and the row takes the dragged rows. */
  dropTarget: boolean;
}

/** A body row's part in a drag: it is dropped onto, and its grip picks it up. */
export function useRowDragItem(rowId: string): RowDragItem {
  const { setNodeRef: setDroppableRef } = useDroppable({ id: rowId });
  const {
    setNodeRef: setDraggableRef,
    setActivatorNodeRef,
    listeners,
    attributes,
    active,
  } = useDraggable({ id: rowId });
  const { draggedIds, dropTargetId } = useContext(RowDragStateContext);
  const rowRef = useCallback(
    (element: HTMLTableRowElement | null) => {
      setDroppableRef(element);
      setDraggableRef(element);
    },
    [setDroppableRef, setDraggableRef],
  );
  // The grip is a native button the grid's control tab order owns, and dnd-kit's role
  // description is untranslated English that would replace "button".
  const {
    role: _role,
    tabIndex: _tabIndex,
    'aria-roledescription': _roleDescription,
    ...gripAttributes
  } = attributes;
  return {
    rowRef,
    gripRef: setActivatorNodeRef,
    gripListeners: listeners,
    gripAttributes,
    dragging: active !== null,
    dragged: draggedIds.has(rowId),
    dropTarget: dropTargetId === rowId,
  };
}

/** A body row that drags: its grip cell picks it up, and the row takes drops. */
export function DraggableGridRow<Row extends RowData>({
  gripLabel,
  measureRef,
  ...rowProps
}: Omit<GridRowProps<Row>, 'drag'> & { gripLabel: string }) {
  const {
    rowRef: dragRowRef,
    gripRef,
    gripListeners,
    gripAttributes,
    dragging,
    dragged,
    dropTarget,
  } = useRowDragItem(rowProps.row.id);
  // The virtualiser measures the same row the drag does.
  const rowRef = useCallback(
    (element: HTMLTableRowElement | null) => {
      measureRef(element);
      dragRowRef(element);
    },
    [measureRef, dragRowRef],
  );
  return (
    <GridRow
      {...rowProps}
      measureRef={measureRef}
      drag={{
        rowRef,
        dragged,
        dropTarget,
        grip: (
          <button
            type="button"
            ref={gripRef}
            className={styles.dragGrip}
            aria-label={gripLabel}
            tabIndex={-1}
            {...gripAttributes}
            {...gripListeners}
          >
            <GripIcon />
          </button>
        ),
        onGripCellKeyDown: (event: KeyboardEvent<HTMLElement>) => {
          if (!dragging) return;
          // dnd-kit hears a drag's keys on the document, after the cell has had them. Claimed
          // first, Escape cancels the drag and does not also leave the cell.
          if (event.key === 'Escape') event.preventDefault();
          // dnd-kit starts listening a task after the pick-up; an arrow key before then must not
          // scroll the body under the label.
          if (event.key === 'ArrowDown' || event.key === 'ArrowUp') event.preventDefault();
        },
      }}
    />
  );
}
