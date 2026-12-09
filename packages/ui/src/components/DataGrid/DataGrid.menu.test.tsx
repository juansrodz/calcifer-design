import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { axeDocument } from '../../../test/axe';
import { installElementSize } from '../../../test/elementSize';
import { createDataGridColumnHelper } from './columns';
import { DataGrid } from './DataGrid';
import { filterableInventoryColumns, makeInventoryRows, type InventoryRow } from './fixtures';
import type {
  DataGridExportRequest,
  DataGridMenuItem,
  DataGridSettings,
  DataGridSnapshot,
  DataGridStorage,
} from './types';

type GridProps = React.ComponentProps<typeof DataGrid<InventoryRow>>;

const gridId = 'menu-grid';

function gridElement(overrides: Partial<GridProps> = {}) {
  return (
    <DataGrid<InventoryRow>
      gridId={gridId}
      heading="Inventory"
      rows={makeInventoryRows(20)}
      columns={filterableInventoryColumns}
      getRowId={(row) => row.id}
      enableColumnHiding
      {...overrides}
    />
  );
}

/** Storage that loads nothing and records every save. */
function createRecordingStorage() {
  const saves: DataGridSettings[] = [];
  const storage: DataGridStorage = {
    load: vi.fn(() => Promise.resolve(null)),
    save: vi.fn((_gridId: string, settings: DataGridSettings) => {
      saves.push(settings);
      return Promise.resolve();
    }),
  };
  return { storage, saves };
}

/** Lets the load resolve and React commit what it set. */
async function settleLoad() {
  await act(async () => {
    await Promise.resolve();
  });
}

function appItem(change: Partial<DataGridMenuItem<InventoryRow>> = {}) {
  return { id: 'archive', label: 'Archive', onSelect: vi.fn(), ...change };
}

function moreButton(): HTMLElement {
  return screen.getByRole('button', { name: 'More' });
}

async function openMenu(user = userEvent.setup()) {
  await user.click(moreButton());
  return screen.findByRole('menu');
}

/** Every item of the menu, checkbox items included, in document order. */
function menuItemsOf(menu: HTMLElement): HTMLElement[] {
  return [...menu.querySelectorAll<HTMLElement>('[role="menuitem"], [role="menuitemcheckbox"]')];
}

async function findMenuItem(name: string, user = userEvent.setup()) {
  const menu = await openMenu(user);
  const item = menuItemsOf(menu).find((candidate) => candidate.textContent === name);
  if (!item) throw new Error(`No menu item ${name}`);
  return item;
}

async function choose(name: string, user = userEvent.setup()) {
  const item = await findMenuItem(name, user);
  await user.click(item);
  await waitFor(() => expect(screen.queryByRole('menu')).not.toBeInTheDocument());
}

function toolbarButtonNames(): string[] {
  const toolbar = screen.getByRole('toolbar', { name: 'Grid tools' });
  return within(toolbar)
    .getAllByRole('button')
    .map((button) => button.getAttribute('aria-label') ?? button.textContent ?? '');
}

function liveRegions(): NodeListOf<HTMLElement> {
  return document.querySelectorAll<HTMLElement>('section > [role="status"]');
}

function table(): HTMLElement {
  return screen.getByRole('grid');
}

let restoreElementSize: () => void;

beforeEach(() => {
  restoreElementSize = installElementSize({ viewportHeight: 400, rowHeight: 40 });
});

afterEach(() => {
  restoreElementSize();
  vi.useRealTimers();
});

