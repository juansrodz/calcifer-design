import type { Meta, StoryObj } from '@storybook/react';
import { useEffect, useRef, useState } from 'react';
import { expect, userEvent, waitFor, within } from 'storybook/test';
import { Alert } from '../Alert/Alert';
import { Button } from '../Button/Button';
import { Dialog } from '../Dialog/Dialog';
import { Segmented } from '../Segmented/Segmented';
import { Switch } from '../Switch/Switch';
import { createBrowserGridStorage } from './browserGridStorage';
import { createDataGridColumnHelper, type DataGridColumnDef } from './columns';
import { DataGrid } from './DataGrid';
import {
  createFlakyGridStorage,
  createMockFileServer,
  createMockInventoryServer,
  filterableInventoryColumns,
  inventoryColumns,
  makeFileRows,
  makeInventoryRows,
  pinnedInventoryColumns,
  wideInventoryColumns,
  type FileRow,
  type InventoryRow,
} from './fixtures';
import { columnIdOf, emptyDataGridQuery } from './query';
import type {
  DataGridMenuItem,
  DataGridProps,
  DataGridQuery,
  DataGridSavedFilter,
  DataGridSettings,
  DataGridSnapshot,
} from './types';

const meta = {
  title: 'Data/DataGrid',
  component: DataGrid,
  args: {
    gridId: 'inventory-story',
    heading: 'Inventory',
    rows: makeInventoryRows(10),
    columns: inventoryColumns,
    getRowId: (row: InventoryRow) => row.id,
  },
} satisfies Meta<typeof DataGrid<InventoryRow>>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Basic: Story = {
  parameters: {
    docs: {
      description: {
        story: 'A client-mode grid: click a header to sort, and arrow keys move between cells.',
      },
    },
  },
};

export const Compact: Story = {
  parameters: {
    docs: {
      description: {
        story:
          'Compact density packs more rows into the same height and puts a title on cells that may be cut off.',
      },
    },
  },
  args: { heading: 'Compact inventory', density: 'compact' },
};

export const Loading: Story = {
  parameters: {
    docs: {
      description: {
        story:
          'While rows are on their way the grid shows skeleton rows and announces that it is loading.',
      },
    },
  },
  args: { heading: 'Loading inventory', rows: [], loading: true },
};

export const Empty: Story = {
  parameters: {
    docs: { description: { story: 'With no rows the grid says so, and announces it.' } },
  },
  args: { heading: 'Empty inventory', rows: [] },
};

export const WithRefresh: Story = {
  parameters: {
    docs: {
      description: {
        story: 'A toolbar with a refresh button and an app-supplied action beside it.',
      },
    },
  },
  args: {
    heading: 'Inventory with refresh',
    onRefresh: () => undefined,
    actions: <button type="button">Add item</button>,
  },
};

export const HighlightOnClick: Story = {
  parameters: {
    docs: {
      description: {
        story:
          'Click a row, or press Enter on it, to highlight it; do it again to clear the highlight.',
      },
    },
  },
  args: { heading: 'Inventory with a highlighted row', highlightOnClick: true },
};

export const Selection: Story = {
  parameters: {
    docs: {
      description: {
        story:
          'Checkboxes select rows. Shift and click selects a range, and the header checkbox selects every row.',
      },
    },
  },
  args: {
    heading: 'Inventory with checkbox selection',
    selectionMode: 'multiple',
    defaultSelectedRowIds: ['item-2', 'item-3'],
  },
};

export const SelectionWithLockedRows: Story = {
  parameters: {
    docs: {
      description: {
        story: 'A row the app rules out cannot be selected, and select-all skips it.',
      },
    },
  },
  args: {
    heading: 'Out of stock items cannot be selected',
    selectionMode: 'multiple',
    highlightOnClick: true,
    isRowSelectable: (row) => (row as InventoryRow).status !== 'out',
  },
};

export const RowActions: Story = {
  parameters: {
    docs: {
      description: {
        story:
          'A trailing column of controls for each row, kept in view when the grid scrolls sideways.',
      },
    },
  },
  args: {
    heading: 'Inventory with row actions',
    renderRowActions: (row) => (
      <Button size="sm" variant="ghost" aria-label={`Edit ${(row as InventoryRow).name}`}>
        Edit
      </Button>
    ),
  },
};

const pinnedRows = makeInventoryRows(10);

export const PinnedColumns: Story = {
  parameters: {
    docs: {
      description: {
        story:
          'Twelve columns in a card too narrow for them. SKU is pinned to the start and Status to the end, past the checkbox and row actions columns, and stay in view while the rest scroll sideways. A pinned column is always fixed: SKU has a size, Status takes 150px. In a view where the pinned columns, with the checkbox and row actions columns, would take more than half the width (a phone), SKU and Status scroll with the rest.',
      },
    },
  },
  render: () => (
    <div style={{ maxInlineSize: '56rem' }}>
      <DataGrid<InventoryRow>
        gridId="inventory-pinned-story"
        heading="Inventory with pinned columns"
        rows={pinnedRows}
        columns={pinnedInventoryColumns}
        getRowId={(row) => row.id}
        selectionMode="multiple"
        renderRowActions={(row) => (
          <Button size="sm" variant="ghost" aria-label={`Edit ${row.name}`}>
            Edit
          </Button>
        )}
      />
    </div>
  ),
};

