import type { ColumnPinningState, RowData } from '@tanstack/react-table';
import { useMemo, useRef, useState } from 'react';
import type { DataGridColumnDef } from './columns';
import {
  isSameColumnLayout,
  moveColumnOver,
  normaliseColumnLayout,
  pinnedColumnIdsOf,
} from './columnLayout';
import { columnsById } from './query';
import type { DataGridColumnLayout } from './types';
import { useLatest } from './useLatest';

export interface UseColumnLayoutOptions<Row extends RowData> {
  columns: readonly DataGridColumnDef<Row, unknown>[];
  /** Read once, on mount. */
  initialColumnLayout?: Partial<DataGridColumnLayout>;
  onColumnLayoutChange?: (layout: DataGridColumnLayout) => void;
  /** A setter changed the layout, a change in progress included; `replaceLayout` does not count. */
  onUserChange?: () => void;
}

/** The slices of TanStack's state the layout feeds. */
export interface ColumnLayoutTableState {
  columnOrder: string[];
  columnVisibility: Record<string, boolean>;
  /** Derived from the column definitions, never from the user. */
  columnPinning: ColumnPinningState;
  columnSizing: Record<string, number>;
}

export interface ColumnLayout {
  layout: DataGridColumnLayout;
  tableState: ColumnLayoutTableState;
  /**
   * Sets a column's width, clamped to its bounds; `null` removes the user's width. A change in
   * progress, such as a pointer move, passes `report: false` and the one that ends it reports.
   */
  setWidth: (columnId: string, width: number | null, options?: { report: boolean }) => void;
  /** Moves a column to the place of another in the order; hidden columns keep their slots. */
  moveColumn: (columnId: string, overColumnId: string) => void;
  /** Hides or shows the columns; a column that cannot be hidden stays shown. */
  setHidden: (columnIds: string[], hidden: boolean) => void;
  /** Puts a whole layout in place, as saved settings do; it reports like a setter. */
  replaceLayout: (layout: Partial<DataGridColumnLayout>) => void;
}

/**
 * The user's column layout and the TanStack state it feeds. The layout is the grid's own, started
 * from `initialColumnLayout`, and normalised against `columns` on every render, so it holds only
 * what can apply. A setter reports the new layout through `onColumnLayoutChange` in the same event,
 * unless it changes nothing from the layout last reported (the initial one, at first).
 *
 * The setters build on each other: one called after another in the same event starts from the
 * layout the earlier one made, not from the one this render shows.
 */
export function useColumnLayout<Row extends RowData>({
  columns,
  initialColumnLayout,
  onColumnLayoutChange,
  onUserChange,
}: UseColumnLayoutOptions<Row>): ColumnLayout {
  const [heldLayout, setHeldLayout] = useState(() =>
    normaliseColumnLayout(initialColumnLayout, columns),
  );
  const layout = useMemo(() => normaliseColumnLayout(heldLayout, columns), [heldLayout, columns]);
  // What the next setter builds on: the layout as of the last commit, then within an event each
  // setter's result.
  const latestLayoutRef = useLatest(layout);
  // The layout `onColumnLayoutChange` last heard of, which a change in progress does not move: the
  // end of a pointer drag reports although the layout already holds the width.
  const reportedLayoutRef = useRef(layout);
  // The setters are handed out and may be held past a render (a drag handler bound once), so what
  // they call and normalise against is read at the time, not closed over.
  const columnsRef = useLatest(columns);
  const onColumnLayoutChangeRef = useLatest(onColumnLayoutChange);
  const onUserChangeRef = useLatest(onUserChange);

  const update = (change: Partial<DataGridColumnLayout>, report: boolean, byUser = true) => {
    const latestLayout = latestLayoutRef.current;
    const nextLayout = normaliseColumnLayout({ ...latestLayout, ...change }, columnsRef.current);
    if (!isSameColumnLayout(nextLayout, latestLayout)) {
      latestLayoutRef.current = nextLayout;
      setHeldLayout(nextLayout);
      if (byUser) onUserChangeRef.current?.();
    }
    if (report && !isSameColumnLayout(nextLayout, reportedLayoutRef.current)) {
      reportedLayoutRef.current = nextLayout;
      onColumnLayoutChangeRef.current?.(nextLayout);
    }
  };

  const tableState = useMemo<ColumnLayoutTableState>(() => {
    const definitionsById = columnsById(columns);
    return {
      columnOrder: layout.order,
      columnVisibility: Object.fromEntries(layout.hidden.map((columnId) => [columnId, false])),
      columnPinning: {
        start: pinnedColumnIdsOf(definitionsById, 'start'),
        end: pinnedColumnIdsOf(definitionsById, 'end'),
      },
      columnSizing: layout.widths,
    };
  }, [layout, columns]);

  return {
    layout,
    tableState,
    setWidth: (columnId, width, options) => {
      const { [columnId]: _replaced, ...otherWidths } = latestLayoutRef.current.widths;
      update(
        { widths: width === null ? otherWidths : { ...otherWidths, [columnId]: width } },
        options?.report !== false,
      );
    },
    moveColumn: (columnId, overColumnId) => {
      update(
        { order: moveColumnOver(latestLayoutRef.current.order, columnId, overColumnId) },
        true,
      );
    },
    setHidden: (columnIds, hidden) => {
      const hiddenIds = new Set(latestLayoutRef.current.hidden);
      for (const columnId of columnIds) {
        if (hidden) hiddenIds.add(columnId);
        else hiddenIds.delete(columnId);
      }
      update({ hidden: [...hiddenIds] }, true);
    },
    replaceLayout: (nextLayout) => {
      update({ order: [], widths: {}, hidden: [], ...nextLayout }, true, false);
    },
  };
}
