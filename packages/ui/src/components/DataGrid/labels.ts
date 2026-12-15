export interface DataGridLabels {
  toolbar: string;
  refresh: string;
  /** The search button's name; it is pressed while the search field shows. */
  search: string;
  /** The search field's name. */
  searchField: string;
  /** The search field's clear button. */
  clearSearch: string;
  /** The filters button's name; the count of active filters and search is in it from 1 up. */
  filters: (activeCount: number) => string;
  /** Names the All / Any switch that says how the column filters combine. */
  matchMode: string;
  matchAll: string;
  matchAny: string;
  /** Names a column's control in the filter strip. */
  filterBy: (columnName: string) => string;
  /** The choice filters' first item, which clears the filter, and their text with nothing chosen. */
  filterAll: string;
  /** A multi-select filter's text with more than one option chosen. */
  filterSelectedCount: (count: number) => string;
  /** A choice filter's list when what is typed matches no option. */
  filterNoOptions: string;
  /** The Columns button's name, which is pressed while its popover is open. */
  columns: string;
  /** The Columns popover's heading, which names it: the columns shown of every column. */
  columnsHeading: (visible: number, total: number) => string;
  /** The column list's search field, which shows from 10 columns up. */
  findColumn: string;
  /** The column list when what is typed matches no column. */
  noColumnsFound: string;
  /** Ends the column list: shows every column that can be hidden. */
  showAllColumns: string;
  /** Ends the column list: hides every column that can be hidden. */
  hideAllColumns: string;
  /** The body's message when every column is hidden; the grid announces it. */
  noVisibleColumns: string;
  /** Names a column's resize handle, a separator with its width as its value. */
  resizeColumn: (columnName: string) => string;
  /** The text a screen reader reads for a column's width, in CSS pixels. */
  columnWidth: (width: number) => string;
  /** Names a column's grip, the button that picks the column up to move it. */
  moveColumn: (columnName: string) => string;
  /** Describes every grip: how to move a column with the keyboard. */
  moveColumnInstructions: string;
  /**
   * Announced as a column is picked up. Positions count the columns that can move (the visible,
   * unpinned ones) from 1, and `count` is how many there are; the same in the three below.
   */
  columnPickedUp: (columnName: string, position: number, count: number) => string;
  /** Announced as a picked-up column moves over another column's place. */
  columnMovedOver: (columnName: string, position: number, count: number) => string;
  /** Announced as a column is dropped. */
  columnDropped: (columnName: string, position: number, count: number) => string;
  /** Announced as a move is cancelled, with the place the column is back at. */
  columnMoveCancelled: (columnName: string, position: number, count: number) => string;
  /** The grip column's header, which shows nothing but needs a name. */
  moveRowsColumn: string;
  /** Names a row's grip, the button that picks the row up to drop it onto another row. */
  moveRow: (rowLabel: string) => string;
  /** Describes every row grip: how to drop rows onto another row with the keyboard. */
  moveRowInstructions: string;
  /** Names the rows being dragged in the announcements: the row's label, or how many rows. */
  draggedRows: (rowLabel: string, count: number) => string;
  /** The count badge on the label that follows a drag of more than one row. */
  draggedCount: (count: number) => string;
  /** Announced as rows are picked up; `draggedRows` is what that key makes of them. */
  rowsPickedUp: (draggedRows: string) => string;
  /** Announced as picked-up rows move over a row that takes them. */
  rowDropTarget: (targetLabel: string) => string;
  /** Announced as picked-up rows move over a row that does not take them. */
  rowNoDropTarget: (targetLabel: string) => string;
  /** Announced as rows are dropped onto a row that takes them. */
  rowsDropped: (draggedRows: string, targetLabel: string) => string;
  /** Announced as a drag ends without a drop: cancelled, or over a row that does not take them. */
  rowMoveCancelled: (draggedRows: string) => string;
  rowCount: (count: number) => string;
  loadedRowCount: (loaded: number, total: number) => string;
  /** Client mode while filters or search are active: the rows shown of every row. */
  filteredRowCount: (shown: number, total: number) => string;
  /**
   * Announced, politely, once a change to the search or the filters has settled: how many rows it
   * found. In server mode it is the total the app gives, or else the rows loaded, with
   * `moreToLoad` set when the app says more are still to come.
   */
  resultCount: (count: number, moreToLoad: boolean) => string;
  selectedCount: (count: number) => string;
  loading: string;
  loadingMore: string;
  retry: string;
  empty: string;
  filteredEmpty: string;
  clearFilters: string;
  selectAll: string;
  selectRow: (rowLabel: string) => string;
  /** The expand column's header, which shows nothing but needs a name. */
  expandColumn: string;
  expandRow: (rowLabel: string) => string;
  rowActions: string;
  /** The more button's name; it opens the grid's menu, the toolbar's last button. */
  more: string;
  /** The more menu's item that opens the Save filter dialog; it comes first. */
  saveFilter: string;
  /** The more menu's checked item that switches the rows between compact and comfortable. */
  compactRows: string;
  /** The more menu's item that puts the column layout and density back to the defaults. */
  resetLayout: string;
  /** The more menu's item that exports the rows as a file, or asks the app to in server mode. */
  export: string;
  /** Announced once the column layout and density are back to the defaults. */
  layoutReset: string;
  /** Announced when the grid could not save a change to the user's settings and undid it. */
  settingsSaveFailed: string;
  /** The saved-filters button's name; it is pressed while its popover is open. */
  savedFilters: string;
  /** The saved-filters popover's heading. */
  savedFiltersHeading: string;
  /** The tag on the default saved filter. */
  defaultTag: string;
  /** Names a saved filter's toggle that makes it the default, pressed while it is. */
  useAsDefaultFor: (name: string) => string;
  /** Names a saved filter's delete button. */
  deleteSavedFilter: (name: string) => string;
  /** The Save filter dialog's heading. */
  saveFilterHeading: string;
  /** The Save filter dialog's name field. */
  filterName: string;
  /** The name field's error when Save is pressed with no name. */
  filterNameRequired: string;
  /** Under the name field while it matches a saved filter's name, ignoring case. */
  filterNameExists: (name: string) => string;
  /** The Save filter dialog's checkbox that makes the new filter the default. */
  useAsDefault: string;
  cancel: string;
  save: string;
  /** Announced once a filter is saved. */
  filterSaved: (name: string) => string;
  /** Announced as a saved filter is applied. */
  filterApplied: (name: string) => string;
  /** Announced once a saved filter is deleted. */
  filterDeleted: (name: string) => string;
  /** Announced once a saved filter is the default. */
  defaultFilterSet: (name: string) => string;
  /** Announced once no saved filter is the default. */
  defaultFilterCleared: string;
  /** The badge on the overlay shown while files are dragged over the card (`onFilesDrop`). */
  dropFiles: string;
}

