import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Activity, useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { axeDocument } from '../../../test/axe';
import { installElementSize } from '../../../test/elementSize';
import { DataGrid } from './DataGrid';
import { filterableInventoryColumns, makeInventoryRows, type InventoryRow } from './fixtures';
import { emptyDataGridQuery } from './query';
import type {
  DataGridQuery,
  DataGridSavedFilter,
  DataGridSavedLayout,
  DataGridSettings,
  DataGridStorage,
} from './types';

type GridProps = React.ComponentProps<typeof DataGrid<InventoryRow>>;

const gridId = 'saved-filters-grid';
const allColumnIds = ['sku', 'name', 'category', 'location', 'quantity', 'status', 'updated'];
const saveFailedText = 'Couldn’t save your changes. They have been undone.';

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

function savedLayout(change: Partial<DataGridSavedLayout> = {}): DataGridSavedLayout {
  return { order: allColumnIds, widths: {}, hidden: [], density: 'comfortable', ...change };
}

function lowStock(change: Partial<DataGridSavedFilter> = {}): DataGridSavedFilter {
  return {
    id: 'low-stock',
    name: 'Low stock',
    query: { ...emptyDataGridQuery, filters: { status: 'low' } },
    layout: savedLayout({ hidden: ['location'], density: 'compact' }),
    isDefault: false,
    ...change,
  };
}

function outOfStock(change: Partial<DataGridSavedFilter> = {}): DataGridSavedFilter {
  return {
    id: 'out-of-stock',
    name: 'Out of stock',
    query: { ...emptyDataGridQuery, filters: { status: 'out' } },
    layout: savedLayout(),
    isDefault: false,
    ...change,
  };
}

function settingsWith(savedFilters: DataGridSavedFilter[]): DataGridSettings {
  return { version: 1, layout: null, savedFilters };
}

/** Storage that loads what it is given and records every save; a save can be made to fail. */
function createStorage(loaded: DataGridSettings | null = null) {
  const saves: DataGridSettings[] = [];
  let failures = 0;
  const storage: DataGridStorage = {
    load: vi.fn(() => Promise.resolve(loaded)),
    save: vi.fn((_gridId: string, settings: DataGridSettings) => {
      if (failures > 0) {
        failures -= 1;
        return Promise.reject(new Error('Storage is full'));
      }
      saves.push(settings);
      return Promise.resolve();
    }),
  };
  return {
    storage,
    saves,
    failNextSave: () => {
      failures += 1;
    },
  };
}

/** Storage that loads nothing and holds each save until the test finishes it. */
function createHeldSaveStorage() {
  let resolveSave: (() => void) | undefined;
  const storage: DataGridStorage = {
    load: vi.fn(() => Promise.resolve(null)),
    save: vi.fn(
      () =>
        new Promise<void>((resolve) => {
          resolveSave = resolve;
        }),
    ),
  };
  return {
    storage,
    finishSave: async () => {
      await act(async () => {
        resolveSave?.();
      });
    },
  };
}

/** Lets the load resolve and React commit what it set. */
async function settleLoad() {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });
}

function moreButton(): HTMLElement {
  return screen.getByRole('button', { name: 'More' });
}

function savedFiltersButton(): HTMLElement {
  return screen.getByRole('button', { name: 'Saved filters' });
}

function toolbarButtonNames(): string[] {
  const toolbar = screen.getByRole('toolbar', { name: 'Grid tools' });
  return within(toolbar)
    .getAllByRole('button')
    .map((button) => button.getAttribute('aria-label') ?? button.textContent ?? '');
}

/** The settings region: the second polite live region of the grid's card. */
function settingsRegion(): HTMLElement {
  const regions = document.querySelectorAll<HTMLElement>('section > [role="status"]');
  expect(regions).toHaveLength(2);
  return regions[1] as HTMLElement;
}

async function menuItemNames(user: ReturnType<typeof userEvent.setup>): Promise<string[]> {
  await user.click(moreButton());
  const menu = await screen.findByRole('menu');
  const names = [
    ...menu.querySelectorAll<HTMLElement>('[role="menuitem"], [role="menuitemcheckbox"]'),
  ].map((item) => item.textContent ?? '');
  await user.keyboard('{Escape}');
  await waitFor(() => expect(screen.queryByRole('menu')).not.toBeInTheDocument());
  return names;
}

async function openSaveDialog(user: ReturnType<typeof userEvent.setup>) {
  await user.click(moreButton());
  const menu = await screen.findByRole('menu');
  await user.click(within(menu).getByRole('menuitem', { name: 'Save current filter…' }));
  return screen.findByRole('dialog', { name: 'Save filter' });
}

async function openSavedFilters(user: ReturnType<typeof userEvent.setup>) {
  await user.click(savedFiltersButton());
  return screen.findByRole('dialog', { name: 'Saved filters' });
}

function statusCells(): string[] {
  const statusIndex = screen
    .getAllByRole('columnheader')
    .findIndex((header) => header.textContent === 'Status');
  return screen
    .getAllByRole('row')
    .slice(1)
    .map((row) => within(row).getAllByRole('gridcell')[statusIndex]?.textContent ?? '');
}

let restoreElementSize: () => void;

beforeEach(() => {
  restoreElementSize = installElementSize({ viewportHeight: 2000, rowHeight: 40 });
});

afterEach(() => {
  restoreElementSize();
});