describe('the more button', () => {
  it('no more button without storage, export or items', () => {
    render(gridElement({ enableSearch: true, onRefresh: vi.fn(), moreMenuItems: [] }));
    expect(toolbarButtonNames()).toEqual(['Search', 'Filters', 'Columns', 'Refresh']);
    expect(screen.queryByRole('button', { name: 'More' })).toBeNull();
    // The settings region stays out of a plain grid.
    expect(liveRegions()).toHaveLength(1);
  });

  it('is the last toolbar button, after refresh, with app items or storage', async () => {
    const { unmount } = render(gridElement({ onRefresh: vi.fn(), moreMenuItems: [appItem()] }));
    expect(toolbarButtonNames()).toEqual(['Filters', 'Columns', 'Refresh', 'More']);
    expect(moreButton()).toHaveAttribute('aria-haspopup', 'menu');
    expect(liveRegions()).toHaveLength(2);
    unmount();

    const { storage } = createRecordingStorage();
    render(gridElement({ storage }));
    await settleLoad();
    expect(toolbarButtonNames()).toEqual(['Filters', 'Columns', 'More']);
  });

  it('lists Compact rows, Reset layout, then the app items after a separator', async () => {
    render(gridElement({ moreMenuItems: [appItem()] }));
    const menu = await openMenu();
    const names = menuItemsOf(menu).map((item) => item.textContent);
    expect(names).toEqual(['Compact rows', 'Reset layout', 'Archive']);
    const archive = within(menu).getByRole('menuitem', { name: 'Archive' });
    expect(archive.previousElementSibling).toHaveAttribute('role', 'separator');
  });
});

describe('density', () => {
  it('Compact rows toggles the density', async () => {
    const user = userEvent.setup();
    render(gridElement({ moreMenuItems: [appItem()] }));
    expect(table()).toHaveAttribute('data-density', 'comfortable');
    const menu = await openMenu(user);
    const compact = within(menu).getByRole('menuitemcheckbox', { name: 'Compact rows' });
    expect(compact).toHaveAttribute('aria-checked', 'false');
    await user.click(compact);
    await waitFor(() => expect(screen.queryByRole('menu')).not.toBeInTheDocument());
    expect(table()).toHaveAttribute('data-density', 'compact');

    const reopened = await openMenu(user);
    const checked = within(reopened).getByRole('menuitemcheckbox', { name: 'Compact rows' });
    expect(checked).toHaveAttribute('aria-checked', 'true');
    await user.click(checked);
    await waitFor(() => expect(table()).toHaveAttribute('data-density', 'comfortable'));
  });

  it('starts checked from a compact density prop', async () => {
    render(gridElement({ density: 'compact', moreMenuItems: [appItem()] }));
    const menu = await openMenu();
    expect(within(menu).getByRole('menuitemcheckbox', { name: 'Compact rows' })).toHaveAttribute(
      'aria-checked',
      'true',
    );
  });

  it('saves the layout with the compact density 1000 ms after the change', async () => {
    const { storage, saves } = createRecordingStorage();
    render(gridElement({ storage }));
    const compact = await findMenuItem('Compact rows');
    // The delay is counted from the choice, so the clock is faked from there.
    vi.useFakeTimers();
    fireEvent.click(compact);
    expect(table()).toHaveAttribute('data-density', 'compact');
    await act(() => vi.advanceTimersByTimeAsync(999));
    expect(storage.save).not.toHaveBeenCalled();
    await act(() => vi.advanceTimersByTimeAsync(1));
    expect(storage.save).toHaveBeenCalledTimes(1);
    expect(saves[0]?.layout?.density).toBe('compact');
  });
});

describe('Reset layout', () => {
  it('Reset layout is disabled until something changed, then restores the columns and density', async () => {
    const user = userEvent.setup();
    const onColumnLayoutChange = vi.fn();
    render(gridElement({ moreMenuItems: [appItem()], onColumnLayoutChange }));
    const menu = await openMenu(user);
    expect(within(menu).getByRole('menuitem', { name: 'Reset layout' })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
    await user.click(within(menu).getByRole('menuitemcheckbox', { name: 'Compact rows' }));
    await waitFor(() => expect(screen.queryByRole('menu')).not.toBeInTheDocument());

    // Hide a column through the Columns popover.
    await user.click(screen.getByRole('button', { name: 'Columns' }));
    const popover = await screen.findByRole('dialog', { name: /^Columns, / });
    await user.click(within(popover).getByRole('checkbox', { name: 'Location' }));
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('columnheader', { name: /Location/ })).toBeNull();
    onColumnLayoutChange.mockClear();

    const reopened = await openMenu(user);
    const reset = within(reopened).getByRole('menuitem', { name: 'Reset layout' });
    expect(reset).not.toHaveAttribute('aria-disabled', 'true');
    await user.click(reset);
    await waitFor(() => expect(screen.queryByRole('menu')).not.toBeInTheDocument());

    expect(table()).toHaveAttribute('data-density', 'comfortable');
    expect(screen.getByRole('columnheader', { name: /Location/ })).toBeInTheDocument();
    expect(onColumnLayoutChange).toHaveBeenCalledTimes(1);
    expect(onColumnLayoutChange.mock.calls[0]?.[0]).toMatchObject({ hidden: [] });
    expect(liveRegions()[1]).toHaveTextContent('Layout reset.');

    const afterReset = await openMenu(user);
    expect(within(afterReset).getByRole('menuitem', { name: 'Reset layout' })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
  });

  it('saves a null layout at once with storage, cancelling the pending autosave', async () => {
    // A clock that runs on its own, so the menus still open, and can be moved past the delay.
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime.bind(vi) });
    const { storage, saves } = createRecordingStorage();
    render(gridElement({ storage }));
    await settleLoad();
    await choose('Compact rows', user);
    await choose('Reset layout', user);
    await waitFor(() => expect(saves.at(-1)?.layout).toBeNull());
    expect(table()).toHaveAttribute('data-density', 'comfortable');
    await act(() => vi.advanceTimersByTimeAsync(1500));
    expect(saves).toHaveLength(1);
  });
});

