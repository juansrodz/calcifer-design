import type { RowData, SortingState } from '@tanstack/react-table';
import type { KeyboardEvent, MouseEvent, ReactNode } from 'react';
import type { DataGridColumnDef } from './columns';
import type { DataGridLabels } from './labels';

export type DataGridMode = 'client' | 'server';
export type DataGridDensity = 'comfortable' | 'compact';
export type DataGridFilterValue = string | string[];

export interface DataGridQuery {
  sorting: SortingState;
  filters: Record<string, DataGridFilterValue>;
  matchMode: 'all' | 'any';
  search: string;
}

export type DataGridRowEvent = MouseEvent<HTMLElement> | KeyboardEvent<HTMLElement>;

/**
 * How the user has laid out the columns, by column id. `order` holds the unpinned columns, hidden
 * ones included, in the order they show; `widths` the widths in CSS pixels the user has set; and
 * `hidden` the columns they have hidden, in the order the columns are defined.
 */
export interface DataGridColumnLayout {
  order: string[];
  widths: Record<string, number>;
  hidden: string[];
}

/** A column layout with the row density it was saved with. */
export interface DataGridSavedLayout extends DataGridColumnLayout {
  density: DataGridDensity;
}

/** A query and layout the user named and saved, to apply again later. */
export interface DataGridSavedFilter {
  id: string;
  name: string;
  query: DataGridQuery;
  layout: DataGridSavedLayout;
  isDefault: boolean;
}

/** Everything the grid keeps for one user, by `gridId`. */
export interface DataGridSettings {
  version: 1;
  /** The user's layout, saved as they change it; `null` once they reset it. */
  layout: DataGridSavedLayout | null;
  savedFilters: DataGridSavedFilter[];
}

/** Where a grid keeps its settings: the browser's storage, or the app's own backend. */
export interface DataGridStorage {
  /** Resolves `null` when nothing is stored for the grid. */
  load: (gridId: string) => Promise<DataGridSettings | null>;
  save: (gridId: string, settings: DataGridSettings) => Promise<void>;
}

/**
 * What the grid shows when an app's more menu item is chosen, or when the menu opens for its
 * `disabled` functions.
 */
export interface DataGridSnapshot<Row> {
  /** The selected rows, else the highlighted row, else none; in the order the grid shows them. */
  rows: Row[];
  rowIds: string[];
  query: DataGridQuery;
  layout: DataGridSavedLayout;
  /** Calls `onRefresh`; does nothing without it. */
  refresh: () => void;
}

/** An item of the app's own in the grid's more menu. */
export interface DataGridMenuItem<Row> {
  /** Stable across renders, and unique among the app's items. */
  id: string;
  label: string;
  /** Called with a snapshot taken as the item is chosen. */
  onSelect: (snapshot: DataGridSnapshot<Row>) => void;
  /** A function is called with a snapshot taken as the menu opens. */
  disabled?: boolean | ((snapshot: DataGridSnapshot<Row>) => boolean);
  tone?: 'neutral' | 'danger';
  /** Items with the same group label sit together under it, in first-seen order. */
  group?: string;
}

/** What the grid hands the app to export in server mode, which holds the rows it cannot see. */
export interface DataGridExportRequest {
  query: DataGridQuery;
  /** The selected rows' ids, in the order the grid reports them; empty for none. */
  selectedRowIds: string[];
  /** The visible column ids, in the order they show. */
  columns: string[];
}

