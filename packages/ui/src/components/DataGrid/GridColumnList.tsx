import type { RowData } from '@tanstack/react-table';
import { useState } from 'react';
import { Button } from '../Button/Button';
import { Checkbox } from '../Checkbox/Checkbox';
import { SearchField } from '../SearchField/SearchField';
import type { DataGridColumnDef } from './columns';
import styles from './DataGrid.module.css';
import type { DataGridLabels } from './labels';
import { columnIdOf, columnNameOf } from './query';
import type { DataGridColumnLayout } from './types';

/** The list gets its search field when it holds this many columns. */
const searchFromColumnCount = 10;

export interface GridColumnListItem {
  id: string;
  name: string;
  /** Whether the column shows: its box is checked. */
  visible: boolean;
  /** Whether the user may hide it; a column that cannot be hidden is checked and disabled. */
  hideable: boolean;
}

export type GridColumnListLabels = Pick<
  DataGridLabels,
  'columns' | 'findColumn' | 'noColumnsFound' | 'showAllColumns' | 'hideAllColumns'
>;

export interface GridColumnListProps {
  /** Every column, in the order they show. */
  columns: GridColumnListItem[];
  /** The user checked or unchecked boxes: the columns to show or to hide. */
  onVisibleChange: (columnIds: string[], visible: boolean) => void;
  labels: GridColumnListLabels;
}

/**
 * Every column the grid has, in the order they show: start-pinned columns, the layout's order, then
 * end-pinned columns, each with whether it shows and whether the user may hide it.
 */
export function columnListItemsOf<Row extends RowData>(
  columns: readonly DataGridColumnDef<Row, unknown>[],
  layout: DataGridColumnLayout,
): GridColumnListItem[] {
  const columnsById = new Map<string, DataGridColumnDef<Row, unknown>>();
  for (const column of columns) {
    const columnId = columnIdOf(column);
    if (columnId !== undefined && !columnsById.has(columnId)) columnsById.set(columnId, column);
  }
  const pinnedIds = (position: 'start' | 'end') =>
    [...columnsById].flatMap(([columnId, column]) => (column.pin === position ? [columnId] : []));
  const hiddenIds = new Set(layout.hidden);
  return [...pinnedIds('start'), ...layout.order, ...pinnedIds('end')].flatMap((columnId) => {
    const column = columnsById.get(columnId);
    if (column === undefined) return [];
    return [
      {
        id: columnId,
        name: columnNameOf(column),
        visible: !hiddenIds.has(columnId),
        hideable: column.enableHiding !== false,
      },
    ];
  });
}

/**
 * A checkbox for every column, which shows or hides it, with a search field from 10 columns up and
 * Show all and Hide all at the end. The search finds a name that holds the text anywhere, whatever
 * its case; Show all and Hide all act on every column that can be hidden, not only on the ones the
 * search leaves. It is the Columns popover's content, and the body's when every column is hidden.
 */
export function GridColumnList({ columns, onVisibleChange, labels }: GridColumnListProps) {
  const [term, setTerm] = useState('');
  const needle = term.trim().toLowerCase();
  const shownColumns =
    needle === ''
      ? columns
      : columns.filter((column) => column.name.toLowerCase().includes(needle));
  const hideableIds = columns.filter((column) => column.hideable).map((column) => column.id);
  return (
    <div className={styles.columnList}>
      {columns.length >= searchFromColumnCount ? (
        <SearchField
          label={labels.findColumn}
          hideLabel
          size="sm"
          placeholder={labels.findColumn}
          value={term}
          onValueChange={setTerm}
        />
      ) : null}
      {shownColumns.length > 0 ? (
        <ul className={styles.columnListItems} aria-label={labels.columns}>
          {shownColumns.map((column) => (
            <li key={column.id}>
              <Checkbox
                label={column.name}
                checked={column.visible}
                disabled={!column.hideable}
                onCheckedChange={(checked) => onVisibleChange([column.id], checked)}
              />
            </li>
          ))}
        </ul>
      ) : null}
      {/* Always rendered, so that it can announce; it takes room only while it says something. */}
      <p className={styles.columnListEmpty} aria-live="polite">
        {shownColumns.length === 0 ? labels.noColumnsFound : ''}
      </p>
      <div className={styles.columnListActions}>
        <Button variant="ghost" size="sm" onClick={() => onVisibleChange(hideableIds, true)}>
          {labels.showAllColumns}
        </Button>
        <Button variant="ghost" size="sm" onClick={() => onVisibleChange(hideableIds, false)}>
          {labels.hideAllColumns}
        </Button>
      </div>
    </div>
  );
}
