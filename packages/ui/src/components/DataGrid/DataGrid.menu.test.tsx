import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { axeDocument } from '../../../test/axe';
import { installElementSize } from '../../../test/elementSize';
import { DataGrid } from './DataGrid';
import { filterableInventoryColumns, makeInventoryRows, type InventoryRow } from './fixtures';
import type {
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
    await act(async () => {
      await Promise.resolve();
    });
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
    await act(async () => {
      await Promise.resolve();
    });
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