function InventoryDetails({ row }: { row: InventoryRow }) {
  return (
    <dl style={{ display: 'flex', gap: 'var(--space-6)', margin: 0 }}>
      <div>
        <dt>Location</dt>
        <dd style={{ margin: 0 }}>{row.location}</dd>
      </div>
      <div>
        <dt>Last updated</dt>
        <dd style={{ margin: 0 }}>{row.updated}</dd>
      </div>
    </dl>
  );
}

export const Expandable: Story = {
  parameters: {
    docs: {
      description: {
        story:
          'Rows with a toggle open a detail panel beneath them, here beside selection and row actions.',
      },
    },
  },
  args: {
    heading: 'Inventory with details',
    selectionMode: 'multiple',
    defaultExpandedRowIds: ['item-2'],
    isRowExpandable: (row) => (row as InventoryRow).status !== 'out',
    renderExpandedRow: (row) => <InventoryDetails row={row as InventoryRow} />,
    renderRowActions: (row) => (
      <Button size="sm" variant="ghost" aria-label={`Edit ${(row as InventoryRow).name}`}>
        Edit
      </Button>
    ),
  },
};

const largeRows = makeInventoryRows(5000);

export const Large: Story = {
  parameters: {
    docs: {
      description: {
        story:
          'Five thousand rows in a scrolling body that only renders the rows in view; the header stays put.',
      },
    },
  },
  args: { heading: 'Large inventory', rows: largeRows, maxHeight: '25rem' },
};

export const FillsItsParent: Story = {
  parameters: {
    docs: {
      description: {
        story: 'With fill set the grid takes the height of its parent instead of a maximum height.',
      },
    },
  },
  args: { heading: 'Fills its parent', rows: largeRows, fill: true },
  decorators: [
    (StoryComponent) => (
      <div style={{ height: '30rem' }}>
        <StoryComponent />
      </div>
    ),
  ],
};

const filteringRows = makeInventoryRows(240);

export const Filtering: Story = {
  parameters: {
    docs: {
      description: {
        story:
          'The filters button opens a filter under each filterable column. The footer counts the rows that match, and select-all selects only them.',
      },
    },
  },
  render: () => (
    <DataGrid<InventoryRow>
      gridId="inventory-filtering-story"
      heading="Inventory with filters"
      rows={filteringRows}
      columns={filterableInventoryColumns}
      getRowId={(row) => row.id}
      selectionMode="multiple"
      maxHeight="25rem"
    />
  ),
};

export const Search: Story = {
  parameters: {
    docs: {
      description: {
        story:
          'The search button opens a search field; rows narrow 400ms after typing stops, or at once on Enter. `*` stands for any run of characters and `?` for one, so "hex*(2?)" finds the hex bolts of the twentieth to the twenty-fourth batch. Escape clears the field, and closes it once it is empty.',
      },
    },
  },
  render: () => (
    <DataGrid<InventoryRow>
      gridId="inventory-search-story"
      heading="Inventory with search"
      rows={filteringRows}
      columns={filterableInventoryColumns}
      getRowId={(row) => row.id}
      selectionMode="multiple"
      enableSearch
      maxHeight="25rem"
    />
  ),
};

export const ColumnHiding: Story = {
  parameters: {
    docs: {
      description: {
        story:
          'The Columns button lists every column with a checkbox: uncheck one to hide it, check it to bring it back. Hiding changes only what shows: a filter or sort on a hidden column still applies.',
      },
    },
  },
  args: { heading: 'Inventory with hideable columns', enableColumnHiding: true },
};

export const ManyColumns: Story = {
  parameters: {
    docs: {
      description: {
        story:
          'From 10 columns the column list has a search field, which finds a column by any part of its name. Show all and Hide all end the list. The columns can be resized as well, and moved by the grip before each label.',
      },
    },
  },
  render: () => (
    <DataGrid<InventoryRow>
      gridId="inventory-many-columns-story"
      heading="Inventory with many columns"
      rows={makeInventoryRows(10)}
      columns={wideInventoryColumns}
      getRowId={(row) => row.id}
      enableColumnHiding
      enableColumnResizing
      enableColumnReordering
    />
  ),
};

export const ResizableColumns: Story = {
  parameters: {
    docs: {
      description: {
        story:
          'Drag the edge of a column header to resize it, or focus a header, press F2 and use the arrow keys: 10 pixels at a time, 50 with Shift, and Home gives up the width you set. Name starts at a width of its own; the other columns size to their content until you resize them.',
      },
    },
  },
  args: {
    heading: 'Inventory with resizable columns',
    enableColumnResizing: true,
    initialColumnLayout: { widths: { name: 240 } },
  },
};