const numberFormat = new Intl.NumberFormat('en-US');

export const defaultDataGridLabels: DataGridLabels = {
  toolbar: 'Grid tools',
  refresh: 'Refresh',
  search: 'Search',
  searchField: 'Search rows',
  clearSearch: 'Clear search',
  filters: (activeCount) => (activeCount === 0 ? 'Filters' : `Filters, ${activeCount} active`),
  matchMode: 'Match filters',
  matchAll: 'All',
  matchAny: 'Any',
  filterBy: (columnName) => `Filter by ${columnName}`,
  filterAll: 'All',
  filterSelectedCount: (count) => `${numberFormat.format(count)} selected`,
  filterNoOptions: 'No matching options',
  columns: 'Columns',
  columnsHeading: (visible, total) =>
    `Columns, ${numberFormat.format(visible)} of ${numberFormat.format(total)} shown`,
  findColumn: 'Find a column',
  noColumnsFound: 'No matching columns',
  showAllColumns: 'Show all',
  hideAllColumns: 'Hide all',
  noVisibleColumns: 'All columns are hidden.',
  resizeColumn: (columnName) => `Resize ${columnName}`,
  columnWidth: (width) => `${width} pixels`,
  moveColumn: (columnName) => `Move ${columnName}`,
  moveColumnInstructions:
    'To move a column, press Space to pick it up, use the arrow keys to move it, then press Space to drop it or Escape to cancel.',
  columnPickedUp: (columnName, position, count) =>
    `Picked up ${columnName}. Position ${numberFormat.format(position)} of ${numberFormat.format(count)}.`,
  columnMovedOver: (columnName, position, count) =>
    `${columnName} moved to position ${numberFormat.format(position)} of ${numberFormat.format(count)}.`,
  columnDropped: (columnName, position, count) =>
    `${columnName} dropped at position ${numberFormat.format(position)} of ${numberFormat.format(count)}.`,
  columnMoveCancelled: (columnName, position, count) =>
    `Move cancelled. ${columnName} is back at position ${numberFormat.format(position)} of ${numberFormat.format(count)}.`,
  moveRowsColumn: 'Move',
  moveRow: (rowLabel) => `Move ${rowLabel}`,
  moveRowInstructions:
    'To drop rows onto another row, press Space to pick them up, use the up and down arrow keys to choose a row, then press Space to drop them or Escape to cancel.',
  draggedRows: (rowLabel, count) => (count === 1 ? rowLabel : `${numberFormat.format(count)} rows`),
  draggedCount: (count) => numberFormat.format(count),
  rowsPickedUp: (draggedRows) => `Picked up ${draggedRows}.`,
  rowDropTarget: (targetLabel) => `Over ${targetLabel}.`,
  rowNoDropTarget: (targetLabel) => `Cannot drop on ${targetLabel}.`,
  rowsDropped: (draggedRows, targetLabel) => `Dropped ${draggedRows} on ${targetLabel}.`,
  rowMoveCancelled: (draggedRows) => `Cancelled moving ${draggedRows}.`,
  rowCount: (count) => `${numberFormat.format(count)} ${count === 1 ? 'row' : 'rows'}`,
  loadedRowCount: (loaded, total) =>
    `Showing ${numberFormat.format(loaded)} of ${numberFormat.format(total)} rows`,
  filteredRowCount: (shown, total) =>
    `${numberFormat.format(shown)} of ${numberFormat.format(total)} ${total === 1 ? 'row' : 'rows'}`,
  resultCount: (count, moreToLoad) =>
    moreToLoad
      ? `More than ${numberFormat.format(count)} rows found`
      : `${numberFormat.format(count)} ${count === 1 ? 'row' : 'rows'} found`,
  selectedCount: (count) => `${numberFormat.format(count)} selected`,
  loading: 'Loading rows…',
  loadingMore: 'Loading more rows…',
  retry: 'Try again',
  empty: 'No rows to show.',
  filteredEmpty: 'No rows match the search or filters.',
  clearFilters: 'Clear filters',
  selectAll: 'Select all rows',
  selectRow: (rowLabel) => `Select ${rowLabel}`,
  expandColumn: 'Details',
  expandRow: (rowLabel) => `Show details for ${rowLabel}`,
  rowActions: 'Actions',
  more: 'More',
  saveFilter: 'Save current filter…',
  compactRows: 'Compact rows',
  resetLayout: 'Reset layout',
  export: 'Export',
  layoutReset: 'Layout reset.',
  settingsSaveFailed: 'Couldn’t save your changes. They have been undone.',
  savedFilters: 'Saved filters',
  savedFiltersHeading: 'Saved filters',
  defaultTag: 'Default',
  useAsDefaultFor: (name) => `Use ${name} as my default`,
  deleteSavedFilter: (name) => `Delete ${name}`,
  saveFilterHeading: 'Save filter',
  filterName: 'Name',
  filterNameRequired: 'Enter a name.',
  filterNameExists: (name) => `A saved filter named “${name}” exists. Saving replaces it.`,
  useAsDefault: 'Use as my default',
  cancel: 'Cancel',
  save: 'Save',
  filterSaved: (name) => `Saved filter ${name}.`,
  filterApplied: (name) => `Applied saved filter ${name}.`,
  filterDeleted: (name) => `Deleted saved filter ${name}.`,
  defaultFilterSet: (name) => `${name} is now your default.`,
  defaultFilterCleared: 'No default filter.',
  dropFiles: 'Drop files',
};

/** The defaults with the given labels over them; a label given as undefined keeps its default. */
export function resolveDataGridLabels(labels: Partial<DataGridLabels> | undefined): DataGridLabels {
  const givenLabels = Object.entries(labels ?? {}).filter(([, label]) => label !== undefined);
  return { ...defaultDataGridLabels, ...Object.fromEntries(givenLabels) };
}
