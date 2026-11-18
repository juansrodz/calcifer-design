import { flexRender, type Header, type RowData } from '@tanstack/react-table';
import { useId, type CSSProperties, type MouseEvent, type ReactNode } from 'react';
import { cellStyleOf, type PinnedPlacement } from './columnLayout';
import type { DataGridFeatures } from './columns';
import styles from './DataGrid.module.css';
import { cellControlSelector, type GridCellProps } from './useGridKeyboard';

const ariaSortByDirection = { asc: 'ascending', desc: 'descending' } as const;

export interface GridHeaderCellProps<Row extends RowData> {
  header: Header<DataGridFeatures, Row, unknown>;
  /** Whether a press sorts; without it the cell still reports the column's sort. */
  sortable: boolean;
  /** Counted from 1 across every rendered column. */
  ariaColIndex: number;
  /** The column's exact width in CSS pixels; `null` when it sizes to its content. */
  width: number | null;
  /** Where the column sticks while the grid scrolls sideways; `null` when it scrolls. */
  pinned: PinnedPlacement | null;
  cellProps: GridCellProps;
  /** What a column that can move adds to its cell (`ReorderableHeaderCell` gives it). */
  reorder?: GridHeaderReorder;
}

/** A movable column's part of its header cell: dnd-kit's hold on the cell, and the grip. */
export interface GridHeaderReorder {
  /** The header cell, which dnd-kit measures and slides. */
  cellRef: (element: HTMLElement | null) => void;
  /** The slide while a column is picked up. */
  style: CSSProperties | undefined;
  /** This column is picked up; its cell marks the place it would drop at. */
  dragging: boolean;
  /** Some column is picked up, so the band's cells slide aside. */
  sorting: boolean;
  /** The button that picks the column up, before the label. */
  grip: ReactNode;
}

/** A click on one of the header's controls, such as the grip, is the control's, not a sort. */
function isControlClick(event: MouseEvent<HTMLElement>): boolean {
  const control =
    event.target instanceof Element ? event.target.closest(cellControlSelector) : null;
  return (
    control !== null && control !== event.currentTarget && event.currentTarget.contains(control)
  );
}

/**
 * A column's header cell. The cell is the sort control: a click sorts, unless it lands on one of
 * the cell's controls (the grip, say), and so does Enter. A column that cannot sort claims no sort
 * order, whatever the sorting state says. A column the query sorts but the user may not (a
 * read-only query) reports its order and offers no control.
 */
export function GridHeaderCell<Row extends RowData>({
  header,
  sortable,
  ariaColIndex,
  width,
  pinned,
  cellProps,
  reorder,
}: GridHeaderCellProps<Row>) {
  const sortApplies = header.column.getCanSort();
  const sortDirection = sortApplies && header.column.getIsSorted();
  const canSort = sortable && sortApplies;
  const placementStyle = cellStyleOf(width, pinned);
  const labelId = useId();
  return (
    <th
      ref={reorder?.cellRef}
      scope="col"
      className={
        pinned
          ? `${styles.headerCell} ${styles.pinnedHeader} ${styles.columnPinned}`
          : styles.headerCell
      }
      style={reorder?.style ? { ...placementStyle, ...reorder.style } : placementStyle}
      // A grip's name would join the header's own, which each body cell of the column is read with.
      aria-labelledby={reorder ? labelId : undefined}
      aria-colindex={ariaColIndex}
      aria-sort={sortDirection ? ariaSortByDirection[sortDirection] : undefined}
      data-sortable={canSort ? '' : undefined}
      data-dragging={reorder?.dragging ? '' : undefined}
      data-reordering={reorder?.sorting ? '' : undefined}
      onClick={
        canSort
          ? (event) => {
              if (!isControlClick(event)) header.column.getToggleSortingHandler()?.(event);
            }
          : undefined
      }
      {...cellProps}
    >
      {reorder?.grip}
      <span id={reorder ? labelId : undefined}>
        {flexRender(header.column.columnDef.header, header.getContext())}
      </span>
      {canSort ? (
        <span
          aria-hidden="true"
          className={styles.sortIcon}
          data-direction={sortDirection || 'none'}
        />
      ) : null}
    </th>
  );
}