export interface DataGridProps<Row extends RowData> {
  gridId: string;
  heading: string;
  /**
   * The card heading's level; 2 by default. The filtered-empty state's heading goes one level
   * below an h2, and is an h4 under any other level: the empty state takes levels 2 to 4 only.
   */
  headingLevel?: 2 | 3 | 4 | 5 | 6;
  /**
   * In server mode, pass a new array only when your data changes: after a query change the grid
   * waits for a new `rows` array before it asks for more, so a copy made on every render would
   * end that wait early. A query that comes back to the one the rows answer, before new rows
   * arrive, ends the wait too, so a cache may answer it with the same array.
   *
   * Drop a late answer to a query the grid no longer shows, as the ServerMode story's app does: the
   * grid takes any new array as the answer to the query it shows, both for loading more and for the
   * count it announces.
   */
  rows: Row[];
  /** Build with `createDataGridColumnHelper<Row>().columns([...])`, not a plain array literal. */
  columns: DataGridColumnDef<Row, unknown>[];
  getRowId: (row: Row) => string;
  /** Defaults to the text value of the first column. */
  getRowLabel?: (row: Row) => string;
  actions?: ReactNode;
  /**
   * `'client'` (the default) sorts, filters and searches the given rows itself. `'server'` leaves
   * the query to the app and asks for rows page by page; there, sorting, filters and search are
   * available only when `onQueryChange` is given.
   */
  mode?: DataGridMode;
  totalRowCount?: number;
  hasMore?: boolean;
  loadingMore?: boolean;
  loadError?: string;
  onLoadMore?: () => void;
  /**
   * The user changed the query: the sort, a filter, the match mode or the search. In client mode it
   * reports the query for the app to keep, for example in the URL; in server mode it is the cue to
   * load the first page of rows for this query. Without it, server mode and a controlled `query`
   * offer no sorting, filters or search; server-mode headers carry no `aria-sort`. A text filter
   * still waiting out its delay when the grid unmounts is committed then, and reported here.
   */
  onQueryChange?: (query: DataGridQuery) => void;
  /**
   * The query the grid starts with: filters, sort, match mode and search, as a "view all" link
   * would set them. Its `sorting` wins over `initialSorting`. Read once, on mount; filters the grid
   * cannot apply (an unknown column, one without a filter, a value of the wrong shape) are dropped.
   * In server mode its filters and search apply only with `onQueryChange`. The grid does not call
   * `onQueryChange` on mount, so a server-mode app's first fetch must use this same query.
   */
  initialQuery?: Partial<DataGridQuery>;
  /**
   * Makes the query controlled: the grid shows this query and reports every change through
   * `onQueryChange`, for an app whose own search field or tabs sit outside the grid. Normalised
   * against `columns` on every render. Without it the grid keeps its own query.
   *
   * Adopt a change synchronously, in the handler: once the grid renders again it builds the next
   * change on the query it shows, so a second change made before an asynchronous adoption lands
   * can drop the first. To reject a change, render the grid again with the old query; until it
   * renders, the next change builds on the rejected one. Without `onQueryChange` the query is
   * read-only: its sort, filters and search apply, and the headers report the sort in `aria-sort`,
   * but the headers do not sort, and the grid offers no search, no filters button or strip, and no
   * Clear filters button. In server mode the app sorts, so there the headers claim no sort.
   */
  query?: DataGridQuery;
  /**
   * The sort the grid starts with, unless `initialQuery` gives one or `query` makes the query
   * controlled. Read once, on mount.
   */
  initialSorting?: SortingState;
  /**
   * The column layout the grid starts with: the order of the unpinned columns, the widths the user
   * set and the columns they hid. Read once, on mount. It is normalised against `columns`: unknown
   * ids are dropped, pinned columns stay out of `order`, columns missing from `order` follow the
   * listed ones in definition order, widths are held within the column's bounds, and a column that
   * cannot be hidden is not hidden.
   */
  initialColumnLayout?: Partial<DataGridColumnLayout>;
  /**
   * The user changed the column layout, with the whole layout, normalised as `initialColumnLayout`
   * is. The grid does not call it on mount.
   */
  onColumnLayoutChange?: (layout: DataGridColumnLayout) => void;
  /**
   * Adds the search button to the toolbar. It opens a search field before the toolbar, which an
   * active search (`initialQuery.search`, say) keeps open. Like the filters, it needs
   * `onQueryChange` in server mode, and it is not offered for a read-only `query`.
   */
  enableSearch?: boolean;
  /**
   * Offers the grid's own filter controls for the columns that declare a `filter`: the filters
   * button, the filter strip it opens and the All / Any switch. On by default. Turn it off when the
   * app sets those columns' filters from controls of its own, such as tabs over the grid driving a
   * controlled `query`: the filters still apply, from `query` or `initialQuery`, but the grid draws
   * none of its filter controls. Like the search, the filters need `onQueryChange` in server mode,
   * and they are not offered for a read-only `query`.
   *
   * The filtered-empty state's Clear filters button clears the filters the app set too, and reports
   * that through `onQueryChange`, so the app's own controls should follow `query`. If it is turned
   * off while the user has filters set in the strip, they keep applying with no control to show
   * them, and a filter still waiting out its typing delay is committed as the strip goes; clear
   * them through `query` if they should not apply.
   */
  enableFilters?: boolean;
  enableSorting?: boolean;
  multiSort?: boolean;
  /**
   * Adds the Columns button to the toolbar, after the filters button. It opens a list with a
   * checkbox for every column, in the order the columns show, to hide and show them; a column with
   * `enableHiding: false` is checked and cannot be unchecked. From 10 columns the list has a search
   * field, and it ends with Show all and Hide all. Hiding changes only what shows: the filters,
   * sort and search of a hidden column still apply, and the filters button still counts them.
   * Hiding every column leaves a message and the list in the body, to bring columns back.
   * Reports through `onColumnLayoutChange`.
   */
  enableColumnHiding?: boolean;
  /**
   * Gives every column a resize handle on its trailing edge, for a pointer to drag or, from the
   * header's controls (F2), the arrow keys to move: 10 pixels at a time, 50 with Shift, and Home
   * gives up the width the user set. A column that sizes to its content is frozen at its rendered
   * width by the first change. Widths are held within the column's `minSize` and `maxSize`
   * (60 and 960 pixels by default). Reports through `onColumnLayoutChange`: a drag once, when it
   * ends, and each key press. When every visible column has a fixed width, the table is as wide as
   * its columns, and the header band, an open detail panel and the empty, loading and error rows
   * end at the table's width rather than the card's.
   */
  enableColumnResizing?: boolean;
  /**
   * Adds a grip before each unpinned column's header label, to move the column among the other
   * unpinned ones: drag it, or press Space on it, move it with the arrow keys and press Space to
   * drop it (Escape cancels). Each step is announced. Pinned columns keep their place and show no
   * grip. Only the header band slides while a column moves; the rows follow on the drop, which
   * reports through `onColumnLayoutChange`.
   */
  enableColumnReordering?: boolean;
  loading?: boolean;
  /**
   * Replaces the default empty message. The grid announces `labels.empty` when it is empty, not
   * this node, so set `labels.empty` to match your message. Pass `bare` to an `EmptyState` of your
   * own, so that it sits flat in the grid's card.
   */
  emptyState?: ReactNode;
  /**
   * Replaces the message shown when filters or search match nothing (by default a `bare`
   * `EmptyState` headed `labels.filteredEmpty`, with a Clear filters button). It receives the
   * grid's "clear filters and search" action. The grid announces `labels.filteredEmpty`. Pass
   * `bare` to an `EmptyState` of your own, as the default does, so that it sits flat in the grid's
   * card. A read-only query (a controlled `query` without `onQueryChange`) cannot be cleared, so
   * the action does nothing there: offer no button for it then, as the default does not.
   */
  filteredEmptyState?: (clearFilters: () => void) => ReactNode;
  /** The row density the grid starts with, until the user chooses one or saved settings set it. */
  density?: DataGridDensity;
  /**
   * The tallest the scrolling body grows before it scrolls, as a CSS length. Defaults to the
   * viewport height minus 16rem, which leaves room for a page header. Ignored when `fill` is set.
   */
  maxHeight?: string;
  fill?: boolean;
  hideFooter?: boolean;
  onRefresh?: () => void;
  refreshing?: boolean;
  highlightOnClick?: boolean;
  highlightedRowId?: string | null;
  onHighlightChange?: (rowId: string | null) => void;
  selectionMode?: 'none' | 'multiple';
  selectedRowIds?: string[];
  defaultSelectedRowIds?: string[];
  onSelectedRowIdsChange?: (rowIds: string[]) => void;
  isRowSelectable?: (row: Row) => boolean;
  onRowClick?: (row: Row, event: DataGridRowEvent) => void;
  onRowDoubleClick?: (row: Row, event: DataGridRowEvent) => void;
  onRowContextMenu?: (row: Row, event: DataGridRowEvent) => void;
  renderRowActions?: (row: Row) => ReactNode;
  rowActionsHeader?: ReactNode;
  renderExpandedRow?: (row: Row) => ReactNode;
  isRowExpandable?: (row: Row) => boolean;
  expandedRowIds?: string[];
  defaultExpandedRowIds?: string[];
  onExpandedRowIdsChange?: (rowIds: string[]) => void;
  /**
   * Turns on row dragging: a grip column after the checkbox and expand columns, with a grip on
   * every row to pick it up by. Called when rows are dropped onto a row, with that row and the rows
   * dragged: the selected rows, in the order shown, when the dragged row is selected, else that row
   * alone. Rows are dropped onto rows, never between them; the grid moves nothing, so the app
   * changes `rows` itself. Dropping onto a dragged row does nothing.
   */
  onRowDrop?: (target: Row, dragged: Row[]) => void;
  /**
   * Whether `target` takes the `dragged` rows, asked as they first move over it. The answer is kept
   * for the rest of that drag, so the row is asked once per drag. A row that refuses them shows no
   * drop outline and a drop on it calls nothing. Never asked of a dragged row. Defaults to true;
   * has no effect without `onRowDrop`.
   */
  canDropOnRow?: (target: Row, dragged: Row[]) => boolean;
  /**
   * Keeps the user's settings for this grid, by `gridId`: the column layout and density, saved as
   * they change them, and their saved filters. The grid loads them on mount, and applies the layout
   * and the default saved filter once, unless the user has already changed them. A controlled
   * `query` that starts with a value is replaced by the default saved filter on load, unless
   * `initialQuery` is passed too. Use `createBrowserGridStorage()`, or an adapter for the app's own
   * backend. It and `gridId` are read once, on mount: remount the grid with a `key` to change them.
   */
  storage?: DataGridStorage;
  /**
   * The grid could not load (`'load'`) or save (`'save'`) the user's settings. After a failed load
   * the grid saves nothing for the rest of its mount, so settings it could not read are never
   * overwritten; a failed save is undone and announced.
   */
  onSettingsError?: (error: unknown, action: 'load' | 'save') => void;
  /**
   * The app's own items for the grid's more menu, the toolbar's last button, which opens a menu
   * with Compact rows and Reset layout, then these: ungrouped ones first, then each `group` under
   * its label. Each item hears of the selected rows (else the highlighted row), the query and the
   * layout. The more button shows when this is non-empty, `storage` is given or Export is on.
   */
  moreMenuItems?: DataGridMenuItem<Row>[];
  /**
   * Adds Export to the more menu. In client mode it downloads `gridId.csv`: the selected rows if
   * any are selected, else every row that matches the query, in the order shown, with the visible
   * columns in the order they show. Columns with no text (a display column with neither a
   * `textValue` nor an accessor) are left out. In server mode the grid cannot see every row, so
   * Export calls `onExport` and does nothing else; without `onExport` it is not offered there.
   */
  enableExport?: boolean;
  /** Server mode's Export: what to export, for the app to fetch and save. Ignored in client mode. */
  onExport?: (request: DataGridExportRequest) => void;
  /**
   * Takes files dragged in from the desktop. While files are over the card, a dashed accent
   * overlay with a "Drop files" badge (`labels.dropFiles`) covers it, and a drop hands the files
   * over here. A drag of anything else (text, a link or an image from the page) does not trigger
   * it. The overlay is an enhancement for the pointer: keep an upload button as well, for people
   * who use the keyboard.
   */
  onFilesDrop?: (files: File[]) => void;
  labels?: Partial<DataGridLabels>;
}
