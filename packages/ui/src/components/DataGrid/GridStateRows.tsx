import type { ReactNode } from 'react';
import { Button } from '../Button/Button';
import { EmptyState, type EmptyStateProps } from '../EmptyState/EmptyState';
import { Spinner } from '../Spinner/Spinner';
import styles from './DataGrid.module.css';
import { GridColumnList, type GridColumnListProps } from './GridColumnList';
import type { GetCellProps } from './useGridKeyboard';

/**
 * `filteredEmpty`: there are rows, or may be, but the filters and search match none of them.
 * `noColumns`: every column is hidden, so there is nothing to show of the rows.
 */
export type GridStateKind = 'loading' | 'empty' | 'filteredEmpty' | 'noColumns';

export interface GridStateRowProps {
  kind: GridStateKind;
  /** The message for `kind`, which the grid also announces. */
  label: string;
  /** For the empty kinds: the app's own content in place of the message. */
  replacement?: ReactNode;
  /** For `filteredEmpty`: the button beside the message. Without it the message shows alone. */
  clearFilters?: { label: string; onClick: () => void };
  /**
   * For `filteredEmpty`: the level of the empty state's heading. The grid passes one below an h2
   * card heading and 4 under any other, the deepest the empty state takes.
   */
  headingLevel?: EmptyStateProps['headingLevel'];
  /** For `noColumns`: the column list under the message. Without it the message shows alone. */
  columnList?: GridColumnListProps;
  columnCount: number;
  /** The keyboard row of entry 0: the grid's `headRowCount`. The state row sits where it would. */
  firstEntryRow: number;
}

/**
 * The body's only row while it loads, has no rows or shows none: one cell across every column.
 * The live region speaks the message, so the visible copy of the loading and empty states is
 * hidden from assistive technology. The filtered-empty state is the library's `EmptyState`, bare,
 * whose message is a heading and stays readable (a hidden heading would be an empty one), with the
 * Clear filters button as its action; the button stays a tab stop, as the row is no keyboard row.
 * The all-hidden state shows its message the same way, with the column list under it, whose
 * controls stay tab stops like the button's. The cell spans a table that can be wider than the
 * scroll area, so its content keeps to the scroll area's width and stays in view while the body
 * scrolls sideways.
 */
export function GridStateRow({
  kind,
  label,
  replacement,
  clearFilters,
  headingLevel,
  columnList,
  columnCount,
  firstEntryRow,
}: GridStateRowProps) {
  let content: ReactNode;
  if (kind === 'loading') {
    content = (
      <div className={styles.state} aria-hidden="true">
        <Spinner size="md" />
        {label}
      </div>
    );
  } else if (kind === 'noColumns') {
    content = (
      <div className={styles.noColumns}>
        <div className={styles.state} aria-hidden="true">
          {label}
        </div>
        {columnList ? <GridColumnList {...columnList} /> : null}
      </div>
    );
  } else if (kind === 'empty') {
    content = replacement ?? (
      <div className={styles.state} aria-hidden="true">
        {label}
      </div>
    );
  } else {
    content = replacement ?? (
      <EmptyState
        heading={label}
        headingLevel={headingLevel}
        // The grid's card frames the body already: the state sits flat on it, not as a card in it.
        bare
        className={styles.filteredEmpty}
        actions={
          clearFilters ? (
            <Button variant="secondary" size="sm" onClick={clearFilters.onClick}>
              {clearFilters.label}
            </Button>
          ) : undefined
        }
      />
    );
  }
  return (
    <tr aria-rowindex={firstEntryRow + 1}>
      <td
        role="gridcell"
        className={styles.stateCell}
        // A grid with every column hidden and no checkbox, expand or actions column has no columns.
        colSpan={Math.max(columnCount, 1)}
        aria-colindex={1}
      >
        <div className={styles.inView}>{content}</div>
      </td>
    </tr>
  );
}

export interface GridErrorRowProps {
  /** The row's place after the grid's entries; its keyboard row is `firstEntryRow` more. */
  entryIndex: number;
  /** The keyboard row of entry 0: the grid's `headRowCount`. */
  firstEntryRow: number;
  columnCount: number;
  message: string;
  retryLabel: string;
  onRetry: () => void;
  getCellProps: GetCellProps;
}

/**
 * A failed load in server mode: the error and a retry button, after the last entry. As in the
 * state row, the content keeps to the scroll area's width so that it stays in view.
 */
export function GridErrorRow({
  entryIndex,
  firstEntryRow,
  columnCount,
  message,
  retryLabel,
  onRetry,
  getCellProps,
}: GridErrorRowProps) {
  const rowIndex = entryIndex + firstEntryRow;
  return (
    <tr data-index={entryIndex} aria-rowindex={rowIndex + 1}>
      <td
        role="gridcell"
        className={styles.errorCell}
        colSpan={columnCount}
        aria-colindex={1}
        {...getCellProps(rowIndex, 0, columnCount)}
      >
        <div className={`${styles.inView} ${styles.errorContent}`}>
          <span role="alert">{message}</span>
          <Button variant="secondary" size="sm" onClick={onRetry}>
            {retryLabel}
          </Button>
        </div>
      </td>
    </tr>
  );
}