export const ReorderableColumns: Story = {
  parameters: {
    docs: {
      description: {
        story:
          'Each header has a grip before its label, shown on hover or focus: drag it to move the column, or press F2 on the header, then Space on the grip, the arrow keys to move the column and Space to drop it (Escape cancels). Each step is announced, and the rows follow on the drop.',
      },
    },
  },
  args: { heading: 'Inventory with reorderable columns', enableColumnReordering: true },
};

export const ViewAllLink: Story = {
  parameters: {
    docs: {
      description: {
        story:
          'Shows how a "view all" link opens a filtered grid: the link sets the initial query, here items named "box" in two categories, sorted by quantity.',
      },
    },
  },
  render: () => (
    <DataGrid<InventoryRow>
      gridId="inventory-view-all-story"
      heading="Box items"
      rows={filteringRows}
      columns={filterableInventoryColumns}
      getRowId={(row) => row.id}
      maxHeight="25rem"
      initialQuery={{
        filters: { name: 'box', category: ['Packaging', 'Fasteners'] },
        sorting: [{ id: 'quantity', desc: false }],
      }}
    />
  ),
};

export const FilteredEmpty: Story = {
  parameters: {
    docs: {
      description: {
        story:
          'When the filters match no row the grid says so, and its Clear filters button brings the rows back.',
      },
    },
  },
  render: () => (
    <DataGrid<InventoryRow>
      gridId="inventory-filtered-empty-story"
      heading="Inventory filtered to nothing"
      rows={filteringRows}
      columns={filterableInventoryColumns}
      getRowId={(row) => row.id}
      maxHeight="25rem"
      initialQuery={{ filters: { name: 'Anvil' } }}
    />
  ),
};

const stockTabs = [
  { value: 'all', label: 'All stock' },
  { value: 'low', label: 'Low' },
  { value: 'out', label: 'Out' },
];

/**
 * An app with tabs of its own over the grid. The tabs set the Status column's filter through a
 * controlled query, so the column declares its filter and the grid's own filter controls stay off.
 */
function TabsOverGrid() {
  const [query, setQuery] = useState<DataGridQuery>(emptyDataGridQuery);
  const status = query.filters.status;
  return (
    <div style={{ display: 'grid', gap: 'var(--space-3)' }}>
      {/* Tabs take their own width, not the column's. */}
      <div style={{ justifySelf: 'start' }}>
        <Segmented
          aria-label="Stock"
          options={stockTabs}
          value={typeof status === 'string' ? status : 'all'}
          onValueChange={(value) =>
            setQuery({ ...query, filters: value === 'all' ? {} : { status: value } })
          }
        />
      </div>
      <DataGrid<InventoryRow>
        gridId="inventory-filters-off-story"
        heading="Inventory by stock"
        rows={filteringRows}
        columns={filterableInventoryColumns}
        getRowId={(row) => row.id}
        maxHeight="25rem"
        enableFilters={false}
        enableSearch
        query={query}
        onQueryChange={setQuery}
      />
    </div>
  );
}

export const FiltersOff: Story = {
  parameters: {
    docs: {
      description: {
        story:
          "`enableFilters={false}`: the app's own tabs set the Status filter through a controlled query. The column still declares its filter, so the grid matches it, but the grid draws no filters button, filter strip or All / Any switch. The search stays.",
      },
    },
  },
  render: () => <TabsOverGrid />,
};

/**
 * The grid with a line under it that shows what its live region last said, which is otherwise
 * visible only to a screen reader.
 */
function AnnouncedResultsGrid() {
  const frameRef = useRef<HTMLDivElement>(null);
  const [lastAnnouncement, setLastAnnouncement] = useState('');
  useEffect(() => {
    const region = frameRef.current?.querySelector('[role="status"]');
    if (!region) return;
    const observer = new MutationObserver(() => {
      if (region.textContent) setLastAnnouncement(region.textContent);
    });
    observer.observe(region, { childList: true, characterData: true, subtree: true });
    return () => observer.disconnect();
  }, []);
  return (
    <div ref={frameRef} style={{ display: 'grid', gap: 'var(--space-3)' }}>
      <DataGrid<InventoryRow>
        gridId="inventory-announcement-story"
        heading="Inventory that announces its results"
        rows={filteringRows}
        columns={filterableInventoryColumns}
        getRowId={(row) => row.id}
        maxHeight="25rem"
        enableSearch
      />
      {/* The region itself is what a screen reader hears; this copy is for the eye only. */}
      <p aria-hidden="true" style={{ margin: 0, color: 'var(--color-text-muted)' }}>
        Last announced: {lastAnnouncement || 'nothing yet'}
      </p>
    </div>
  );
}

export const ResultAnnouncement: Story = {
  parameters: {
    docs: {
      description: {
        story:
          "Once a search or filter change settles (500ms after the last one, after the search's own 400ms), the grid announces how many rows it found, politely, through its live region (`labels.resultCount`). It says nothing on the first render, for a sort, or for rows that arrive under the same query. The line under the grid shows the last announcement.",
      },
    },
  },
  render: () => <AnnouncedResultsGrid />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole('button', { name: 'Search' }));
    await userEvent.keyboard('washer');
    await waitFor(() => expect(canvas.getByRole('status')).toHaveTextContent('24 rows found'), {
      timeout: 3000,
    });
  },
};