describe('app items', () => {
  const sortedBySkuDescending = { initialSorting: [{ id: 'sku', desc: true }] };

  it('an app item gets the selected rows, else the highlighted row', async () => {
    const onSelect = vi.fn<(snapshot: DataGridSnapshot<InventoryRow>) => void>();
    const items = [appItem({ onSelect })];
    const { rerender } = render(
      gridElement({
        ...sortedBySkuDescending,
        selectionMode: 'multiple',
        defaultSelectedRowIds: ['item-3', 'item-15'],
        highlightedRowId: 'item-4',
        moreMenuItems: items,
      }),
    );
    await choose('Archive');
    const selected = onSelect.mock.calls[0]?.[0];
    expect(selected?.rowIds).toEqual(['item-15', 'item-3']);
    expect(selected?.rows.map((row) => row.id)).toEqual(['item-15', 'item-3']);
    expect(selected?.query.sorting).toEqual([{ id: 'sku', desc: true }]);
    expect(selected?.layout.density).toBe('comfortable');
    expect(selected?.layout.hidden).toEqual([]);

    rerender(
      gridElement({
        ...sortedBySkuDescending,
        selectionMode: 'multiple',
        selectedRowIds: [],
        highlightedRowId: 'item-4',
        moreMenuItems: items,
      }),
    );
    await choose('Archive');
    expect(onSelect.mock.calls[1]?.[0].rowIds).toEqual(['item-4']);

    rerender(
      gridElement({
        ...sortedBySkuDescending,
        selectionMode: 'multiple',
        selectedRowIds: [],
        highlightedRowId: null,
        moreMenuItems: items,
      }),
    );
    await choose('Archive');
    expect(onSelect.mock.calls[2]?.[0].rowIds).toEqual([]);
    expect(onSelect.mock.calls[2]?.[0].rows).toEqual([]);
  });

  it('disabled functions see the snapshot', async () => {
    const user = userEvent.setup();
    const disabled = vi.fn(
      (snapshot: DataGridSnapshot<InventoryRow>) => snapshot.rowIds.length === 0,
    );
    const items = [appItem({ disabled }), appItem({ id: 'export-all', label: 'Send all' })];
    const { rerender } = render(gridElement({ highlightedRowId: null, moreMenuItems: items }));
    let menu = await openMenu(user);
    expect(within(menu).getByRole('menuitem', { name: 'Archive' })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
    expect(within(menu).getByRole('menuitem', { name: 'Send all' })).not.toHaveAttribute(
      'aria-disabled',
    );
    expect(disabled).toHaveBeenLastCalledWith(expect.objectContaining({ rowIds: [] }));
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('menu')).not.toBeInTheDocument());

    rerender(gridElement({ highlightedRowId: 'item-2', moreMenuItems: items }));
    menu = await openMenu(user);
    expect(within(menu).getByRole('menuitem', { name: 'Archive' })).not.toHaveAttribute(
      'aria-disabled',
    );
    expect(disabled).toHaveBeenLastCalledWith(expect.objectContaining({ rowIds: ['item-2'] }));
  });

  it('asks a disabled function once per opening, not on every grid render', async () => {
    const user = userEvent.setup();
    const disabled = vi.fn(() => false);
    const items = [appItem({ disabled })];
    const { rerender } = render(gridElement({ highlightedRowId: null, moreMenuItems: items }));
    expect(disabled).not.toHaveBeenCalled();
    await openMenu(user);
    expect(disabled).toHaveBeenCalledTimes(1);
    rerender(gridElement({ highlightedRowId: 'item-1', moreMenuItems: items }));
    expect(disabled).toHaveBeenCalledTimes(1);
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('menu')).not.toBeInTheDocument());
    rerender(gridElement({ highlightedRowId: 'item-2', moreMenuItems: items }));
    expect(disabled).toHaveBeenCalledTimes(1);
    await openMenu(user);
    expect(disabled).toHaveBeenCalledTimes(2);
    expect(disabled).toHaveBeenLastCalledWith(expect.objectContaining({ rowIds: ['item-2'] }));
  });

  it('a disabled function that throws disables its item and leaves the grid rendered', async () => {
    const disabled = (snapshot: DataGridSnapshot<InventoryRow>) =>
      (snapshot.rows[0] as InventoryRow).status === 'out';
    render(
      gridElement({
        highlightedRowId: null,
        moreMenuItems: [appItem({ disabled }), appItem({ id: 'print', label: 'Print' })],
      }),
    );
    // Faked from the opening, so the app's error, thrown again from a timer, can be caught here.
    vi.useFakeTimers();
    fireEvent.click(moreButton());
    const menu = screen.getByRole('menu');
    expect(within(menu).getByRole('menuitem', { name: 'Archive' })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
    expect(within(menu).getByRole('menuitem', { name: 'Print' })).not.toHaveAttribute(
      'aria-disabled',
    );
    expect(table()).toBeInTheDocument();
    // The app's error is thrown again on its own, not swallowed.
    expect(() => vi.runOnlyPendingTimers()).toThrow(TypeError);
  });

  it('a boolean disabled passes through', async () => {
    render(gridElement({ moreMenuItems: [appItem({ disabled: true })] }));
    const menu = await openMenu();
    expect(within(menu).getByRole('menuitem', { name: 'Archive' })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
  });

  it('a danger app item has data-tone="danger"', async () => {
    render(gridElement({ moreMenuItems: [appItem({ tone: 'danger' })] }));
    const menu = await openMenu();
    expect(within(menu).getByRole('menuitem', { name: 'Archive' })).toHaveAttribute(
      'data-tone',
      'danger',
    );
  });

  it('a grouped app item sits in a labelled group', async () => {
    render(
      gridElement({
        moreMenuItems: [
          appItem({ id: 'email', label: 'Email', group: 'Share' }),
          appItem(),
          appItem({ id: 'print', label: 'Print', group: 'Output' }),
          appItem({ id: 'link', label: 'Copy link', group: 'Share' }),
        ],
      }),
    );
    const menu = await openMenu();
    const names = menuItemsOf(menu).map((item) => item.textContent);
    expect(names).toEqual([
      'Compact rows',
      'Reset layout',
      'Archive',
      'Email',
      'Copy link',
      'Print',
    ]);
    const share = within(menu).getByRole('group', { name: 'Share' });
    expect(
      within(share)
        .getAllByRole('menuitem')
        .map((item) => item.textContent),
    ).toEqual(['Email', 'Copy link']);
    expect(share.previousElementSibling).toHaveAttribute('role', 'separator');
    const output = within(menu).getByRole('group', { name: 'Output' });
    expect(within(output).getByRole('menuitem', { name: 'Print' })).toBeInTheDocument();
  });

  it('snapshot.refresh calls onRefresh', async () => {
    const onRefresh = vi.fn();
    const onSelect = vi.fn((snapshot: DataGridSnapshot<InventoryRow>) => snapshot.refresh());
    const { unmount } = render(gridElement({ onRefresh, moreMenuItems: [appItem({ onSelect })] }));
    await choose('Archive');
    expect(onRefresh).toHaveBeenCalledTimes(1);
    unmount();

    // Without onRefresh it does nothing.
    render(gridElement({ moreMenuItems: [appItem({ onSelect })] }));
    await choose('Archive');
    expect(onSelect).toHaveBeenCalledTimes(2);
  });

  it('has no axe violations with the menu open', async () => {
    render(
      gridElement({
        onRefresh: vi.fn(),
        moreMenuItems: [
          appItem(),
          appItem({ id: 'remove', label: 'Remove', tone: 'danger', group: 'Danger zone' }),
        ],
      }),
    );
    await openMenu();
    await screen.findByRole('group', { name: 'Danger zone' });
    expect(await axeDocument()).toHaveNoViolations();
  });
});

