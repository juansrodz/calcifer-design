import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { installElementSize } from '../../../test/elementSize';
import { installHeaderRects } from '../../../test/headerRects';
import { DataGrid } from './DataGrid';
import { filterableInventoryColumns, makeInventoryRows, type InventoryRow } from './fixtures';
import { defaultDataGridLabels } from './labels';
import { emptyDataGridQuery } from './query';
import type {
  DataGridQuery,
  DataGridSavedFilter,
  DataGridSavedLayout,
  DataGridSettings,
  DataGridStorage,
} from './types';

const autosaveDelay = 1000;
const gridId = 'settings-grid';

type GridProps = React.ComponentProps<typeof DataGrid<InventoryRow>>;

interface PendingCall<Value> {
  resolve: (value: Value) => void;
  reject: (error: unknown) => void;
}

/** Storage whose every load and save waits until the test answers it. */
function createFakeStorage() {
  const loads: PendingCall<DataGridSettings | null>[] = [];
  const saves: (PendingCall<void> & { settings: DataGridSettings })[] = [];
  const load = vi.fn(
    (_gridId: string) =>
      new Promise<DataGridSettings | null>((resolve, reject) => {
        loads.push({ resolve, reject });
      }),
  );
  const save = vi.fn(
    (_gridId: string, settings: DataGridSettings) =>
      new Promise<void>((resolve, reject) => {
        saves.push({ settings, resolve, reject });
      }),
  );
  const storage: DataGridStorage = { load, save };
  return { storage, load, save, loads, saves };
}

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

const allColumnIds = ['sku', 'name', 'category', 'location', 'quantity', 'status', 'updated'];

function savedLayout(change: Partial<DataGridSavedLayout> = {}): DataGridSavedLayout {
  return { order: allColumnIds, widths: {}, hidden: [], density: 'comfortable', ...change };
}

function lowStockFilter(change: Partial<DataGridSavedFilter> = {}): DataGridSavedFilter {
  return {
    id: 'low-stock',
    name: 'Low stock',
    query: { ...emptyDataGridQuery, filters: { status: 'low' } },
    layout: savedLayout(),
    isDefault: true,
    ...change,
  };
}

function settingsWith(change: Partial<DataGridSettings> = {}): DataGridSettings {
  return { version: 1, layout: null, savedFilters: [], ...change };
}

/** Lets promise callbacks run and React commit what they set. */
async function settle() {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });
}

/** A click on a button, with focus moved to it first as a pointer's press moves it. */
function clickButton(button: HTMLElement) {
  act(() => button.focus());
  fireEvent.click(button);
}

function headerNames(): (string | null)[] {
  return screen.getAllByRole('columnheader').map((header) => header.textContent);
}

/** Opens the Columns popover, if it is not open, and toggles a column's checkbox. */
async function toggleColumn(columnName: string) {
  if (!screen.queryByRole('dialog', { name: /^Columns, / })) {
    clickButton(screen.getByRole('button', { name: 'Columns' }));
    await settle();
  }
  const popup = screen.getByRole('dialog', { name: /^Columns, / });
  fireEvent.click(within(popup).getByRole('checkbox', { name: columnName }));
}

/** The settings region: the second polite live region of the grid's card itself. */
function settingsRegion(): HTMLElement {
  const regions = document.querySelectorAll<HTMLElement>('section > [role="status"]');
  expect(regions).toHaveLength(2);
  return regions[1] as HTMLElement;
}

async function advance(durationMs: number) {
  await act(() => vi.advanceTimersByTimeAsync(durationMs));
}

let restoreElementSize: () => void;

beforeEach(() => {
  vi.useFakeTimers();
  restoreElementSize = installElementSize({ viewportHeight: 400, rowHeight: 40 });
});

afterEach(() => {
  restoreElementSize();
  vi.useRealTimers();
});

