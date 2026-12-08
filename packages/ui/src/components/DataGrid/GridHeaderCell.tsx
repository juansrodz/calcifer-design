import { flexRender, type Header, type RowData } from '@tanstack/react-table';
import {
  useCallback,
  useId,
  useRef,
  type CSSProperties,
  type MouseEvent,
  type ReactNode,
} from 'react';
import { maxColumnWidth, minColumnWidth } from './columnLayout';
import { cellStyleOf, type PinnedPlacement } from './columnStyle';
import type { DataGridColumnDef, DataGridFeatures } from './columns';
import styles from './DataGrid.module.css';
import { GridColumnResizer } from './GridColumnResizer';
import type { DataGridLabels } from './labels';
import { columnNameOf } from './query';
import { cellControlSelector, type GridCellProps } from './useGridKeyboard';

const ariaSortByDirection = { asc: 'ascending', desc: 'descending' } as const;

/** What a header cell needs to offer its column's resize handle. */
export interface GridHeaderCellResize {
  /** The width the user has set for the column, if any. */
  userWidth: number | null;
  /** See `GridColumnResizerProps.onResize`. */
  onResize: (width: number | null, report: boolean) => void;
  labels: Pick<DataGridLabels, 'resizeColumn' | 'columnWidth'>;
}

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
  /** The column's resize handle; absent when the grid offers none. */
  resize?: GridHeaderCellResize;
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

/**
 * A click on one of the header's controls (the grip, the resize handle, or a control of the app's
 * own in its header) is the control's, not a sort.
 */
function isControlClick(event: MouseEvent<HTMLElement>): boolean {
  const control =
    event.target instanceof Element ? event.target.closest(cellControlSelector) : null;
  return (
    control !== null && control !== event.currentTarget && event.currentTarget.contains(control)
  );
}

/**
 * A column's header cell. The cell is the sort control: a click sorts, unless it lands on one of
 * the cell's controls (the grip or the resize handle, say), and so does Enter. A column that cannot
 * sort claims no sort order, whatever the sorting state says. A column the query sorts but the user
 * may not (a read-only query) reports its order and offers no control. Its controls are in the
 * cell, in this order: the grip before the label, the resize handle on the trailing edge.
 */
export function GridHeaderCell<Row extends RowData>({
  header,
  sortable,
  ariaColIndex,
  width,
  pinned,
  resize,
  cellProps,
  reorder,
}: GridHeaderCellProps<Row>) {
  const { column } = header;
  const cellRef = useRef<HTMLTableCellElement | null>(null);
  const reorderCellRef = reorder?.cellRef;
  // The resize handle measures the cell; dnd-kit measures and slides it.
  const setCellRef = useCallback(
    (element: HTMLTableCellElement | null) => {
      cellRef.current = element;
      reorderCellRef?.(element);
    },
    [reorderCellRef],
  );
  const labelId = useId();
  // A control's name (the grip's, the handle's) would join the header's own, which each body cell
  // of the column is read with: with either control the name is the label's alone.
  const labelledByLabel = resize !== undefined || reorder !== undefined;
  const sortApplies = column.getCanSort();
  const sortDirection = sortApplies && column.getIsSorted();
  const canSort = sortable && sortApplies;
  const toggleSort = column.getToggleSortingHandler();
  const placementStyle = cellStyleOf(width, pinned);
  return (
    <th
      ref={setCellRef}
      scope="col"
      className={
        pinned
          ? `${styles.headerCell} ${styles.pinnedHeader} ${styles.columnPinned}`
          : styles.headerCell
      }
      style={reorder?.style ? { ...placementStyle, ...reorder.style } : placementStyle}
      aria-colindex={ariaColIndex}
      aria-labelledby={labelledByLabel ? labelId : undefined}
      aria-sort={sortDirection ? ariaSortByDirection[sortDirection] : undefined}
      data-fixed={width === null ? undefined : ''}
      data-sortable={canSort ? '' : undefined}
      data-dragging={reorder?.dragging ? '' : undefined}
      data-reordering={reorder?.sorting ? '' : undefined}
      onClick={
        canSort
          ? (event) => {
              if (!isControlClick(event)) toggleSort?.(event);
            }
          : undefined
      }
      {...cellProps}
    >
      <div className={styles.headerContent}>
        {reorder?.grip}
        <div id={labelledByLabel ? labelId : undefined} className={styles.headerLabel}>
          {flexRender(column.columnDef.header, header.getContext())}
        </div>
        {canSort ? (
          <span
            aria-hidden="true"
            className={styles.sortIcon}
            data-direction={sortDirection || 'none'}
          />
        ) : null}
      </div>
      {resize ? (
        <GridColumnResizer
          columnName={columnNameOf(column.columnDef as DataGridColumnDef<Row>)}
          width={width}
          minWidth={column.columnDef.minSize ?? minColumnWidth}
          maxWidth={column.columnDef.maxSize ?? maxColumnWidth}
          // A fixed column's width is its own; the rendered width is a flexible column's.
          measure={() =>
            width ?? Math.round(cellRef.current?.getBoundingClientRect().width ?? column.getSize())
          }
          onResize={resize.onResize}
          userWidth={resize.userWidth}
          labels={resize.labels}
        />
      ) : null}
    </th>
  );
}
