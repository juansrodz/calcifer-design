import type { RowData } from '@tanstack/react-table';
import { useLayoutEffect, useRef, type RefObject } from 'react';
import type { DataGridColumnDef } from './columns';
import type { GridCardHeaderColumns } from './GridCardHeader';
import { columnListItemsOf, type GridColumnListProps } from './GridColumnList';
import type { DataGridLabels } from './labels';
import type { ColumnLayout } from './useColumnLayout';

export interface UseColumnControlsOptions<Row extends RowData> {
  columns: readonly DataGridColumnDef<Row, unknown>[];
  columnLayout: ColumnLayout;
  enableColumnHiding: boolean;
  /** Every column is hidden: the grid shows the all-hidden state. */
  noColumns: boolean;
  labels: DataGridLabels;
  gridRef: RefObject<HTMLTableElement | null>;
}

export interface ColumnControls {
  /** The card header's Columns popover; absent unless the grid enables column hiding. */
  columnsPopover: GridCardHeaderColumns | undefined;
  /** The list the all-hidden state shows; absent unless the grid enables column hiding. */
  columnList: GridColumnListProps | undefined;
}

/**
 * The column list the Columns popover and the all-hidden state share, built only when the grid
 * enables column hiding, and the focus that showing a column from the all-hidden state's list
 * would lose. Called after the keyboard hook, whose grid it reads.
 */
export function useColumnControls<Row extends RowData>({
  columns,
  columnLayout,
  enableColumnHiding,
  noColumns,
  labels,
  gridRef,
}: UseColumnControlsOptions<Row>): ColumnControls {
  // Showing a column from the all-hidden state's list takes the list away with the focus in it,
  // which would go to the page. When it has gone nowhere else, the grid's tab stop takes it.
  const hadNoColumnsRef = useRef(false);
  useLayoutEffect(() => {
    const hadNoColumns = hadNoColumnsRef.current;
    hadNoColumnsRef.current = noColumns;
    if (hadNoColumns && !noColumns && document.activeElement === document.body) {
      gridRef.current?.querySelector<HTMLElement>('thead [data-focused]')?.focus();
    }
  });

  if (!enableColumnHiding) return { columnsPopover: undefined, columnList: undefined };
  const columnListItems = columnListItemsOf(columns, columnLayout.layout);
  const columnList: GridColumnListProps = {
    columns: columnListItems,
    onVisibleChange: (columnIds, visible) => columnLayout.setHidden(columnIds, !visible),
    labels,
  };
  return {
    columnsPopover: {
      buttonLabel: labels.columns,
      heading: labels.columnsHeading(
        columnListItems.filter((item) => item.visible).length,
        columnListItems.length,
      ),
      list: columnList,
    },
    columnList,
  };
}