interface StoryLogLine {
  id: number;
  text: string;
}

/** Lines an app has logged, newest first, so a story can show what its callbacks heard. */
function useStoryLog(limit = 4) {
  const [lines, setLines] = useState<StoryLogLine[]>([]);
  const nextIdRef = useRef(0);
  const log = (text: string) => {
    nextIdRef.current += 1;
    const line = { id: nextIdRef.current, text };
    setLines((current) => [line, ...current].slice(0, limit));
  };
  return { lines, log };
}

function StoryLog({ label, lines }: { label: string; lines: StoryLogLine[] }) {
  return (
    <div
      role="log"
      aria-label={label}
      style={{ display: 'grid', gap: 'var(--space-1)', color: 'var(--color-text-muted)' }}
    >
      {lines.length === 0 ? (
        <p style={{ margin: 0 }}>Nothing yet.</p>
      ) : (
        lines.map((line) => (
          <p key={line.id} style={{ margin: 0 }}>
            {line.text}
          </p>
        ))
      )}
    </div>
  );
}

const savedFiltersPrefix = 'storybook-data-grid:';
const savedFiltersGridId = 'inventory-saved-filters-story';
const filterableColumnIds = filterableInventoryColumns.flatMap(
  (column) => columnIdOf(column) ?? [],
);

const seededFilters: DataGridSavedFilter[] = [
  {
    id: 'low-stock',
    name: 'Low stock',
    query: {
      ...emptyDataGridQuery,
      filters: { status: 'low' },
      sorting: [{ id: 'quantity', desc: false }],
    },
    layout: { order: filterableColumnIds, widths: {}, hidden: [], density: 'comfortable' },
    isDefault: true,
  },
  {
    id: 'packaging-boxes',
    name: 'Packaging boxes',
    query: { ...emptyDataGridQuery, filters: { name: 'box', category: ['Packaging'] } },
    layout: {
      order: filterableColumnIds,
      widths: {},
      hidden: ['location', 'updated'],
      density: 'compact',
    },
    isDefault: false,
  },
];

/** Puts the story's two saved filters in the browser's storage, so every visit starts from them. */
function seedSavedFilters() {
  const settings: DataGridSettings = { version: 1, layout: null, savedFilters: seededFilters };
  try {
    window.localStorage.setItem(
      `${savedFiltersPrefix}${savedFiltersGridId}`,
      JSON.stringify(settings),
    );
  } catch {
    // Storage that refuses a write is the grid's to report; the story still draws.
  }
}

function SavedFiltersGrid() {
  const [storage] = useState(() => {
    seedSavedFilters();
    return createBrowserGridStorage({ keyPrefix: savedFiltersPrefix });
  });
  return (
    <DataGrid<InventoryRow>
      gridId={savedFiltersGridId}
      heading="Inventory with saved filters"
      rows={filteringRows}
      columns={filterableInventoryColumns}
      getRowId={(row) => row.id}
      maxHeight="25rem"
      enableSearch
      enableColumnHiding
      enableColumnResizing
      storage={storage}
    />
  );
}

export const SavedFilters: Story = {
  parameters: {
    docs: {
      description: {
        story:
          "Filters saved in the browser, under a prefix of this story only. Two are saved and Low stock is the default, so the grid opens on it. The saved filters button (the bookmark) applies, defaults or deletes one; the more menu saves the current filter, switches compact rows and resets the layout. A filter keeps its query and the column layout, density included. Browser storage is not tied to a user: on a shared device put the signed-in user's id in `keyPrefix`.",
      },
    },
  },
  render: () => <SavedFiltersGrid />,
};

const needsRows = (snapshot: DataGridSnapshot<InventoryRow>) => snapshot.rows.length === 0;

function MoreMenuGrid() {
  const { lines, log } = useStoryLog();
  const moreMenuItems: DataGridMenuItem<InventoryRow>[] = [
    {
      id: 'copy-skus',
      label: 'Copy SKUs',
      disabled: needsRows,
      onSelect: (snapshot) =>
        log(`Copied ${snapshot.rows.map((row) => row.sku).join(', ') || 'no SKUs'}.`),
    },
    {
      id: 'reorder',
      group: 'Selected rows',
      label: 'Mark for reorder',
      disabled: needsRows,
      onSelect: (snapshot) => log(`Marked ${snapshot.rowIds.length} rows for reorder.`),
    },
    {
      id: 'delete',
      group: 'Selected rows',
      label: 'Delete rows',
      tone: 'danger',
      disabled: needsRows,
      onSelect: (snapshot) =>
        log(`Would delete ${snapshot.rowIds.length} rows. Nothing is deleted here.`),
    },
  ];
  return (
    <div style={{ display: 'grid', gap: 'var(--space-3)' }}>
      <DataGrid<InventoryRow>
        gridId="inventory-more-menu-story"
        heading="Inventory with a more menu"
        rows={filteringRows}
        columns={filterableInventoryColumns}
        getRowId={(row) => row.id}
        maxHeight="25rem"
        selectionMode="multiple"
        defaultSelectedRowIds={['item-2', 'item-3']}
        moreMenuItems={moreMenuItems}
      />
      <StoryLog label="Menu log" lines={lines} />
    </div>
  );
}