describe('saving a filter', () => {
  it('saves the current query and layout under a name', async () => {
    const user = userEvent.setup();
    const { storage, saves } = createStorage();
    render(
      gridElement({
        storage,
        initialQuery: { filters: { status: 'low' } },
        initialColumnLayout: { hidden: ['location'] },
      }),
    );
    await settleLoad();
    // Save current filter comes first in the menu.
    expect(await menuItemNames(user)).toEqual([
      'Save current filter…',
      'Compact rows',
      'Reset layout',
    ]);
    const dialog = await openSaveDialog(user);
    const nameField = within(dialog).getByRole('textbox', { name: 'Name' });
    await waitFor(() => expect(nameField).toHaveFocus());
    await user.type(nameField, '  Low stock ');
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(saves).toHaveLength(1);
    expect(saves[0]?.savedFilters).toEqual([
      {
        id: expect.any(String),
        name: 'Low stock',
        query: { ...emptyDataGridQuery, filters: { status: 'low' } },
        layout: savedLayout({ hidden: ['location'] }),
        isDefault: false,
      },
    ]);
    expect(moreButton()).toHaveFocus();
    expect(settingsRegion()).toHaveTextContent('Saved filter Low stock.');

    // The new filter is marked applied.
    const popover = await openSavedFilters(user);
    expect(within(popover).getByRole('button', { name: 'Low stock' })).toHaveAttribute(
      'aria-current',
      'true',
    );
  });

  it('saves a filter as the default, clearing the other default', async () => {
    const user = userEvent.setup();
    const { storage, saves } = createStorage(settingsWith([lowStock({ isDefault: true })]));
    render(gridElement({ storage, initialQuery: {} }));
    await settleLoad();
    const dialog = await openSaveDialog(user);
    await user.type(within(dialog).getByRole('textbox', { name: 'Name' }), 'Everything');
    await user.click(within(dialog).getByRole('checkbox', { name: 'Use as my default' }));
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(
      saves[0]?.savedFilters.map((savedFilter) => [savedFilter.name, savedFilter.isDefault]),
    ).toEqual([
      ['Low stock', false],
      ['Everything', true],
    ]);
  });

  it('re-saving the default under its name keeps it the default', async () => {
    const user = userEvent.setup();
    const { storage, saves } = createStorage(
      settingsWith([lowStock({ isDefault: true }), outOfStock()]),
    );
    render(gridElement({ storage, initialQuery: { filters: { status: 'in stock' } } }));
    await settleLoad();
    const dialog = await openSaveDialog(user);
    await user.type(within(dialog).getByRole('textbox', { name: 'Name' }), 'Low stock');
    // The box stays unticked: the replaced entry keeps its default.
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(
      saves[0]?.savedFilters.map((savedFilter) => [savedFilter.id, savedFilter.isDefault]),
    ).toEqual([
      ['low-stock', true],
      ['out-of-stock', false],
    ]);
    expect(saves[0]?.savedFilters[0]?.query.filters).toEqual({ status: 'in stock' });
  });

  it('an empty name shows the error and keeps the dialog open', async () => {
    const user = userEvent.setup();
    const { storage } = createStorage();
    render(gridElement({ storage }));
    await settleLoad();
    const dialog = await openSaveDialog(user);
    const nameField = within(dialog).getByRole('textbox', { name: 'Name' });
    await user.type(nameField, '   ');
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));
    expect(nameField).toHaveAttribute('aria-invalid', 'true');
    expect(nameField).toHaveAccessibleDescription(expect.stringContaining('Enter a name.'));
    // Focus moves to the field, so a screen reader reads it with its error.
    expect(nameField).toHaveFocus();
    expect(screen.getByRole('dialog', { name: 'Save filter' })).toBeInTheDocument();
    expect(storage.save).not.toHaveBeenCalled();
  });

  it('Enter on an empty name announces the error, as focus is already in the field', async () => {
    const user = userEvent.setup();
    const { storage } = createStorage();
    render(gridElement({ storage }));
    await settleLoad();
    const dialog = await openSaveDialog(user);
    const nameField = within(dialog).getByRole('textbox', { name: 'Name' });
    await waitFor(() => expect(nameField).toHaveFocus());
    const dialogRegion = within(dialog).getByRole('status');
    expect(dialogRegion).toHaveTextContent(/^$/);
    await user.keyboard('{Enter}');
    expect(dialogRegion).toHaveTextContent('Enter a name.');
    expect(nameField).toHaveAttribute('aria-invalid', 'true');
    // A second try is a change of text, so it is spoken again.
    const firstText = dialogRegion.textContent;
    await user.keyboard('{Enter}');
    expect(dialogRegion.textContent).not.toBe(firstText);
    expect(dialogRegion).toHaveTextContent('Enter a name.');
  });

  it('Enter in the name field saves', async () => {
    const user = userEvent.setup();
    const { storage, saves } = createStorage();
    render(gridElement({ storage }));
    await settleLoad();
    const dialog = await openSaveDialog(user);
    await user.type(within(dialog).getByRole('textbox', { name: 'Name' }), 'Everything{Enter}');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(saves[0]?.savedFilters.map((savedFilter) => savedFilter.name)).toEqual(['Everything']);
  });

  it('Cancel closes without saving and returns focus to the more button', async () => {
    const user = userEvent.setup();
    const { storage } = createStorage();
    render(gridElement({ storage }));
    await settleLoad();
    const dialog = await openSaveDialog(user);
    await user.type(within(dialog).getByRole('textbox', { name: 'Name' }), 'Low stock');
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(storage.save).not.toHaveBeenCalled();
    expect(moreButton()).toHaveFocus();
    // The next opening starts empty.
    const reopened = await openSaveDialog(user);
    expect(within(reopened).getByRole('textbox', { name: 'Name' })).toHaveValue('');
  });

  it('a name over 80 characters cannot be typed', async () => {
    const user = userEvent.setup();
    const { storage } = createStorage();
    render(gridElement({ storage }));
    await settleLoad();
    const dialog = await openSaveDialog(user);
    const nameField = within(dialog).getByRole<HTMLInputElement>('textbox', { name: 'Name' });
    await user.type(nameField, 'x'.repeat(90));
    expect(nameField.value).toHaveLength(80);
  });

  it('a name matching another ignoring case warns, and saving replaces it', async () => {
    const user = userEvent.setup();
    const { storage, saves } = createStorage(settingsWith([lowStock(), outOfStock()]));
    render(gridElement({ storage, initialQuery: { filters: { status: 'in stock' } } }));
    await settleLoad();
    const dialog = await openSaveDialog(user);
    const nameField = within(dialog).getByRole('textbox', { name: 'Name' });
    const dialogRegion = within(dialog).getByRole('status');
    await user.type(nameField, 'LOW stoc');
    expect(dialogRegion).toHaveTextContent(/^$/);
    await user.type(nameField, 'k');
    expect(nameField).toHaveAccessibleDescription(
      'A saved filter named “Low stock” exists. Saving replaces it.',
    );
    // A description is not read as it appears, so the dialog's live region says it too.
    expect(dialogRegion).toHaveTextContent(
      'A saved filter named “Low stock” exists. Saving replaces it.',
    );
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    const savedFilters = saves[0]?.savedFilters ?? [];
    expect(savedFilters.map((savedFilter) => [savedFilter.id, savedFilter.name])).toEqual([
      ['low-stock', 'LOW stock'],
      ['out-of-stock', 'Out of stock'],
    ]);
    expect(savedFilters[0]?.query.filters).toEqual({ status: 'in stock' });
  });

  it('while a new name saves, the dialog does not warn that it exists', async () => {
    const user = userEvent.setup();
    const { storage, finishSave } = createHeldSaveStorage();
    render(gridElement({ storage }));
    await settleLoad();
    const dialog = await openSaveDialog(user);
    const nameField = within(dialog).getByRole('textbox', { name: 'Name' });
    await user.type(nameField, 'Fresh');
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));
    expect(storage.save).toHaveBeenCalledTimes(1);
    expect(dialog).not.toHaveTextContent('exists');
    expect(nameField).not.toHaveAccessibleDescription(expect.stringContaining('exists'));
    await finishSave();
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('a query change while the save is out leaves the new filter unmarked', async () => {
    const user = userEvent.setup();
    const { storage, finishSave } = createHeldSaveStorage();
    render(gridElement({ storage }));
    await settleLoad();
    const dialog = await openSaveDialog(user);
    await user.type(within(dialog).getByRole('textbox', { name: 'Name' }), 'Fresh');
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    // The grid no longer shows the saved query once the user sorts.
    await user.click(screen.getByRole('columnheader', { name: 'Name' }));
    await finishSave();
    await settleLoad();
    const popover = await openSavedFilters(user);
    expect(within(popover).getByRole('button', { name: 'Fresh' })).not.toHaveAttribute(
      'aria-current',
    );
  });

  it('a failed save keeps the dialog open with the name and announces the failure', async () => {
    const user = userEvent.setup();
    const onSettingsError = vi.fn();
    const { storage, failNextSave } = createStorage();
    render(gridElement({ storage, onSettingsError }));
    await settleLoad();
    failNextSave();
    const dialog = await openSaveDialog(user);
    const nameField = within(dialog).getByRole('textbox', { name: 'Name' });
    await user.type(nameField, 'Low stock');
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));
    // Said inside the dialog: a modal dialog may hide the grid's region from assistive technology.
    const dialogRegion = within(dialog).getByRole('status');
    await waitFor(() => expect(dialogRegion).toHaveTextContent(saveFailedText));
    expect(settingsRegion()).not.toHaveTextContent(saveFailedText);
    expect(screen.getByRole('dialog', { name: 'Save filter' })).toBeInTheDocument();
    expect(nameField).toHaveValue('Low stock');
    expect(onSettingsError).toHaveBeenCalledWith(expect.any(Error), 'save');
    // The rollback leaves nothing saved, so no saved-filters button.
    expect(screen.queryByRole('button', { name: 'Saved filters' })).toBeNull();

    // A second failure is said again.
    failNextSave();
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(dialogRegion.textContent).toBe(`${saveFailedText}\u00a0`));
    expect(settingsRegion()).not.toHaveTextContent(saveFailedText);
  });

  it('a failed save after the dialog has closed is said in the grid region', async () => {
    const user = userEvent.setup();
    let failSave: ((error: Error) => void) | undefined;
    const storage: DataGridStorage = {
      load: vi.fn(() => Promise.resolve(null)),
      save: vi.fn(
        () =>
          new Promise<void>((_resolve, reject) => {
            failSave = reject;
          }),
      ),
    };
    render(gridElement({ storage, onSettingsError: vi.fn() }));
    await settleLoad();
    const dialog = await openSaveDialog(user);
    await user.type(within(dialog).getByRole('textbox', { name: 'Name' }), 'Low stock');
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await act(async () => {
      failSave?.(new Error('Storage is full'));
    });
    await waitFor(() => expect(settingsRegion()).toHaveTextContent(saveFailedText));
  });
});

