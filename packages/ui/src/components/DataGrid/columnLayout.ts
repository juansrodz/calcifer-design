import type { Column, RowData } from '@tanstack/react-table';
import type { CSSProperties } from 'react';
import type { DataGridColumnDef, DataGridFeatures } from './columns';
import { columnIdOf } from './query';
import type { DataGridColumnLayout } from './types';

/** The narrowest and widest a column goes, in CSS pixels, unless its `minSize` or `maxSize` say. */
export const minColumnWidth = 60;
export const maxColumnWidth = 960;
/** A pinned column's width unless its `size` says: a pinned column is always fixed. */
export const defaultPinnedColumnWidth = 150;

/** The width held within the column's `minSize` and `maxSize`, else the grid's bounds. */
export function clampColumnWidth<Row extends RowData>(
  width: number,
  column: DataGridColumnDef<Row, unknown>,
): number {
  const minimum = column.minSize ?? minColumnWidth;
  const maximum = column.maxSize ?? maxColumnWidth;
  return Math.min(maximum, Math.max(minimum, width));
}

/**
 * A full layout from a partial one, keeping only what can apply: unknown ids are dropped; `order`
 * keeps only unpinned columns, each once, and the unpinned columns it leaves out follow in
 * definition order; widths are finite and held within the column's bounds; `hidden` drops columns
 * that cannot be hidden and lists the rest in definition order.
 */
export function normaliseColumnLayout<Row extends RowData>(
  layout: Partial<DataGridColumnLayout> | undefined,
  columns: readonly DataGridColumnDef<Row, unknown>[],
): DataGridColumnLayout {
  const columnsById = new Map<string, DataGridColumnDef<Row, unknown>>();
  for (const column of columns) {
    const columnId = columnIdOf(column);
    if (columnId !== undefined && !columnsById.has(columnId)) columnsById.set(columnId, column);
  }
  const order: string[] = [];
  const isOrdered = new Set<string>();
  const orderColumn = (columnId: string) => {
    if (columnsById.get(columnId)?.pin !== undefined || isOrdered.has(columnId)) return;
    isOrdered.add(columnId);
    order.push(columnId);
  };
  for (const columnId of layout?.order ?? []) {
    if (columnsById.has(columnId)) orderColumn(columnId);
  }
  for (const columnId of columnsById.keys()) orderColumn(columnId);

  // In definition order, so that two layouts that hide the same columns are the same layout
  // whichever the user hid first.
  const hiddenIds = new Set(layout?.hidden);
  const hidden = [...columnsById]
    .filter(([columnId, column]) => hiddenIds.has(columnId) && column.enableHiding !== false)
    .map(([columnId]) => columnId);

  const widths: Record<string, number> = {};
  for (const [columnId, width] of Object.entries(layout?.widths ?? {})) {
    const column = columnsById.get(columnId);
    if (column !== undefined && Number.isFinite(width)) {
      widths[columnId] = clampColumnWidth(width, column);
    }
  }
  return { order, widths, hidden };
}

/**
 * Whether the column's width is set rather than the content's: the user gave it a width, its
 * definition has a `size`, or it is pinned (a pinned column is always fixed, at `size` or else
 * `defaultPinnedColumnWidth`). A fixed column's width is exact; the others size to their content.
 */
export function isFixedColumn<Row extends RowData>(
  column: DataGridColumnDef<Row, unknown>,
  layout: DataGridColumnLayout,
): boolean {
  const columnId = columnIdOf(column);
  return (
    column.pin !== undefined ||
    (columnId !== undefined && layout.widths[columnId] !== undefined) ||
    column.size !== undefined
  );
}

/** Where an app-pinned column sticks: its side, and how far in from that side's fixed columns. */
export interface PinnedPlacement {
  side: 'start' | 'end';
  /** The widths of the pinned columns between this one and the side's checkbox, expand or actions. */
  offset: number;
}

/** What a visible column's cells take from the layout: an exact width and a pinned place. */
export interface ColumnPlacement {
  /** The width in CSS pixels when the column is fixed; `null` when it sizes to its content. */
  width: number | null;
  /**
   * Where the column sticks; `null` when it scrolls, as an unpinned column does and as a pinned one
   * does once the pinned columns are released.
   */
  pinned: PinnedPlacement | null;
}