describe('loading settings', () => {
  it('loads the saved layout and reports it', async () => {
    const { storage, load, loads } = createFakeStorage();
    const onColumnLayoutChange = vi.fn();
    render(gridElement({ storage, onColumnLayoutChange }));

    expect(load).toHaveBeenCalledTimes(1);
    expect(load).toHaveBeenCalledWith(gridId);
    // The app's defaults show while the load is pending.
    expect(headerNames()).toContain('Status');

    loads[0]?.resolve(
      settingsWith({ layout: savedLayout({ hidden: ['status'], density: 'compact' }) }),
    );
    await settle();

    expect(headerNames()).not.toContain('Status');
    expect(screen.getByRole('grid')).toHaveAttribute('data-density', 'compact');
    expect(onColumnLayoutChange).toHaveBeenCalledTimes(1);
    expect(onColumnLayoutChange).toHaveBeenCalledWith({
      order: allColumnIds,
      widths: {},
      hidden: ['status'],
    });
  });

  it('applies the default filter on load and reports it in server mode', async () => {
    const { storage, loads } = createFakeStorage();
    const onQueryChange = vi.fn();
    render(gridElement({ storage, mode: 'server', onQueryChange, hasMore: true }));

    loads[0]?.resolve(settingsWith({ savedFilters: [lowStockFilter()] }));
    await settle();

    expect(onQueryChange).toHaveBeenCalledTimes(1);
    expect(onQueryChange).toHaveBeenCalledWith({
      ...emptyDataGridQuery,
      filters: { status: 'low' },
    });
    expect(screen.getByRole('button', { name: 'Filters, 1 active' })).toBeInTheDocument();
  });

  it('initialQuery wins over the default filter', async () => {
    const { storage, loads } = createFakeStorage();
    const onQueryChange = vi.fn();
    render(gridElement({ storage, onQueryChange, initialQuery: { search: 'bolt' } }));

    loads[0]?.resolve(settingsWith({ savedFilters: [lowStockFilter()] }));
    await settle();

    expect(onQueryChange).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Filters, 1 active' })).toBeInTheDocument();
  });

  it('a read-only query keeps the default filter out', async () => {
    const { storage, loads } = createFakeStorage();
    render(gridElement({ storage, query: emptyDataGridQuery }));

    loads[0]?.resolve(settingsWith({ savedFilters: [lowStockFilter()] }));
    await settle();

    expect(screen.getByText('20 rows')).toBeInTheDocument();
  });

  it("a query change before the load resolves keeps the user's query", async () => {
    const { storage, loads } = createFakeStorage();
    const onQueryChange = vi.fn<(query: DataGridQuery) => void>();
    render(gridElement({ storage, onQueryChange, enableSearch: true }));

    clickButton(screen.getByRole('button', { name: 'Search' }));
    const field = screen.getByRole('searchbox', { name: 'Search rows' });
    fireEvent.change(field, { target: { value: 'bolt' } });
    fireEvent.keyDown(field, { key: 'Enter' });
    loads[0]?.resolve(settingsWith({ savedFilters: [lowStockFilter()] }));
    await settle();

    expect(onQueryChange).toHaveBeenCalledTimes(1);
    expect(onQueryChange).toHaveBeenLastCalledWith({ ...emptyDataGridQuery, search: 'bolt' });
    expect(screen.getByRole('button', { name: 'Filters, 1 active' })).toBeInTheDocument();
  });

  it("a layout change before the load keeps the user's layout", async () => {
    const { storage, loads } = createFakeStorage();
    const onColumnLayoutChange = vi.fn();
    render(gridElement({ storage, onColumnLayoutChange }));

    await toggleColumn('Category');
    loads[0]?.resolve(
      settingsWith({
        layout: savedLayout({ hidden: ['status'] }),
        savedFilters: [lowStockFilter({ layout: savedLayout({ hidden: ['location'] }) })],
      }),
    );
    await settle();

    const names = headerNames();
    expect(names).not.toContain('Category');
    expect(names).toContain('Status');
    expect(names).toContain('Location');
    expect(onColumnLayoutChange).toHaveBeenCalledTimes(1);
    // The default filter's query still applies: the user did not change the query.
    expect(screen.getByRole('button', { name: 'Filters, 1 active' })).toBeInTheDocument();
  });
});

describe('a store the grid cannot read', () => {
  it('is never written when the load rejects', async () => {
    const { storage, loads, save } = createFakeStorage();
    const onSettingsError = vi.fn();
    render(gridElement({ storage, onSettingsError }));
    const failure = new Error('Storage is off');

    loads[0]?.reject(failure);
    await settle();
    expect(onSettingsError).toHaveBeenCalledTimes(1);
    expect(onSettingsError).toHaveBeenCalledWith(failure, 'load');

    await toggleColumn('Status');
    await advance(autosaveDelay * 2);
    expect(headerNames()).not.toContain('Status');
    expect(save).not.toHaveBeenCalled();
  });

  it('is never written when it holds another version', async () => {
    const { storage, loads, save } = createFakeStorage();
    const onSettingsError = vi.fn();
    render(gridElement({ storage, onSettingsError }));

    loads[0]?.resolve({ version: 2 } as unknown as DataGridSettings);
    await settle();
    expect(onSettingsError).toHaveBeenCalledTimes(1);
    expect(onSettingsError).toHaveBeenCalledWith(expect.any(Error), 'load');
    expect((onSettingsError.mock.calls[0]?.[0] as Error).message).toBe('Unreadable grid settings');

    await toggleColumn('Status');
    await advance(autosaveDelay * 2);
    expect(save).not.toHaveBeenCalled();
  });

  it('a layout change made while the load is pending is saved once it loads', async () => {
    const { storage, loads, save } = createFakeStorage();
    render(gridElement({ storage }));

    await toggleColumn('Status');
    await advance(autosaveDelay);
    expect(save).not.toHaveBeenCalled();

    loads[0]?.resolve(null);
    await settle();
    expect(save).toHaveBeenCalledTimes(1);
    expect(save.mock.calls[0]?.[1].layout?.hidden).toEqual(['status']);
  });
});