describe('by keyboard alone', () => {
  it('reaches More through the toolbar, opens Save current filter, and Escape returns to More', async () => {
    const user = userEvent.setup();
    const { storage } = createStorage(settingsWith([lowStock()]));
    render(gridElement({ storage, initialQuery: {} }));
    await settleLoad();
    await user.tab();
    expect(screen.getByRole('button', { name: 'Filters' })).toHaveFocus();
    await user.keyboard('{ArrowRight}{ArrowRight}{ArrowRight}');
    expect(moreButton()).toHaveFocus();
    await user.keyboard('{Enter}');
    const menu = await screen.findByRole('menu');
    await waitFor(() =>
      expect(within(menu).getByRole('menuitem', { name: 'Save current filter…' })).toHaveFocus(),
    );
    await user.keyboard('{Enter}');
    const dialog = await screen.findByRole('dialog', { name: 'Save filter' });
    await waitFor(() =>
      expect(within(dialog).getByRole('textbox', { name: 'Name' })).toHaveFocus(),
    );
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(moreButton()).toHaveFocus();
    expect(storage.save).not.toHaveBeenCalled();

    // Again, saving with Enter: focus comes back to More too.
    await user.keyboard('{Enter}');
    const menuAgain = await screen.findByRole('menu');
    await waitFor(() =>
      expect(
        within(menuAgain).getByRole('menuitem', { name: 'Save current filter…' }),
      ).toHaveFocus(),
    );
    await user.keyboard('{Enter}');
    const reopened = await screen.findByRole('dialog', { name: 'Save filter' });
    await waitFor(() =>
      expect(within(reopened).getByRole('textbox', { name: 'Name' })).toHaveFocus(),
    );
    await user.keyboard('Mine{Enter}');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await waitFor(() => expect(moreButton()).toHaveFocus());
    expect(storage.save).toHaveBeenCalledTimes(1);
  });
});