interface Download {
  fileName: string;
  url: string;
  attached: boolean;
  blob: Blob;
}

/** Stands in for the browser's blob URLs and the anchor's click, and records each download. */
function stubDownloads() {
  const downloads: Download[] = [];
  const blobs = new Map<string, Blob>();
  const originalCreate = URL.createObjectURL;
  const originalRevoke = URL.revokeObjectURL;
  const createObjectURL = vi.fn((blob: Blob) => {
    const url = `blob:export-${blobs.size + 1}`;
    blobs.set(url, blob);
    return url;
  });
  const revokeObjectURL = vi.fn();
  URL.createObjectURL = createObjectURL;
  URL.revokeObjectURL = revokeObjectURL;
  const click = vi
    .spyOn(HTMLAnchorElement.prototype, 'click')
    .mockImplementation(function recordClick(this: HTMLAnchorElement) {
      const blob = blobs.get(this.href);
      if (!blob) throw new Error(`No blob for ${this.href}`);
      downloads.push({
        fileName: this.download,
        url: this.href,
        attached: this.isConnected,
        blob,
      });
    });
  return {
    downloads,
    createObjectURL,
    revokeObjectURL,
    click,
    restore: () => {
      click.mockRestore();
      URL.createObjectURL = originalCreate;
      URL.revokeObjectURL = originalRevoke;
    },
  };
}

