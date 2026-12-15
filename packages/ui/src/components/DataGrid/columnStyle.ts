import type { Column, RowData } from '@tanstack/react-table';
import type { CSSProperties } from 'react';
import { isFixedColumn } from './columnLayout';
import type { DataGridColumnDef, DataGridFeatures } from './columns';
import { columnsById } from './query';
import type { DataGridColumnLayout } from './types';

/** Where an app-pinned column sticks: its side, and how far in from that side's fixed columns. */
export interface PinnedPlacement {
  side: 'start' | 'end';
  /**
   * The widths of the pinned columns between this one and the side's checkbox, expand, grip or
   * actions columns.
   */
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
  const definitionsById = columnsById(definitions);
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
 * the checkbox, expand and grip columns (`--data-grid-leading-size`) or the row actions column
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