describe('layout autosave', () => {
  async function renderLoaded(overrides: Partial<GridProps> = {}) {
    const fake = createFakeStorage();
    const onSettingsError = vi.fn();
    const view = render(gridElement({ storage: fake.storage, onSettingsError, ...overrides }));
    fake.loads[0]?.resolve(null);
    await settle();
    return { ...fake, onSettingsError, ...view };
  }

  it('a layout change saves once, 1000 ms after the last change', async () => {
    const { save } = await renderLoaded();

    await toggleColumn('Category');
    await advance(500);
    await toggleColumn('Status');
    await advance(autosaveDelay - 1);
    expect(save).not.toHaveBeenCalled();

    await advance(1);
    expect(save).toHaveBeenCalledTimes(1);
    expect(save).toHaveBeenCalledWith(gridId, {
      version: 1,
      layout: savedLayout({ hidden: ['category', 'status'] }),
      savedFilters: [],
    });
  });

  it('a failed layout save rolls back and is announced', async () => {
    const { saves, onSettingsError } = await renderLoaded();
    expect(settingsRegion()).toHaveTextContent('');

    await toggleColumn('Status');
    await advance(autosaveDelay);
    expect(headerNames()).not.toContain('Status');
    const failure = new Error('Quota exceeded');
    saves[0]?.reject(failure);
    await settle();

    expect(headerNames()).toContain('Status');
    expect(onSettingsError).toHaveBeenCalledWith(failure, 'save');
    expect(settingsRegion()).toHaveTextContent(defaultDataGridLabels.settingsSaveFailed);
  });

  it('a failed save rolls back only its own change', async () => {
    const { save, saves, onSettingsError } = await renderLoaded();
    const heard: string[] = [];
    const listen = () => {
      const text = settingsRegion().textContent ?? '';
      if (text !== '' && text !== heard.at(-1)) heard.push(text);
    };

    await toggleColumn('Category');
    await advance(autosaveDelay);
    await toggleColumn('Status');
    await advance(autosaveDelay);
    // One save at a time: the second waits for the first.
    expect(save).toHaveBeenCalledTimes(1);

    saves[0]?.reject(new Error('Offline'));
    await settle();
    listen();
    expect(save).toHaveBeenCalledTimes(2);
    expect(saves[1]?.settings.layout?.hidden).toEqual(['status']);

    saves[1]?.resolve();
    await settle();
    listen();

    const names = headerNames();
    expect(names).toContain('Category');
    expect(names).not.toContain('Status');
    expect(onSettingsError).toHaveBeenCalledTimes(1);
    expect(heard).toEqual([defaultDataGridLabels.settingsSaveFailed]);
  });

  it('a failed column move rolls back alone, and the view matches what is stored', async () => {
    const restoreHeaderRects = installHeaderRects();
    const { save, saves, onSettingsError } = await renderLoaded({ enableColumnReordering: true });
    const heard: string[] = [];
    const listen = () => {
      const text = settingsRegion().textContent ?? '';
      if (text !== '' && text !== heard.at(-1)) heard.push(text);
    };
    /** Moves a column one place right with the keyboard: Space, ArrowRight, Space on its grip. */
    const moveRight = async (columnName: string) => {
      const header = screen.getByRole('columnheader', { name: columnName });
      act(() => header.focus());
      fireEvent.keyDown(header, { key: 'F2', code: 'F2' });
      // Then the grip, which F2 focused, and the document dnd-kit listens on while moving.
      const grip = screen.getByRole('button', { name: `Move ${columnName}` });
      for (const key of [' ', 'ArrowRight', ' ']) {
        fireEvent.keyDown(document.activeElement ?? grip, {
          key,
          code: key === ' ' ? 'Space' : key,
        });
        await advance(50);
      }
    };

    await moveRight('Name');
    await advance(autosaveDelay);
    expect(save).toHaveBeenCalledTimes(1);
    await moveRight('Status');
    await advance(autosaveDelay);
    expect(headerNames()).toEqual([
      'SKU',
      'Category',
      'Name',
      'Location',
      'Quantity',
      'Updated',
      'Status',
    ]);

    saves[0]?.reject(new Error('Offline'));
    await settle();
    listen();
    // The second save holds the Status move alone, on the order storage last confirmed.
    const storedOrder = ['sku', 'name', 'category', 'location', 'quantity', 'updated', 'status'];
    expect(save).toHaveBeenCalledTimes(2);
    expect(saves[1]?.settings.layout?.order).toEqual(storedOrder);

    saves[1]?.resolve();
    await settle();
    listen();

    expect(headerNames()).toEqual([
      'SKU',
      'Name',
      'Category',
      'Location',
      'Quantity',
      'Updated',
      'Status',
    ]);
    expect(onSettingsError).toHaveBeenCalledTimes(1);
    expect(heard).toEqual([defaultDataGridLabels.settingsSaveFailed]);
    restoreHeaderRects();
  });

  it('a rollback whose layout listener throws still answers the save and keeps saving', async () => {
    let listenerThrows = false;
    const onColumnLayoutChange = vi.fn(() => {
      if (listenerThrows) throw new Error('Listener broke');
    });
    const { save, saves, onSettingsError } = await renderLoaded({ onColumnLayoutChange });

    await toggleColumn('Category');
    await advance(autosaveDelay);
    await toggleColumn('Status');
    await advance(autosaveDelay);
    listenerThrows = true;
    const failure = new Error('Offline');
    saves[0]?.reject(failure);
    await settle();

    // The rollback reached the app, which threw; the save was still answered and announced.
    expect(onColumnLayoutChange).toHaveBeenLastCalledWith(
      expect.objectContaining({ hidden: ['status'] }),
    );
    expect(headerNames()).toContain('Category');
    expect(settingsRegion()).toHaveTextContent(defaultDataGridLabels.settingsSaveFailed);
    expect(onSettingsError).toHaveBeenCalledWith(failure, 'save');
    // The queue moved on to the next save.
    expect(save).toHaveBeenCalledTimes(2);
    // The app's error is thrown again on its own, not lost in the save's promise.
    expect(() => vi.advanceTimersByTime(0)).toThrow('Listener broke');

    saves[1]?.resolve();
    await settle();
    expect(headerNames()).not.toContain('Status');
  });

  it('unmount flushes a pending layout save, and a late answer does nothing', async () => {
    const { save, saves, onSettingsError, unmount } = await renderLoaded();
    const consoleError = vi.spyOn(console, 'error');

    await toggleColumn('Status');
    await advance(500);
    expect(save).not.toHaveBeenCalled();
    unmount();

    expect(save).toHaveBeenCalledTimes(1);
    expect(save.mock.calls[0]?.[1].layout?.hidden).toEqual(['status']);
    saves[0]?.reject(new Error('Too late'));
    await settle();
    await advance(autosaveDelay * 2);

    expect(save).toHaveBeenCalledTimes(1);
    expect(onSettingsError).not.toHaveBeenCalled();
    expect(consoleError).not.toHaveBeenCalled();
    consoleError.mockRestore();
  });

  it('a load that resolves after unmount does nothing', async () => {
    const { storage, loads } = createFakeStorage();
    const onColumnLayoutChange = vi.fn();
    const consoleError = vi.spyOn(console, 'error');
    const { unmount } = render(gridElement({ storage, onColumnLayoutChange }));

    unmount();
    loads[0]?.resolve(settingsWith({ layout: savedLayout({ hidden: ['status'] }) }));
    await settle();

    expect(onColumnLayoutChange).not.toHaveBeenCalled();
    expect(consoleError).not.toHaveBeenCalled();
    consoleError.mockRestore();
  });
});

describe('without storage', () => {
  it('without storage nothing loads and no settings region renders', async () => {
    const onColumnLayoutChange = vi.fn();
    render(gridElement({ onColumnLayoutChange }));

    await toggleColumn('Status');
    await advance(autosaveDelay * 2);

    expect(screen.getAllByRole('status')).toHaveLength(1);
    expect(onColumnLayoutChange).toHaveBeenCalledTimes(1);
  });
});