describe('the saved-filters popover', () => {
  it('applying a saved filter sets its query and layout and marks it', async () => {
    const user = userEvent.setup();
    const onQueryChange = vi.fn();
    const onColumnLayoutChange = vi.fn();
    const { storage } = createStorage(settingsWith([lowStock(), outOfStock()]));
    render(gridElement({ storage, onQueryChange, onColumnLayoutChange }));
    await settleLoad();
    expect(toolbarButtonNames()).toEqual(['Filters', 'Saved filters', 'Columns', 'More']);
    expect(savedFiltersButton()).toHaveAttribute('aria-pressed', 'false');

    const popover = await openSavedFilters(user);
    expect(savedFiltersButton()).toHaveAttribute('aria-pressed', 'true');
    const applyButtons = within(popover)
      .getAllByRole('listitem')
      .map((item) => within(item).getAllByRole('button')[0]?.textContent);
    expect(applyButtons).toEqual(['Low stock', 'Out of stock']);
    expect(within(popover).getByRole('button', { name: 'Low stock' })).not.toHaveAttribute(
      'aria-current',
    );
    await user.click(within(popover).getByRole('button', { name: 'Low stock' }));

    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: 'Saved filters' })).not.toBeInTheDocument(),
    );
    expect(new Set(statusCells())).toEqual(new Set(['low']));
    expect(screen.queryByRole('columnheader', { name: 'Location' })).toBeNull();
    expect(screen.getByRole('grid')).toHaveAttribute('data-density', 'compact');
    expect(onQueryChange).toHaveBeenLastCalledWith(
      expect.objectContaining({ filters: { status: 'low' } }),
    );
    expect(onColumnLayoutChange).toHaveBeenLastCalledWith(
      expect.objectContaining({ hidden: ['location'] }),
    );
    expect(settingsRegion()).toHaveTextContent('Applied saved filter Low stock.');

    const reopened = await openSavedFilters(user);
    expect(within(reopened).getByRole('button', { name: 'Low stock' })).toHaveAttribute(
      'aria-current',
      'true',
    );
    expect(within(reopened).getByRole('button', { name: 'Out of stock' })).not.toHaveAttribute(
      'aria-current',
    );
  });

  it('the default filter applied on load is marked applied', async () => {
    const user = userEvent.setup();
    const { storage } = createStorage(settingsWith([lowStock({ isDefault: true }), outOfStock()]));
    render(gridElement({ storage }));
    await settleLoad();
    expect(new Set(statusCells())).toEqual(new Set(['low']));
    const popover = await openSavedFilters(user);
    expect(within(popover).getByRole('button', { name: 'Low stock' })).toHaveAttribute(
      'aria-current',
      'true',
    );
    expect(within(popover).getByRole('button', { name: 'Out of stock' })).not.toHaveAttribute(
      'aria-current',
    );
  });

  it('an app change to a controlled query unmarks the applied filter', async () => {
    const user = userEvent.setup();
    const { storage } = createStorage(settingsWith([lowStock(), outOfStock()]));
    function ControlledGrid({ appQuery }: { appQuery?: DataGridQuery }) {
      const [query, setQuery] = useState<DataGridQuery>(emptyDataGridQuery);
      return gridElement({ storage, query: appQuery ?? query, onQueryChange: setQuery });
    }
    const { rerender } = render(<ControlledGrid />);
    await settleLoad();
    const popover = await openSavedFilters(user);
    await user.click(within(popover).getByRole('button', { name: 'Low stock' }));
    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: 'Saved filters' })).not.toBeInTheDocument(),
    );
    // The app's echo of the apply keeps the mark.
    expect(new Set(statusCells())).toEqual(new Set(['low']));
    const marked = await openSavedFilters(user);
    expect(within(marked).getByRole('button', { name: 'Low stock' })).toHaveAttribute(
      'aria-current',
      'true',
    );
    await user.keyboard('{Escape}');
    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: 'Saved filters' })).not.toBeInTheDocument(),
    );

    rerender(<ControlledGrid appQuery={{ ...emptyDataGridQuery, filters: { status: 'out' } }} />);
    expect(new Set(statusCells())).toEqual(new Set(['out']));
    const reopened = await openSavedFilters(user);
    for (const name of ['Low stock', 'Out of stock']) {
      expect(within(reopened).getByRole('button', { name })).not.toHaveAttribute('aria-current');
    }
  });

  it('changing a filter unmarks it', async () => {
    const user = userEvent.setup();
    const { storage } = createStorage(settingsWith([lowStock()]));
    render(gridElement({ storage }));
    await settleLoad();
    const popover = await openSavedFilters(user);
    await user.click(within(popover).getByRole('button', { name: 'Low stock' }));
    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: 'Saved filters' })).not.toBeInTheDocument(),
    );
    // A sort is a change to the query.
    await user.click(screen.getByRole('columnheader', { name: 'Name' }));
    const reopened = await openSavedFilters(user);
    expect(within(reopened).getByRole('button', { name: 'Low stock' })).not.toHaveAttribute(
      'aria-current',
    );
  });

  it('the default toggle moves the default and announces it', async () => {
    const user = userEvent.setup();
    const { storage, saves } = createStorage(
      settingsWith([lowStock({ isDefault: true }), outOfStock()]),
    );
    render(gridElement({ storage, initialQuery: {} }));
    await settleLoad();
    const popover = await openSavedFilters(user);
    expect(within(popover).getByText('Default')).toBeInTheDocument();
    const lowToggle = within(popover).getByRole('button', { name: 'Use Low stock as my default' });
    const outToggle = within(popover).getByRole('button', {
      name: 'Use Out of stock as my default',
    });
    expect(lowToggle).toHaveAttribute('aria-pressed', 'true');
    expect(outToggle).toHaveAttribute('aria-pressed', 'false');

    await user.click(outToggle);
    await waitFor(() =>
      expect(settingsRegion()).toHaveTextContent('Out of stock is now your default.'),
    );
    expect(
      saves.at(-1)?.savedFilters.map((savedFilter) => [savedFilter.id, savedFilter.isDefault]),
    ).toEqual([
      ['low-stock', false],
      ['out-of-stock', true],
    ]);
    expect(lowToggle).toHaveAttribute('aria-pressed', 'false');
    expect(outToggle).toHaveAttribute('aria-pressed', 'true');
    // The tag follows the default.
    const outRow = outToggle.closest('li') as HTMLElement;
    expect(within(outRow).getByText('Default')).toBeInTheDocument();
    expect(within(popover).getAllByText('Default')).toHaveLength(1);
  });

  it('the pressed default star is filled, the others are outlines', async () => {
    const user = userEvent.setup();
    const { storage } = createStorage(settingsWith([lowStock({ isDefault: true }), outOfStock()]));
    render(gridElement({ storage, initialQuery: {} }));
    await settleLoad();
    const popover = await openSavedFilters(user);
    const starOf = (name: string) =>
      within(popover)
        .getByRole('button', { name: `Use ${name} as my default` })
        .querySelector('svg');
    expect(starOf('Low stock')).toHaveAttribute('fill', 'currentColor');
    expect(starOf('Out of stock')).toHaveAttribute('fill', 'none');
  });

  it('pressing it again clears the default', async () => {
    const user = userEvent.setup();
    const { storage, saves } = createStorage(settingsWith([lowStock({ isDefault: true })]));
    render(gridElement({ storage, initialQuery: {} }));
    await settleLoad();
    const popover = await openSavedFilters(user);
    const toggle = within(popover).getByRole('button', { name: 'Use Low stock as my default' });
    await user.click(toggle);
    await waitFor(() => expect(settingsRegion()).toHaveTextContent('No default filter.'));
    expect(saves.at(-1)?.savedFilters[0]?.isDefault).toBe(false);
    expect(toggle).toHaveAttribute('aria-pressed', 'false');
    expect(within(popover).queryByText('Default')).toBeNull();
  });

  it('a failed default change rolls back and announces the failure', async () => {
    const user = userEvent.setup();
    const { storage, failNextSave } = createStorage(settingsWith([lowStock(), outOfStock()]));
    render(gridElement({ storage }));
    await settleLoad();
    failNextSave();
    const popover = await openSavedFilters(user);
    const toggle = within(popover).getByRole('button', { name: 'Use Low stock as my default' });
    await user.click(toggle);
    await waitFor(() => expect(settingsRegion()).toHaveTextContent(saveFailedText));
    expect(toggle).toHaveAttribute('aria-pressed', 'false');
  });

  it('deleting a filter removes it and announces it', async () => {
    const user = userEvent.setup();
    const { storage, saves } = createStorage(settingsWith([lowStock(), outOfStock()]));
    render(gridElement({ storage }));
    await settleLoad();
    const popover = await openSavedFilters(user);
    await user.click(within(popover).getByRole('button', { name: 'Delete Low stock' }));
    await waitFor(() =>
      expect(settingsRegion()).toHaveTextContent('Deleted saved filter Low stock.'),
    );
    expect(saves.at(-1)?.savedFilters.map((savedFilter) => savedFilter.id)).toEqual([
      'out-of-stock',
    ]);
    expect(within(popover).queryByRole('button', { name: 'Low stock' })).toBeNull();
    // Focus moves to the entry now in its place.
    expect(within(popover).getByRole('button', { name: 'Delete Out of stock' })).toHaveFocus();
  });

  it('deleting the applied filter unmarks it', async () => {
    const user = userEvent.setup();
    // The default layout, so that applying it schedules no layout save to fail instead.
    const { storage, failNextSave } = createStorage(
      settingsWith([lowStock({ layout: savedLayout() }), outOfStock()]),
    );
    render(gridElement({ storage }));
    await settleLoad();
    const popover = await openSavedFilters(user);
    await user.click(within(popover).getByRole('button', { name: 'Low stock' }));
    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: 'Saved filters' })).not.toBeInTheDocument(),
    );
    // A delete that fails brings the filter back, unmarked.
    failNextSave();
    const reopened = await openSavedFilters(user);
    await user.click(within(reopened).getByRole('button', { name: 'Delete Low stock' }));
    await waitFor(() => expect(settingsRegion()).toHaveTextContent(saveFailedText));
    expect(within(reopened).getByRole('button', { name: 'Low stock' })).not.toHaveAttribute(
      'aria-current',
    );
  });

  it('a failed delete puts it back and announces the failure', async () => {
    const user = userEvent.setup();
    const onSettingsError = vi.fn();
    const { storage, failNextSave } = createStorage(settingsWith([lowStock(), outOfStock()]));
    render(gridElement({ storage, onSettingsError }));
    await settleLoad();
    failNextSave();
    const popover = await openSavedFilters(user);
    await user.click(within(popover).getByRole('button', { name: 'Delete Low stock' }));
    await waitFor(() => expect(settingsRegion()).toHaveTextContent(saveFailedText));
    const names = within(popover)
      .getAllByRole('listitem')
      .map((item) => within(item).getAllByRole('button')[0]?.textContent);
    expect(names).toEqual(['Low stock', 'Out of stock']);
    expect(onSettingsError).toHaveBeenCalledWith(expect.any(Error), 'save');
  });

  it('deleting the last filter removes the button and moves focus to the more button', async () => {
    const user = userEvent.setup();
    const { storage } = createStorage(settingsWith([lowStock()]));
    render(gridElement({ storage }));
    await settleLoad();
    const popover = await openSavedFilters(user);
    await user.click(within(popover).getByRole('button', { name: 'Delete Low stock' }));
    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: 'Saved filters' })).not.toBeInTheDocument(),
    );
    expect(screen.queryByRole('button', { name: 'Saved filters' })).toBeNull();
    expect(moreButton()).toHaveFocus();
  });
});