/**
 * The placement of every visible column, by column id. A fixed column's width is TanStack's own:
 * the layout's width, else the definition's `size`, else (a pinned column only, as the others are
 * not fixed) `defaultPinnedColumnWidth`, which the grid gives TanStack as its default size. They are
 * the widths TanStack sums for `getStart` and `getAfter`, so a pinned column's offset is exactly the
 * room the pinned columns before it take. Fixed is read from `definitions`, not from the column's
 * own `columnDef`, which TanStack fills with a default `size` for every column. With
 * `pinnedColumnsReleased`, no column sticks: the pinned columns keep their places and widths.
 */
export function columnPlacementsOf<Row extends RowData>(
  visibleColumns: readonly Column<DataGridFeatures, Row, unknown>[],
  definitions: readonly DataGridColumnDef<Row, unknown>[],
  layout: DataGridColumnLayout,
  pinnedColumnsReleased = false,
): Map<string, ColumnPlacement> {
  const definitionsById = new Map<string, DataGridColumnDef<Row, unknown>>();
  for (const definition of definitions) {
    const columnId = columnIdOf(definition);
    if (columnId !== undefined && !definitionsById.has(columnId)) {
      definitionsById.set(columnId, definition);
    }
  }
  const placements = new Map<string, ColumnPlacement>();
  for (const column of visibleColumns) {
    const definition = definitionsById.get(column.id);
    const side = pinnedColumnsReleased ? false : column.getIsPinned();
    placements.set(column.id, {
      width: definition && isFixedColumn(definition, layout) ? column.getSize() : null,
      pinned: side
        ? { side, offset: side === 'start' ? column.getStart('start') : column.getAfter('end') }
        : null,
    });
  }
  return placements;
}

/** The widths of the visible app-pinned columns, added up: the room they take while they stick. */
export function pinnedColumnsWidthOf<Row extends RowData>(
  visibleColumns: readonly Column<DataGridFeatures, Row, unknown>[],
): number {
  let width = 0;
  for (const column of visibleColumns) {
    if (column.getIsPinned()) width += column.getSize();
  }
  return width;
}

/**
 * The inline style of a column's cell. A fixed column's header cell gets its exact width, as an
 * inline size with the same minimum and maximum; a pinned column's cells stick to their side, past
 * the checkbox and expand columns (`--data-grid-leading-size`) or the row actions column
 * (`--data-grid-trailing-size`), which the stylesheet declares on the table. `undefined` when the
 * cell has neither.
 */
export function cellStyleOf(
  width: number | null,
  pinned: PinnedPlacement | null,
): CSSProperties | undefined {
  if (width === null && pinned === null) return undefined;
  const style: CSSProperties = {};
  if (width !== null) {
    style.inlineSize = width;
    style.minInlineSize = width;
    style.maxInlineSize = width;
  }
  if (pinned?.side === 'start') {
    style.insetInlineStart = `calc(var(--data-grid-leading-size) + ${pinned.offset}px)`;
  } else if (pinned?.side === 'end') {
    style.insetInlineEnd = `calc(var(--data-grid-trailing-size) + ${pinned.offset}px)`;
  }
  return style;
}

function isSameList(first: readonly string[], second: readonly string[]): boolean {
  return first.length === second.length && first.every((item, index) => item === second[index]);
}

/** Whether two layouts are the same, value for value. */
export function isSameColumnLayout(
  first: DataGridColumnLayout,
  second: DataGridColumnLayout,
): boolean {
  const firstIds = Object.keys(first.widths);
  return (
    isSameList(first.order, second.order) &&
    isSameList(first.hidden, second.hidden) &&
    firstIds.length === Object.keys(second.widths).length &&
    firstIds.every((columnId) => first.widths[columnId] === second.widths[columnId])
  );
}

/**
 * The order with `columnId` moved to the place of `overColumnId`, the columns in between shifting
 * by one: dnd-kit's `arrayMove` over the whole order, so hidden columns keep their slots. The same
 * array when either id is not in it or they are the same column.
 */
export function moveColumnOver(order: string[], columnId: string, overColumnId: string): string[] {
  const fromIndex = order.indexOf(columnId);
  const toIndex = order.indexOf(overColumnId);
  if (fromIndex < 0 || toIndex < 0 || fromIndex === toIndex) return order;
  const movedOrder = [...order];
  movedOrder.splice(fromIndex, 1);
  movedOrder.splice(toIndex, 0, columnId);
  return movedOrder;
}
