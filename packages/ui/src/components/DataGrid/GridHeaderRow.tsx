import type { Header, RowData } from '@tanstack/react-table';
import type { ReactNode } from 'react';
import a11yStyles from '../../styles/a11y.module.css';
import type { ColumnPlacement } from './columnStyle';
import type { DataGridColumnDef, DataGridFeatures } from './columns';
import styles from './DataGrid.module.css';
import { GridCheckbox } from './GridCheckbox';
import {
  GridColumnReorder,
  ReorderableHeaderCell,
  type GridColumnReorderProps,
} from './GridColumnReorder';
import { GridHeaderCell, type GridHeaderCellResize } from './GridHeaderCell';
import type { DataGridLabels } from './labels';
import { columnNameOf } from './query';
import type { GetCellProps } from './useGridKeyboard';

function isEmptyNode(node: ReactNode): boolean {
  return node === undefined || node === null || node === false || node === '';
}

export interface GridHeaderSelectAll {
  label: string;
  checked: boolean;
  /** Some rows are selected, but not all. */
  indeterminate: boolean;
  disabled: boolean;
  onCheckedChange: () => void;
}

export interface GridHeaderRowActions {
  /** The consumer's header for the column; when it is empty, `label` names the column unseen. */
  header: ReactNode;
  label: string;
}

/** What the header row needs to give each column a resize handle. */
export interface GridHeaderRowResize {
  /** The widths the user has set, by column id. */
  widths: Readonly<Record<string, number>>;
  onResize: (columnId: string, width: number | null, report: boolean) => void;
  labels: GridHeaderCellResize['labels'];
}

export interface GridHeaderRowProps<Row extends RowData> {
  headers: Header<DataGridFeatures, Row, unknown>[];
  /** Each visible column's width and pinned place, by column id. */
  columnPlacements: ReadonlyMap<string, ColumnPlacement>;
  columnCount: number;
  /** The columns the grid renders before the row's own cells. */
  columnOffset: number;
  /** Whether the headers sort when pressed; a read-only query still shows its sort. */
  sortable: boolean;
  /** The columns' resize handles; absent when the grid offers none. */
  columnResize?: GridHeaderRowResize;
  /** The checkbox column's select-all cell; absent without checkbox selection. */
  selectAll?: GridHeaderSelectAll;
  /** The expand column's unseen name; absent without expandable rows. */
  expandLabel?: string;
  /** The grip column's unseen name; absent without row dragging. */
  dragLabel?: string;
  /** The row actions column's header cell; absent without one. */
  rowActions?: GridHeaderRowActions;
  /** Lets the user move the unpinned columns; absent unless the grid enables it. */
  reorder?: GridHeaderRowReorder;
  getCellProps: GetCellProps;
}

export interface GridHeaderRowReorder extends Pick<
  GridColumnReorderProps,
  'onMove' | 'onDropFocus'
> {
  labels: DataGridLabels;
}

/**
 * The header row, keyboard row 0: the select-all cell when rows are selectable, the expand column's
 * header when they expand, the grip column's when they drag, the columns' own headers, then the row
 * actions header.
 */
export function GridHeaderRow<Row extends RowData>({
  headers,
  columnPlacements,
  columnCount,
  columnOffset,
  sortable,
  columnResize,
  selectAll,
  expandLabel,
  dragLabel,
  rowActions,
  reorder,
  getCellProps,
}: GridHeaderRowProps<Row>) {
  const expandColumn = selectAll ? 1 : 0;
  const dragColumn = expandColumn + (expandLabel !== undefined ? 1 : 0);
  const nameOf = (header: Header<DataGridFeatures, Row, unknown>) =>
    columnNameOf(header.column.columnDef as DataGridColumnDef<Row>);
  const columnHeaders = headers.map((header, columnIndex) => {
    const placement = columnPlacements.get(header.column.id);
    const headerProps = {
      header,
      sortable,
      ariaColIndex: columnIndex + 1 + columnOffset,
      width: placement?.width ?? null,
      pinned: placement?.pinned ?? null,
      resize: columnResize
        ? {
            userWidth: columnResize.widths[header.column.id] ?? null,
            onResize: (width: number | null, report: boolean) =>
              columnResize.onResize(header.column.id, width, report),
            labels: columnResize.labels,
          }
        : undefined,
      cellProps: getCellProps(0, columnIndex + columnOffset),
    };
    // Pinned columns keep their place, stuck or released.
    return reorder && !header.column.getIsPinned() ? (
      <ReorderableHeaderCell
        key={header.id}
        gripLabel={reorder.labels.moveColumn(nameOf(header))}
        {...headerProps}
      />
    ) : (
      <GridHeaderCell key={header.id} {...headerProps} />
    );
  });
  return (
    <tr aria-rowindex={1}>
      {selectAll ? (
        <th
          scope="col"
          className={`${styles.headerCell} ${styles.pinnedHeader} ${styles.selectHeader}`}
          aria-colindex={1}
          {...getCellProps(0, 0)}
        >
          <GridCheckbox
            label={selectAll.label}
            checked={selectAll.checked}
            indeterminate={selectAll.indeterminate}
            disabled={selectAll.disabled}
            onCheckedChange={selectAll.onCheckedChange}
            tabIndex={-1}
          />
        </th>
      ) : null}
      {expandLabel !== undefined ? (
        <th
          scope="col"
          className={`${styles.headerCell} ${styles.pinnedHeader} ${styles.expandHeader}`}
          aria-colindex={expandColumn + 1}
          {...getCellProps(0, expandColumn)}
        >
          <span className={a11yStyles.visuallyHidden}>{expandLabel}</span>
        </th>
      ) : null}
      {dragLabel !== undefined ? (
        <th
          scope="col"
          className={`${styles.headerCell} ${styles.pinnedHeader} ${styles.dragHeader}`}
          aria-colindex={dragColumn + 1}
          {...getCellProps(0, dragColumn)}
        >
          <span className={a11yStyles.visuallyHidden}>{dragLabel}</span>
        </th>
      ) : null}
      {reorder ? (
        <GridColumnReorder
          columns={headers
            .filter((header) => !header.column.getIsPinned())
            .map((header) => ({ id: header.column.id, name: nameOf(header) }))}
          onMove={reorder.onMove}
          onDropFocus={reorder.onDropFocus}
          labels={reorder.labels}
        >
          {columnHeaders}
        </GridColumnReorder>
      ) : (
        columnHeaders
      )}
      {rowActions ? (
        <th
          scope="col"
          className={`${styles.headerCell} ${styles.pinnedHeader} ${styles.actionsHeader}`}
          aria-colindex={columnCount}
          {...getCellProps(0, columnCount - 1)}
        >
          {isEmptyNode(rowActions.header) ? (
            <span className={a11yStyles.visuallyHidden}>{rowActions.label}</span>
          ) : (
            rowActions.header
          )}
        </th>
      ) : null}
    </tr>
  );
}