describe('when the grid is hidden and shown again', () => {
  /** Storage whose loads wait for the test; saves resolve unless one is held. */
  function createSlowStorage(stored: DataGridSettings) {
    const loads: ((settings: DataGridSettings | null) => void)[] = [];
    const saves: DataGridSettings[] = [];
    const heldSaves: ((outcome: 'saved' | 'failed') => void)[] = [];
    let holdSaves = false;
    const storage: DataGridStorage = {
      load: vi.fn(
        () =>
          new Promise<DataGridSettings | null>((resolve) => {
            loads.push(resolve);
          }),
      ),
      save: vi.fn((_gridId: string, settings: DataGridSettings) => {
        if (!holdSaves) {
          saves.push(settings);
          return Promise.resolve();
        }
        return new Promise<void>((resolve, reject) => {
          heldSaves.push((outcome) => {
            if (outcome === 'failed') {
              reject(new Error('Storage is full'));
              return;
            }
            saves.push(settings);
            resolve();
          });
        });
      }),
    };
    return {
      storage,
      saves,
      answerLoad: async (index: number) => {
        await act(async () => {
          loads[index]?.(stored);
        });
        await settleLoad();
      },
      holdNextSaves: () => {
        holdSaves = true;
      },
      releaseSaves: async (outcome: 'saved' | 'failed' = 'saved') => {
        holdSaves = false;
        await act(async () => {
          for (const release of heldSaves.splice(0)) release(outcome);
        });
        await settleLoad();
      },
    };
  }

  function hostElement(
    storage: DataGridStorage,
    visible: boolean,
    overrides: Partial<GridProps> = {},
  ) {
    return (
      <Activity mode={visible ? 'visible' : 'hidden'}>
        {gridElement({ storage, ...overrides })}
      </Activity>
    );
  }

  it('saves nothing until storage is read again, and keeps the filter the user applied', async () => {
    const user = userEvent.setup();
    const stored = settingsWith([
      lowStock({ isDefault: true, layout: savedLayout() }),
      outOfStock(),
    ]);
    const { storage, saves, answerLoad } = createSlowStorage(stored);
    const { rerender } = render(hostElement(storage, true));
    await answerLoad(0);
    expect(new Set(statusCells())).toEqual(new Set(['low']));
    const popover = await openSavedFilters(user);
    await user.click(within(popover).getByRole('button', { name: 'Out of stock' }));
    expect(new Set(statusCells())).toEqual(new Set(['out']));

    rerender(hostElement(storage, false));
    rerender(hostElement(storage, true));
    await settleLoad();
    expect(storage.load).toHaveBeenCalledTimes(2);
    // Nothing can be saved over storage the grid has not read again.
    expect(screen.queryByRole('button', { name: 'Saved filters' })).toBeNull();
    expect(storage.save).not.toHaveBeenCalled();

    await answerLoad(1);
    // The user's filter stays: the default is applied on the first load only.
    expect(new Set(statusCells())).toEqual(new Set(['out']));
    const reopened = await openSavedFilters(user);
    expect(within(reopened).getByRole('button', { name: 'Out of stock' })).toHaveAttribute(
      'aria-current',
      'true',
    );
    await user.click(
      within(reopened).getByRole('button', { name: 'Use Out of stock as my default' }),
    );
    await waitFor(() => expect(saves).toHaveLength(1));
    expect(
      saves[0]?.savedFilters.map((savedFilter) => [savedFilter.id, savedFilter.isDefault]),
    ).toEqual([
      ['low-stock', false],
      ['out-of-stock', true],
    ]);
  });

  it('reads storage again only once a save sent before hiding has landed', async () => {
    const user = userEvent.setup();
    const stored = settingsWith([lowStock({ layout: savedLayout() }), outOfStock()]);
    const { storage, answerLoad, holdNextSaves, releaseSaves } = createSlowStorage(stored);
    const { rerender } = render(hostElement(storage, true));
    await answerLoad(0);
    holdNextSaves();
    const popover = await openSavedFilters(user);
    await user.click(
      within(popover).getByRole('button', { name: 'Use Out of stock as my default' }),
    );
    expect(storage.save).toHaveBeenCalledTimes(1);

    rerender(hostElement(storage, false));
    rerender(hostElement(storage, true));
    await settleLoad();
    expect(storage.load).toHaveBeenCalledTimes(1);
    await releaseSaves();
    expect(storage.load).toHaveBeenCalledTimes(2);
  });

  it('a save in flight when hidden settles with its own outcome, and later saves with theirs', async () => {
    const user = userEvent.setup();
    const stored = settingsWith([lowStock({ layout: savedLayout() }), outOfStock()]);
    const { storage, saves, answerLoad, holdNextSaves, releaseSaves } = createSlowStorage(stored);
    const { rerender } = render(hostElement(storage, true));
    await answerLoad(0);
    holdNextSaves();
    const dialog = await openSaveDialog(user);
    await user.type(within(dialog).getByRole('textbox', { name: 'Name' }), 'Fresh');
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));
    expect(storage.save).toHaveBeenCalledTimes(1);

    rerender(hostElement(storage, false));
    rerender(hostElement(storage, true));
    await settleLoad();
    await releaseSaves();
    expect(settingsRegion()).toHaveTextContent('Saved filter Fresh.');
    // The save landed, so the dialog does not come back once storage is read.
    await answerLoad(1);
    expect(screen.queryByRole('dialog', { name: 'Save filter' })).toBeNull();
    const popover = await openSavedFilters(user);
    await user.click(
      within(popover).getByRole('button', { name: 'Use Out of stock as my default' }),
    );
    await waitFor(() => expect(saves).toHaveLength(2));
    await waitFor(() =>
      expect(settingsRegion()).toHaveTextContent('Out of stock is now your default.'),
    );
  });

  it('a save that fails after the grid is shown again answers its dialog, not a later save', async () => {
    const user = userEvent.setup();
    const stored = settingsWith([outOfStock()]);
    const { storage, saves, answerLoad, holdNextSaves, releaseSaves } = createSlowStorage(stored);
    const onSettingsError = vi.fn();
    const { rerender } = render(hostElement(storage, true, { onSettingsError }));
    await answerLoad(0);
    holdNextSaves();
    const dialog = await openSaveDialog(user);
    await user.type(within(dialog).getByRole('textbox', { name: 'Name' }), 'Fresh');
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));

    rerender(hostElement(storage, false, { onSettingsError }));
    rerender(hostElement(storage, true, { onSettingsError }));
    await settleLoad();
    await releaseSaves('failed');
    expect(settingsRegion()).toHaveTextContent(saveFailedText);
    // The app hears of it too, once.
    expect(onSettingsError).toHaveBeenCalledExactlyOnceWith(expect.any(Error), 'save');

    // The dialog is still open once storage is read, and its next save is answered on its own.
    await answerLoad(1);
    const reopened = await screen.findByRole('dialog', { name: 'Save filter' });
    const saveButton = within(reopened).getByRole('button', { name: 'Save' });
    expect(saveButton).not.toHaveAttribute('aria-busy', 'true');
    await user.type(within(reopened).getByRole('textbox', { name: 'Name' }), 'Fresher');
    await user.click(saveButton);
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(saves).toHaveLength(1);
    expect(saves[0]?.savedFilters.map((savedFilter) => savedFilter.name)).toEqual([
      'Out of stock',
      'Fresher',
    ]);
    expect(settingsRegion()).toHaveTextContent('Saved filter Fresher.');
    expect(onSettingsError).toHaveBeenCalledTimes(1);
  });

  it('two hide and show cycles inside one save read storage only once it has landed', async () => {
    const user = userEvent.setup();
    const stored = settingsWith([lowStock({ layout: savedLayout() }), outOfStock()]);
    const { storage, answerLoad, holdNextSaves, releaseSaves } = createSlowStorage(stored);
    const { rerender } = render(hostElement(storage, true));
    await answerLoad(0);
    holdNextSaves();
    const popover = await openSavedFilters(user);
    await user.click(
      within(popover).getByRole('button', { name: 'Use Out of stock as my default' }),
    );

    for (let cycle = 0; cycle < 2; cycle += 1) {
      rerender(hostElement(storage, false));
      rerender(hostElement(storage, true));
      await settleLoad();
    }
    expect(storage.load).toHaveBeenCalledTimes(1);
    await releaseSaves();
    await waitFor(() => expect(storage.load).toHaveBeenCalledTimes(2));
  });

  it('a layout change waiting to save when hidden is saved once storage is read', async () => {
    const user = userEvent.setup();
    const { storage, saves, answerLoad } = createSlowStorage(settingsWith([outOfStock()]));
    const { rerender } = render(hostElement(storage, true));
    await user.click(moreButton());
    const menu = await screen.findByRole('menu');
    await user.click(within(menu).getByRole('menuitemcheckbox', { name: 'Compact rows' }));
    rerender(hostElement(storage, false));
    rerender(hostElement(storage, true));
    await settleLoad();
    await answerLoad(1);
    await waitFor(() => expect(saves).toHaveLength(1));
    expect(saves[0]?.layout?.density).toBe('compact');
    expect(saves[0]?.savedFilters.map((savedFilter) => savedFilter.id)).toEqual(['out-of-stock']);
  });

  it('a first load still pending when hidden applies the default once read', async () => {
    const stored = settingsWith([lowStock({ isDefault: true, layout: savedLayout() })]);
    const { storage, answerLoad } = createSlowStorage(stored);
    const { rerender } = render(hostElement(storage, true));
    rerender(hostElement(storage, false));
    rerender(hostElement(storage, true));
    await settleLoad();
    await answerLoad(1);
    expect(new Set(statusCells())).toEqual(new Set(['low']));
  });
});