export const MoreMenu: Story = {
  parameters: {
    docs: {
      description: {
        story:
          "The more button, last in the toolbar, opens Compact rows and Reset layout, then the app's own items: one ungrouped, and two under a Selected rows group, one of them dangerous. Each item hears of the selected rows, else the highlighted row; the items that need rows are disabled while none are selected. The log under the grid shows what each item received.",
      },
    },
  },
  render: () => <MoreMenuGrid />,
};

const exportColumnHelper = createDataGridColumnHelper<InventoryRow>();

// A number below zero starts with a minus, so the export guards it like any other formula.
const exportColumns = exportColumnHelper.columns([
  exportColumnHelper.accessor('sku', { header: 'SKU' }),
  exportColumnHelper.accessor('name', { header: 'Name' }),
  exportColumnHelper.accessor('category', { header: 'Category' }),
  exportColumnHelper.accessor('quantity', { header: 'Quantity' }),
  exportColumnHelper.accessor((row) => row.quantity - row.reorderLevel, {
    id: 'overReorder',
    header: 'Over reorder level',
  }),
  exportColumnHelper.accessor('notes', { header: 'Notes' }),
]);

export const Export: Story = {
  parameters: {
    docs: {
      description: {
        story:
          "Export in the more menu downloads `inventory-export-story.csv`: the selected rows, else every row (in a grid with filters or search, every row that matches them), in the order shown, with the visible columns in the order they show. Select a few rows or hide a column to see the file change. A cell that starts with `=`, `+`, `-` or `@` gets a leading apostrophe so a spreadsheet does not run it, which makes a negative number such as -5 the text '-5. A column whose values are not text, numbers or booleans needs a `textValue`, or it exports empty.",
      },
    },
  },
  render: () => (
    <DataGrid<InventoryRow>
      gridId="inventory-export-story"
      heading="Inventory with export"
      rows={filteringRows}
      columns={exportColumns}
      getRowId={(row) => row.id}
      maxHeight="25rem"
      selectionMode="multiple"
      enableColumnHiding
      enableExport
    />
  ),
};

const serverPageSize = 50;

interface ServerModeGridProps {
  gridId: string;
  heading: string;
  columns?: DataGridColumnDef<InventoryRow, unknown>[];
  enableSearch?: boolean;
  /** Turns on resizing, reordering and hiding together. */
  enableColumnControls?: boolean;
  /** Further props for the grid, such as saving and export. */
  gridProps?: Partial<DataGridProps<InventoryRow>>;
}

