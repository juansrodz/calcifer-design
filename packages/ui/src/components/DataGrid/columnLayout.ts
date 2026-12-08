import type { RowData } from '@tanstack/react-table';
import type { DataGridColumnDef } from './columns';
import { columnIdOf, columnsById } from './query';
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
  const definitionsById = columnsById(columns);
  const order: string[] = [];
  const isOrdered = new Set<string>();
  const orderColumn = (columnId: string) => {
    if (definitionsById.get(columnId)?.pin !== undefined || isOrdered.has(columnId)) return;
    isOrdered.add(columnId);
    order.push(columnId);
  };
  for (const columnId of layout?.order ?? []) {
    if (definitionsById.has(columnId)) orderColumn(columnId);
  }
  for (const columnId of definitionsById.keys()) orderColumn(columnId);

  // In definition order, so that two layouts that hide the same columns are the same layout
  // whichever the user hid first.
  const hiddenIds = new Set(layout?.hidden);
  const hidden = [...definitionsById]
    .filter(([columnId, column]) => hiddenIds.has(columnId) && column.enableHiding !== false)
    .map(([columnId]) => columnId);

  const widths: Record<string, number> = {};
  for (const [columnId, width] of Object.entries(layout?.widths ?? {})) {
    const column = definitionsById.get(columnId);
    if (column !== undefined && Number.isFinite(width)) {
      widths[columnId] = clampColumnWidth(width, column);
    }
  }
  return { order, widths, hidden };
}

/** The ids of the columns pinned to `side`, in definition order. */
export function pinnedColumnIdsOf<Row extends RowData>(
  definitionsById: ReadonlyMap<string, DataGridColumnDef<Row, unknown>>,
  side: 'start' | 'end',
): string[] {
  return [...definitionsById].flatMap(([columnId, column]) =>
    column.pin === side ? [columnId] : [],
  );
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