describe('when saved filters are off', () => {
  async function expectNoSavedFilters(user: ReturnType<typeof userEvent.setup>) {
    expect(screen.queryByRole('button', { name: 'Saved filters' })).toBeNull();
    expect(await menuItemNames(user)).not.toContain('Save current filter…');
  }

  it('no saved-filters button with a read-only query, before the load resolves, or after a load failure', async () => {
    const user = userEvent.setup();
    const stored = settingsWith([lowStock()]);

    // A read-only query.
    const readOnly = createStorage(stored);
    const { unmount: unmountReadOnly } = render(
      gridElement({ storage: readOnly.storage, query: emptyDataGridQuery }),
    );
    await settleLoad();
    await expectNoSavedFilters(user);
    unmountReadOnly();

    // A load still pending.
    const pending: DataGridStorage = {
      load: () => new Promise(() => {}),
      save: vi.fn(() => Promise.resolve()),
    };
    const { unmount: unmountPending } = render(gridElement({ storage: pending }));
    await settleLoad();
    await expectNoSavedFilters(user);
    unmountPending();

    // A load that failed.
    const failing: DataGridStorage = {
      load: () => Promise.reject(new Error('Unreadable')),
      save: vi.fn(() => Promise.resolve()),
    };
    render(gridElement({ storage: failing, onSettingsError: vi.fn() }));
    await settleLoad();
    await expectNoSavedFilters(user);
    expect(failing.save).not.toHaveBeenCalled();
  });

  it('a controlled query with a handler still saves filters', async () => {
    const user = userEvent.setup();
    const { storage } = createStorage(settingsWith([lowStock()]));
    render(gridElement({ storage, query: emptyDataGridQuery, onQueryChange: vi.fn() }));
    await settleLoad();
    expect(savedFiltersButton()).toBeInTheDocument();
    expect(await menuItemNames(user)).toContain('Save current filter…');
  });
});

describe('accessibility', () => {
  it('axe passes with the popover open', async () => {
    const user = userEvent.setup();
    const { storage } = createStorage(settingsWith([lowStock({ isDefault: true }), outOfStock()]));
    render(gridElement({ storage, initialQuery: {} }));
    await settleLoad();
    await openSavedFilters(user);
    expect(await axeDocument()).toHaveNoViolations();
  });

  it('axe passes with the dialog open', async () => {
    const user = userEvent.setup();
    const { storage } = createStorage(settingsWith([lowStock()]));
    render(gridElement({ storage }));
    await settleLoad();
    const dialog = await openSaveDialog(user);
    await user.type(within(dialog).getByRole('textbox', { name: 'Name' }), 'low stock');
    expect(await axeDocument()).toHaveNoViolations();
  });
});