/** An app's side of server mode: it holds the loaded rows and answers the grid's two callbacks. */
function ServerModeGrid({
  gridId,
  heading,
  columns = inventoryColumns,
  enableSearch,
  enableColumnControls,
  gridProps,
}: ServerModeGridProps) {
  const [server] = useState(() =>
    createMockInventoryServer({
      total: 240,
      pageSize: serverPageSize,
      delayMs: 150,
      failOnPage: 2,
    }),
  );
  const [rows, setRows] = useState<InventoryRow[]>([]);
  const [total, setTotal] = useState<number | undefined>(undefined);
  const [loadingMore, setLoadingMore] = useState(false);
  const [loadError, setLoadError] = useState<string | undefined>(undefined);
  const queryRef = useRef<DataGridQuery>(emptyDataGridQuery);
  // Pages the app has loaded for the current query, and which query that is: a response to an
  // earlier query is dropped.
  const nextPageRef = useRef(0);
  const queryNumberRef = useRef(0);

  const loadPage = async (page: number) => {
    const queryNumber = queryNumberRef.current;
    setLoadError(undefined);
    setLoadingMore(true);
    try {
      const result = await server.fetchPage({ page, query: queryRef.current });
      if (queryNumber !== queryNumberRef.current) return;
      setRows((loaded) => (page === 0 ? result.rows : [...loaded, ...result.rows]));
      setTotal(result.total);
      nextPageRef.current = page + 1;
    } catch {
      if (queryNumber !== queryNumberRef.current) return;
      setLoadError('Could not load rows');
    } finally {
      if (queryNumber === queryNumberRef.current) setLoadingMore(false);
    }
  };

  useEffect(() => {
    // The first page, once the story is on screen.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadPage(0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleQueryChange = (query: DataGridQuery) => {
    queryRef.current = query;
    queryNumberRef.current += 1;
    void loadPage(0);
  };

  return (
    <DataGrid<InventoryRow>
      gridId={gridId}
      heading={heading}
      rows={rows}
      columns={columns}
      getRowId={(row) => row.id}
      mode="server"
      enableSearch={enableSearch}
      enableColumnResizing={enableColumnControls}
      enableColumnReordering={enableColumnControls}
      enableColumnHiding={enableColumnControls}
      maxHeight="25rem"
      loading={total === undefined && loadError === undefined}
      totalRowCount={total}
      hasMore={total === undefined || rows.length < total}
      loadingMore={loadingMore}
      loadError={loadError}
      onLoadMore={() => void loadPage(nextPageRef.current)}
      onQueryChange={handleQueryChange}
      {...gridProps}
    />
  );
}

export const ServerMode: Story = {
  parameters: {
    docs: {
      description: {
        story:
          'Rows come from a mock back end, fifty at a time, as the user scrolls. Sorting asks the server again, and the third page fails once to show the retry.',
      },
    },
  },
  render: () => <ServerModeGrid gridId="inventory-server-story" heading="Server inventory" />,
};

export const ServerFindingRows: Story = {
  parameters: {
    docs: {
      description: {
        story:
          'Server mode with filters: each change asks the mock back end for the first page of matching rows, and the footer counts every match.',
      },
    },
  },
  render: () => (
    <ServerModeGrid
      gridId="inventory-server-filters-story"
      heading="Server inventory with filters"
      columns={filterableInventoryColumns}
      enableSearch
    />
  ),
};

export const ServerColumns: Story = {
  parameters: {
    docs: {
      description: {
        story:
          'Server mode with every column control: resize, move and hide columns, with SKU and Status pinned. The layout is the view, not the query, so none of it asks the mock back end again or reloads the rows.',
      },
    },
  },
  render: () => (
    <div style={{ maxInlineSize: '40rem' }}>
      <ServerModeGrid
        gridId="inventory-server-columns-story"
        heading="Server inventory with column controls"
        columns={pinnedInventoryColumns}
        enableColumnControls
      />
    </div>
  ),
};

function ServerSavingGrid() {
  const { lines, log } = useStoryLog();
  // Every third save is refused, and the grid undoes that change and says so.
  const [storage] = useState(() => createFlakyGridStorage({ failEvery: 3, delayMs: 300 }));
  return (
    <div style={{ display: 'grid', gap: 'var(--space-3)' }}>
      <ServerModeGrid
        gridId="inventory-server-saving-story"
        heading="Server inventory that saves"
        columns={filterableInventoryColumns}
        enableSearch
        enableColumnControls
        gridProps={{
          storage,
          enableExport: true,
          selectionMode: 'multiple',
          onSettingsError: (error, action) =>
            log(
              `Could not ${action} the settings: ${error instanceof Error ? error.message : String(error)}.`,
            ),
          onExport: (request) =>
            log(
              `Export asked for ${request.selectedRowIds.length} selected rows, ${request.columns.length} columns, query ${JSON.stringify(request.query)}.`,
            ),
        }}
      />
      <StoryLog label="Settings and export log" lines={lines} />
    </div>
  );
}

export const ServerSaving: Story = {
  parameters: {
    docs: {
      description: {
        story:
          "Server mode with saving and export. The grid's settings go to an in-memory back end that takes 300ms and refuses every third save: change the density, move a column or save a filter three times and the third is undone and announced. Export, which the grid cannot do without every row, calls `onExport` with the query, the selected row ids and the visible columns; the log under the grid shows both.",
      },
    },
  },
  render: () => <ServerSavingGrid />,
};

const fileColumnHelper = createDataGridColumnHelper<FileRow>();

/** A file's size, or what a folder holds once it holds something. */
function sizeText(row: FileRow): string {
  if (row.kind === 'file') {
    return `${Math.max(1, Math.round(row.size / 1024)).toLocaleString('en-US')} KB`;
  }
  return row.itemCount === 0 ? '—' : filesText(row.itemCount);
}

function filesText(count: number): string {
  return count === 1 ? '1 file' : `${count.toLocaleString('en-US')} files`;
}

const fileColumns = fileColumnHelper.columns([
  fileColumnHelper.accessor('name', { header: 'Name' }),
  fileColumnHelper.accessor('kind', { header: 'Kind' }),
  fileColumnHelper.accessor('size', {
    header: 'Size',
    cell: (context) => sizeText(context.row.original),
    textValue: (row) => (row.kind === 'folder' ? '' : String(row.size)),
  }),
  fileColumnHelper.accessor('modified', { header: 'Modified' }),
]);

const fileRows = makeFileRows(40);

/** A file list: double click a row, or use its Open button, to open it. */
function FileListGrid() {
  const [opened, setOpened] = useState<string | undefined>(undefined);
  return (
    <div>
      <DataGrid<FileRow>
        gridId="file-list-story"
        heading="Files"
        rows={fileRows}
        columns={fileColumns}
        getRowId={(row) => row.id}
        maxHeight="25rem"
        highlightOnClick
        onRowDoubleClick={(row) => setOpened(row.name)}
        renderRowActions={(row) => (
          <Button
            size="sm"
            variant="ghost"
            aria-label={`Open ${row.name}`}
            onClick={() => setOpened(row.name)}
          >
            Open
          </Button>
        )}
      />
      <p role="status">{opened === undefined ? 'Nothing opened yet.' : `Opened ${opened}.`}</p>
    </div>
  );
}

export const FileList: Story = {
  parameters: {
    docs: {
      description: {
        story:
          'Files and folders: click to highlight a row, double click to open it, or use its Open button.',
      },
    },
  },
  render: () => <FileListGrid />,
};

const isFile = (row: FileRow) => row.kind === 'file';
const isFolder = (row: FileRow) => row.kind === 'folder';

/** Only files move: a folder moved into another would take its files with it. */
const movesFiles = (rows: FileRow[]) => rows.length > 0 && rows.every(isFile);
const takesFiles = (target: FileRow, dragged: FileRow[]) => isFolder(target) && movesFiles(dragged);

/** The rows with `files` gone from them, and `folder` counting them. */
function withFilesMoved(rows: FileRow[], files: FileRow[], folder: FileRow): FileRow[] {
  const movedIds = new Set(files.map((file) => file.id));
  return rows
    .filter((row) => !movedIds.has(row.id))
    .map((row) =>
      row.id === folder.id ? { ...row, itemCount: row.itemCount + files.length } : row,
    );
}

/** The row ids that are not among `files`. */
function idsWithout(rowIds: string[], files: FileRow[]): string[] {
  const fileIds = new Set(files.map((file) => file.id));
  return rowIds.filter((rowId) => !fileIds.has(rowId));
}

function DragRowsToFoldersGrid() {
  const [rows, setRows] = useState(() => makeFileRows(40));
  const [selectedRowIds, setSelectedRowIds] = useState(['entry-2', 'entry-3']);
  const [message, setMessage] = useState('Nothing moved yet.');
  // The files the Move to dialog is choosing a folder for, kept while it closes.
  const [filesToMove, setFilesToMove] = useState<FileRow[]>([]);
  const [moveDialogOpen, setMoveDialogOpen] = useState(false);

  const moveFiles = (files: FileRow[], folder: FileRow) => {
    setRows((current) => withFilesMoved(current, files, folder));
    setSelectedRowIds((current) => idsWithout(current, files));
    setMessage(`Moved ${filesText(files.length)} to ${folder.name}.`);
  };

  const moreMenuItems: DataGridMenuItem<FileRow>[] = [
    {
      id: 'move-to',
      label: 'Move to…',
      disabled: (snapshot) => !movesFiles(snapshot.rows),
      onSelect: (snapshot) => {
        setFilesToMove(snapshot.rows);
        setMoveDialogOpen(true);
      },
    },
  ];

  return (
    <div style={{ display: 'grid', gap: 'var(--space-3)' }}>
      <DataGrid<FileRow>
        gridId="drag-rows-to-folders-story"
        heading="Files"
        rows={rows}
        columns={fileColumns}
        getRowId={(row) => row.id}
        maxHeight="25rem"
        selectionMode="multiple"
        selectedRowIds={selectedRowIds}
        onSelectedRowIdsChange={setSelectedRowIds}
        highlightOnClick
        canDropOnRow={takesFiles}
        onRowDrop={(folder, files) => moveFiles(files, folder)}
        moreMenuItems={moreMenuItems}
      />
      <p role="status">{message}</p>
      <Dialog
        open={moveDialogOpen}
        onOpenChange={setMoveDialogOpen}
        heading="Move to"
        description={`Choose a folder for ${filesText(filesToMove.length)}.`}
      >
        <div style={{ display: 'grid' }}>
          {rows.filter(isFolder).map((folder) => (
            <Button
              key={folder.id}
              variant="row"
              onClick={() => {
                moveFiles(filesToMove, folder);
                setMoveDialogOpen(false);
              }}
            >
              {folder.name}
            </Button>
          ))}
        </div>
      </Dialog>
    </div>
  );
}

export const DragRowsToFolders: Story = {
  parameters: {
    docs: {
      description: {
        story:
          'Drag a file, or the selected files, by its grip onto a folder: the folder outlines while the files are over it, and a drop moves them out of the list into its count. Folders take files only; over a file the drag shows no outline and a drop does nothing. From the keyboard, arrow into the grip cell and press Enter to reach the grip, Space to pick up, the up and down arrows to choose a folder and Space to drop; Escape cancels. The More menu\'s "Move to…" moves the selected files, else the highlighted one, to a folder picked in a dialog.',
      },
    },
  },
  render: () => <DragRowsToFoldersGrid />,
};

function DropFilesGrid() {
  const [rows, setRows] = useState(() => makeFileRows(8));
  const [message, setMessage] = useState('No files added yet.');
  const nextIdRef = useRef(0);
  const inputRef = useRef<HTMLInputElement>(null);

  const addFiles = (files: File[]) => {
    if (files.length === 0) return;
    const added = files.map((file): FileRow => {
      nextIdRef.current += 1;
      return {
        id: `dropped-${nextIdRef.current}`,
        name: file.name,
        kind: 'file',
        size: file.size,
        modified: new Date(file.lastModified).toISOString().slice(0, 10),
        itemCount: 0,
      };
    });
    setRows((current) => [...added, ...current]);
    setMessage(`Added ${files.map((file) => file.name).join(', ')}.`);
  };

  return (
    <div style={{ display: 'grid', gap: 'var(--space-3)' }}>
      <DataGrid<FileRow>
        gridId="drop-files-story"
        heading="Files"
        rows={rows}
        columns={fileColumns}
        getRowId={(row) => row.id}
        onFilesDrop={addFiles}
        actions={
          <>
            <input
              ref={inputRef}
              type="file"
              multiple
              hidden
              onChange={(event) => {
                addFiles(Array.from(event.target.files ?? []));
                // So choosing the same file again still changes the input.
                event.target.value = '';
              }}
            />
            <Button size="sm" variant="secondary" onClick={() => inputRef.current?.click()}>
              Upload
            </Button>
          </>
        }
      />
      <p role="status">{message}</p>
    </div>
  );
}

export const DropFiles: Story = {
  parameters: {
    docs: {
      description: {
        story:
          'Drag files from the desktop onto the card: a dashed overlay with a "Drop files" badge covers it while they are over it, and a drop adds them to the top of the list. Dragging text, a link or an image from the page shows nothing. The Upload button, with its file input, is the way in for the keyboard.',
      },
    },
  },
  render: () => <DropFilesGrid />,
};

const serverFilePageSize = 50;

function ServerDragRowsGrid() {
  const [server] = useState(() => createMockFileServer({ total: 120, delayMs: 400 }));
  const [rows, setRows] = useState<FileRow[]>([]);
  const [total, setTotal] = useState<number | undefined>(undefined);
  const [loadingMore, setLoadingMore] = useState(false);
  const [loadError, setLoadError] = useState<string | undefined>(undefined);
  const [selectedRowIds, setSelectedRowIds] = useState<string[]>([]);
  const [movesFail, setMovesFail] = useState(false);
  const [moving, setMoving] = useState(false);
  const [moveError, setMoveError] = useState<string | undefined>(undefined);
  const [message, setMessage] = useState('Nothing moved yet.');
  // How many rows the app holds, so the next page starts after them even as moves shorten the list.
  const loadedCountRef = useRef(0);

  const loadMore = async () => {
    setLoadError(undefined);
    setLoadingMore(true);
    try {
      const page = await server.fetchRows({
        offset: loadedCountRef.current,
        limit: serverFilePageSize,
      });
      loadedCountRef.current += page.rows.length;
      setRows((loaded) => [...loaded, ...page.rows]);
      setTotal(page.total);
    } catch {
      setLoadError('Could not load files');
    } finally {
      setLoadingMore(false);
    }
  };

  useEffect(() => {
    // The first page, once the story is on screen.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadMore();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const moveFiles = async (files: FileRow[], folder: FileRow) => {
    setMoveError(undefined);
    setMoving(true);
    setMessage(`Moving ${filesText(files.length)} to ${folder.name}…`);
    try {
      await server.moveRows({ rowIds: files.map((file) => file.id), folderId: folder.id });
    } catch (error) {
      // The rows stay where they were: only the server's answer moves them.
      setMoveError(
        `Could not move ${filesText(files.length)} to ${folder.name}: ${error instanceof Error ? error.message : String(error)}.`,
      );
      setMessage('Nothing moved.');
      return;
    } finally {
      setMoving(false);
    }
    loadedCountRef.current -= files.length;
    setRows((current) => withFilesMoved(current, files, folder));
    setTotal((current) => (current === undefined ? current : current - files.length));
    setSelectedRowIds((current) => idsWithout(current, files));
    setMessage(`Moved ${filesText(files.length)} to ${folder.name}.`);
  };

  return (
    <div style={{ display: 'grid', gap: 'var(--space-3)' }}>
      <Switch
        label="The server refuses moves"
        checked={movesFail}
        onCheckedChange={(refuses) => {
          setMovesFail(refuses);
          server.setMovesFail(refuses);
        }}
      />
      {moveError === undefined ? null : (
        <Alert tone="danger" announce onDismiss={() => setMoveError(undefined)}>
          {moveError}
        </Alert>
      )}
      <DataGrid<FileRow>
        gridId="server-drag-rows-story"
        heading="Server files"
        rows={rows}
        columns={fileColumns}
        getRowId={(row) => row.id}
        mode="server"
        maxHeight="25rem"
        selectionMode="multiple"
        selectedRowIds={selectedRowIds}
        onSelectedRowIdsChange={setSelectedRowIds}
        loading={total === undefined && loadError === undefined}
        totalRowCount={total}
        hasMore={total === undefined || rows.length < total}
        loadingMore={loadingMore}
        loadError={loadError}
        onLoadMore={() => void loadMore()}
        canDropOnRow={(folder, files) => !moving && takesFiles(folder, files)}
        onRowDrop={(folder, files) => void moveFiles(files, folder)}
      />
      <p role="status">{message}</p>
    </div>
  );
}

export const ServerDragRows: Story = {
  parameters: {
    docs: {
      description: {
        story:
          'Server mode: a drop asks the mock back end, which takes 400ms, to move the files, and the app changes its rows only when the server agrees. Turn on "The server refuses moves" and a drop fails: the app\'s own error shows above the grid and the rows stay as they were. The grid moves nothing itself, so the app decides what a drop does.',
      },
    },
  },
  render: () => <ServerDragRowsGrid />,
};
