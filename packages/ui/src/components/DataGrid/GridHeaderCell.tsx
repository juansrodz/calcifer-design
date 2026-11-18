import { flexRender, type Header, type RowData } from '@tanstack/react-table';
import { useId, useRef, type MouseEvent } from 'react';
import { cellStyleOf, maxColumnWidth, minColumnWidth, type PinnedPlacement } from './columnLayout';
import type { DataGridColumnDef, DataGridFeatures } from './columns';
import styles from './DataGrid.module.css';
import { GridColumnResizer } from './GridColumnResizer';
import type { DataGridLabels } from './labels';
import { columnNameOf } from './query';
import type { GridCellProps } from './useGridKeyboard';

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
}

/** A press on one of the header's controls, which is not a press on the header. */
function isFromHeaderControl(event: MouseEvent<HTMLElement>): boolean {
  return event.target instanceof Element && event.target.closest('[data-header-control]') !== null;
}

/**
 * A column's header cell. The cell is the sort control: a click sorts, and so does Enter. A column
 * that cannot sort claims no sort order, whatever the sorting state says. A column the query sorts
 * but the user may not (a read-only query) reports its order and offers no control. Its controls,
 * such as the resize handle, are in the cell but are not the sort: pressing one never sorts.
 */
export function GridHeaderCell<Row extends RowData>({
  header,
  sortable,
  ariaColIndex,
  width,
  pinned,
  resize,
  cellProps,
}: GridHeaderCellProps<Row>) {
  const { column } = header;
  const cellRef = useRef<HTMLTableCellElement>(null);
  const labelId = useId();
  const sortApplies = column.getCanSort();
  const sortDirection = sortApplies && column.getIsSorted();
  const canSort = sortable && sortApplies;
  const toggleSort = column.getToggleSortingHandler();
  return (
    <th
      ref={cellRef}
      scope="col"
      className={
        pinned
          ? `${styles.headerCell} ${styles.pinnedHeader} ${styles.columnPinned}`
          : styles.headerCell
      }
      style={cellStyleOf(width, pinned)}
      aria-colindex={ariaColIndex}
      // A control's name is not part of the column's: the name is the label's alone.
      aria-labelledby={resize ? labelId : undefined}
      aria-sort={sortDirection ? ariaSortByDirection[sortDirection] : undefined}
      data-fixed={width === null ? undefined : ''}
      data-sortable={canSort ? '' : undefined}
      onClick={
        canSort
          ? (event) => {
              if (!isFromHeaderControl(event)) toggleSort?.(event);
            }
          : undefined
      }
      {...cellProps}
    >
      <div className={styles.headerContent}>
        <div id={resize ? labelId : undefined} className={styles.headerLabel}>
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
          width={column.getSize()}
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