/** The downloaded file's text, with its byte order mark kept as the first character. */
async function textOf(download: Download | undefined): Promise<string> {
  if (!download) throw new Error('Nothing was downloaded');
  const bytes = new Uint8Array(await download.blob.arrayBuffer());
  return new TextDecoder('utf-8', { ignoreBOM: true }).decode(bytes);
}

function csvRowsOf(text: string): string[][] {
  return text
    .replace('\uFEFF', '')
    .split('\r\n')
    .filter((line) => line !== '')
    .map((line) => line.split(','));
}

describe('Export', () => {
  let downloadStubs: ReturnType<typeof stubDownloads>;

  beforeEach(() => {
    downloadStubs = stubDownloads();
  });

  afterEach(() => {
    downloadStubs.restore();
  });

  const exportGrid = (overrides: Partial<GridProps> = {}) =>
    gridElement({ gridId: 'inventory', enableExport: true, ...overrides });

  /** Chooses Export and lets the link's URL be revoked, so no timer outlives the stubs. */
  async function chooseExport() {
    const item = await findMenuItem('Export');
    vi.useFakeTimers();
    fireEvent.click(item);
    act(() => {
      vi.runOnlyPendingTimers();
    });
    vi.useRealTimers();
  }

  it('shows the more button with Export after Reset layout and before the app items', async () => {
    render(exportGrid({ moreMenuItems: [appItem()] }));
    const menu = await openMenu();
    expect(menuItemsOf(menu).map((item) => item.textContent)).toEqual([
      'Compact rows',
      'Reset layout',
      'Export',
      'Archive',
    ]);
    const archive = within(menu).getByRole('menuitem', { name: 'Archive' });
    expect(archive.previousElementSibling).toHaveAttribute('role', 'separator');
  });

  it('is the only reason for the more button and uses the label given', async () => {
    render(exportGrid({ labels: { export: 'Download CSV' } }));
    const menu = await openMenu();
    expect(menuItemsOf(menu).map((item) => item.textContent)).toEqual([
      'Compact rows',
      'Reset layout',
      'Download CSV',
    ]);
    expect(liveRegions()).toHaveLength(2);
  });

  it('disables Export while every column is hidden', async () => {
    const user = userEvent.setup();
    render(
      exportGrid({
        initialColumnLayout: {
          hidden: ['sku', 'name', 'category', 'location', 'quantity', 'status', 'updated'],
        },
      }),
    );
    const menu = await openMenu(user);
    const exportItem = within(menu).getByRole('menuitem', { name: 'Export' });
    expect(exportItem).toHaveAttribute('aria-disabled', 'true');
    await user.click(exportItem);
    expect(downloadStubs.createObjectURL).not.toHaveBeenCalled();
  });

  it('disables Export while the visible columns have no text, and enables it with one that has', async () => {
    const user = userEvent.setup();
    const columnHelper = createDataGridColumnHelper<InventoryRow>();
    const actionsColumns = columnHelper.columns([
      columnHelper.display({ id: 'actions', header: 'Actions', cell: () => 'Open' }),
    ]);
    const { rerender } = render(exportGrid({ columns: actionsColumns }));
    let menu = await openMenu(user);
    expect(within(menu).getByRole('menuitem', { name: 'Export' })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('menu')).not.toBeInTheDocument());

    const summaryColumns = columnHelper.columns([
      ...actionsColumns,
      columnHelper.display({
        id: 'summary',
        header: 'Summary',
        cell: () => 'Row',
        textValue: (row) => row.name,
      }),
    ]);
    rerender(exportGrid({ columns: summaryColumns }));
    menu = await openMenu(user);
    expect(within(menu).getByRole('menuitem', { name: 'Export' })).not.toHaveAttribute(
      'aria-disabled',
    );
  });

  it('has no Export item without enableExport', async () => {
    render(gridElement({ moreMenuItems: [appItem()] }));
    const menu = await openMenu();
    expect(within(menu).queryByRole('menuitem', { name: 'Export' })).toBeNull();
  });

  it('has no Export item in server mode without onExport, and no menu at all when alone', async () => {
    const { unmount } = render(exportGrid({ mode: 'server', onQueryChange: vi.fn() }));
    expect(screen.queryByRole('button', { name: 'More' })).toBeNull();
    unmount();

    render(exportGrid({ mode: 'server', onQueryChange: vi.fn(), moreMenuItems: [appItem()] }));
    const menu = await openMenu();
    expect(within(menu).queryByRole('menuitem', { name: 'Export' })).toBeNull();
  });

  it('downloads the selected rows only, as gridId.csv, in the order shown', async () => {
    render(
      exportGrid({
        initialSorting: [{ id: 'sku', desc: true }],
        selectionMode: 'multiple',
        defaultSelectedRowIds: ['item-3', 'item-15'],
      }),
    );
    await chooseExport();
    const { downloads, createObjectURL } = downloadStubs;
    expect(downloads).toHaveLength(1);
    expect(downloads[0]?.fileName).toBe('inventory.csv');
    expect(downloads[0]?.blob.type).toContain('text/csv');
    const text = await textOf(downloads[0]);
    expect(text.startsWith('\uFEFF')).toBe(true);
    expect(text.endsWith('\r\n')).toBe(true);
    const rows = makeInventoryRows(20);
    const expected = ['item-15', 'item-3'].map((rowId) => {
      const row = rows.find((candidate) => candidate.id === rowId) as InventoryRow;
      return [
        row.sku,
        row.name,
        row.category,
        row.location,
        String(row.quantity),
        row.status,
        row.updated,
      ];
    });
    expect(csvRowsOf(text)).toEqual([
      ['SKU', 'Name', 'Category', 'Location', 'Quantity', 'Status', 'Updated'],
      ...expected,
    ]);
    // The link was in the document when it was clicked, and is gone after.
    expect(downloads[0]?.attached).toBe(true);
    expect(document.querySelector('a[download]')).toBeNull();
    expect(createObjectURL).toHaveBeenCalledTimes(1);
  });

  it('revokes the file URL a second after the click, not before', async () => {
    render(exportGrid());
    const item = await findMenuItem('Export');
    vi.useFakeTimers();
    fireEvent.click(item);
    const { downloads, click, revokeObjectURL } = downloadStubs;
    expect(downloads).toHaveLength(1);
    expect(revokeObjectURL).not.toHaveBeenCalled();
    act(() => {
      vi.advanceTimersByTime(999);
    });
    expect(revokeObjectURL).not.toHaveBeenCalled();
    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(revokeObjectURL).toHaveBeenCalledTimes(1);
    expect(revokeObjectURL).toHaveBeenCalledWith(downloads[0]?.url);
    const [clickOrder] = click.mock.invocationCallOrder;
    const [revokeOrder] = revokeObjectURL.mock.invocationCallOrder;
    expect(revokeOrder).toBeGreaterThan(clickOrder as number);
  });

  it('downloads every matching row in the order shown when none is selected', async () => {
    render(
      exportGrid({
        initialQuery: { filters: { category: ['Safety'] } },
        initialSorting: [{ id: 'sku', desc: true }],
        selectionMode: 'multiple',
        // A highlighted row does not narrow the file.
        highlightedRowId: 'item-7',
      }),
    );
    await chooseExport();
    const [header, ...body] = csvRowsOf(await textOf(downloadStubs.downloads[0]));
    expect(header).toHaveLength(7);
    expect(body.map((line) => line[0])).toEqual([
      'SKU-1018',
      'SKU-1014',
      'SKU-1010',
      'SKU-1006',
      'SKU-1002',
    ]);
    expect(body.every((line) => line[2] === 'Safety')).toBe(true);
  });

  it('downloads all the rows of an unfiltered grid, header first', async () => {
    render(exportGrid());
    await chooseExport();
    const lines = csvRowsOf(await textOf(downloadStubs.downloads[0]));
    expect(lines).toHaveLength(21);
    expect(lines[1]?.[0]).toBe('SKU-1000');
  });

  it('follows the layout: hidden columns are left out, the rest in the order they show', async () => {
    render(
      exportGrid({
        initialColumnLayout: { hidden: ['location'], order: ['name', 'sku'] },
        selectionMode: 'multiple',
        defaultSelectedRowIds: ['item-2'],
      }),
    );
    await chooseExport();
    const [header, row] = csvRowsOf(await textOf(downloadStubs.downloads[0]));
    expect(header).toEqual(['Name', 'SKU', 'Category', 'Quantity', 'Status', 'Updated']);
    expect(row?.slice(0, 2)).toEqual(['Washer 8 mm', 'SKU-1001']);
  });

  it('server mode hands the app the query, the selected ids and the visible columns', async () => {
    const onExport = vi.fn<(request: DataGridExportRequest) => void>();
    render(
      exportGrid({
        mode: 'server',
        onQueryChange: vi.fn(),
        onExport,
        initialSorting: [{ id: 'sku', desc: true }],
        initialColumnLayout: { hidden: ['location'], order: ['name', 'sku'] },
        selectionMode: 'multiple',
        defaultSelectedRowIds: ['item-3', 'item-15'],
      }),
    );
    await choose('Export');
    expect(onExport).toHaveBeenCalledTimes(1);
    expect(onExport).toHaveBeenCalledWith({
      query: { sorting: [{ id: 'sku', desc: true }], filters: {}, matchMode: 'all', search: '' },
      selectedRowIds: ['item-3', 'item-15'],
      columns: ['name', 'sku', 'category', 'quantity', 'status', 'updated'],
    });
    // The app does the rest: nothing is downloaded here.
    expect(downloadStubs.createObjectURL).not.toHaveBeenCalled();
    expect(downloadStubs.click).not.toHaveBeenCalled();
  });

  it('server mode with nothing selected sends no ids', async () => {
    const onExport = vi.fn<(request: DataGridExportRequest) => void>();
    render(exportGrid({ mode: 'server', onQueryChange: vi.fn(), onExport }));
    await choose('Export');
    expect(onExport.mock.calls[0]?.[0].selectedRowIds).toEqual([]);
  });

  it('client mode ignores onExport', async () => {
    const onExport = vi.fn();
    render(exportGrid({ onExport }));
    await chooseExport();
    expect(onExport).not.toHaveBeenCalled();
    expect(downloadStubs.downloads).toHaveLength(1);
  });
});
