import { describe, expect, it } from 'vitest';
import { filterableInventoryColumns } from './fixtures';
import {
  emptyDataGridSettings,
  normaliseGridSettings,
  rebaseSavedLayout,
  savedLayoutOf,
} from './settings';
import type { DataGridSavedLayout, DataGridSettings } from './types';

const columns = filterableInventoryColumns;

function savedFilterOf(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id: 'filter-1',
    name: 'Low stock',
    query: { sorting: [], filters: { status: 'low' }, matchMode: 'all', search: '' },
    layout: { order: [], widths: {}, hidden: [], density: 'comfortable' },
    isDefault: false,
    ...overrides,
  };
}

function settingsOf(savedFilters: unknown[]): unknown {
  return { version: 1, layout: null, savedFilters };
}

function normalisedFilters(savedFilters: unknown[]) {
  return normaliseGridSettings(settingsOf(savedFilters), columns, 'comfortable')?.savedFilters;
}

describe('normaliseGridSettings', () => {
  it('is null when the stored value is not version 1 settings', () => {
    expect(normaliseGridSettings(null, columns, 'comfortable')).toBeNull();
    expect(normaliseGridSettings('settings', columns, 'comfortable')).toBeNull();
    expect(normaliseGridSettings([], columns, 'comfortable')).toBeNull();
    expect(normaliseGridSettings({}, columns, 'comfortable')).toBeNull();
    expect(normaliseGridSettings({ version: 2 }, columns, 'comfortable')).toBeNull();
    expect(normaliseGridSettings({ version: '1' }, columns, 'comfortable')).toBeNull();
  });

  it('gives the empty settings when both lists are missing', () => {
    expect(normaliseGridSettings({ version: 1 }, columns, 'comfortable')).toEqual(
      emptyDataGridSettings,
    );
  });

  it('gives a null layout for a malformed one and no filters for a malformed list', () => {
    expect(
      normaliseGridSettings(
        { version: 1, layout: 'wide', savedFilters: { name: 'x' } },
        columns,
        'comfortable',
      ),
    ).toEqual(emptyDataGridSettings);
  });

  it('keeps a valid layout and drops its unknown ids', () => {
    const settings = normaliseGridSettings(
      {
        version: 1,
        layout: {
          order: ['ghost', 'status', 'sku'],
          widths: { sku: 200, ghost: 90, name: 'wide' },
          hidden: ['location', 'ghost'],
          density: 'compact',
        },
      },
      columns,
      'comfortable',
    );
    expect(settings?.layout).toEqual({
      order: ['status', 'sku', 'name', 'category', 'location', 'quantity', 'updated'],
      widths: { sku: 200 },
      hidden: ['location'],
      density: 'compact',
    });
  });

  it('takes the default density when the stored one is not a density', () => {
    const settings = normaliseGridSettings(
      { version: 1, layout: { order: [], widths: {}, hidden: [], density: 'huge' } },
      columns,
      'compact',
    );
    expect(settings?.layout?.density).toBe('compact');
    const missing = normaliseGridSettings(
      { version: 1, layout: { order: [], widths: {}, hidden: [] } },
      columns,
      'comfortable',
    );
    expect(missing?.layout?.density).toBe('comfortable');
  });

  it('drops a filter on an unknown column from a saved query', () => {
    const [saved] =
      normalisedFilters([
        savedFilterOf({
          query: {
            sorting: [],
            filters: { status: 'low', ghost: 'x', quantity: '3', name: '  bolt  ' },
            matchMode: 'any',
            search: ' hex ',
          },
        }),
      ]) ?? [];
    expect(saved?.query).toEqual({
      sorting: [],
      filters: { status: 'low', name: 'bolt' },
      matchMode: 'any',
      search: 'hex',
    });
  });

  it('keeps only well-formed sorts on known columns and survives a malformed query', () => {
    const [saved, malformed] =
      normalisedFilters([
        savedFilterOf({
          query: {
            sorting: [
              { id: 'name', desc: true },
              { id: 'ghost', desc: false },
              { id: 'sku' },
              'status',
              null,
            ],
            filters: 'none',
            matchMode: 'some',
            search: 7,
          },
        }),
        savedFilterOf({ id: 'filter-2', query: 'everything', layout: 42 }),
      ]) ?? [];
    expect(saved?.query).toEqual({
      sorting: [{ id: 'name', desc: true }],
      filters: {},
      matchMode: 'all',
      search: '',
    });
    expect(malformed?.query).toEqual({ sorting: [], filters: {}, matchMode: 'all', search: '' });
    expect(malformed?.layout).toMatchObject({ hidden: [], widths: {}, density: 'comfortable' });
  });

  it('drops the unknown ids of a saved filter layout', () => {
    const [saved] =
      normalisedFilters([
        savedFilterOf({
          layout: {
            order: ['ghost', 'sku'],
            widths: { ghost: 80 },
            hidden: ['ghost'],
            density: 'compact',
          },
        }),
      ]) ?? [];
    expect(saved?.layout.order[0]).toBe('sku');
    expect(saved?.layout.order).not.toContain('ghost');
    expect(saved?.layout.widths).toEqual({});
    expect(saved?.layout.hidden).toEqual([]);
    expect(saved?.layout.density).toBe('compact');
  });

  it('cuts a name to 80 characters after trimming it', () => {
    const [saved] = normalisedFilters([savedFilterOf({ name: `  ${'n'.repeat(90)}  ` })]) ?? [];
    expect(saved?.name).toBe('n'.repeat(80));
  });

  it('drops a filter without a usable id or name', () => {
    expect(
      normalisedFilters([
        savedFilterOf({ id: '' }),
        savedFilterOf({ id: 4 }),
        savedFilterOf({ id: 'a', name: '' }),
        savedFilterOf({ id: 'b', name: '   ' }),
        savedFilterOf({ id: 'c', name: 12 }),
        'filter',
        null,
        savedFilterOf({ id: 'kept', name: 'Kept' }),
      ])?.map((saved) => saved.id),
    ).toEqual(['kept']);
  });

  it('keeps the first of any repeated id', () => {
    expect(
      normalisedFilters([
        savedFilterOf({ id: 'same', name: 'First' }),
        savedFilterOf({ id: 'other', name: 'Other' }),
        savedFilterOf({ id: 'same', name: 'Second' }),
      ])?.map((saved) => saved.name),
    ).toEqual(['First', 'Other']);
  });

  it('keeps isDefault on the first default only', () => {
    expect(
      normalisedFilters([
        savedFilterOf({ id: 'a', isDefault: false }),
        savedFilterOf({ id: 'b', isDefault: true }),
        savedFilterOf({ id: 'c', isDefault: true }),
        savedFilterOf({ id: 'd', isDefault: 'yes' }),
      ])?.map((saved) => saved.isDefault),
    ).toEqual([false, true, false, false]);
  });

  it('does not count a dropped duplicate as the default', () => {
    expect(
      normalisedFilters([
        savedFilterOf({ id: 'a', isDefault: false }),
        savedFilterOf({ id: 'a', isDefault: true }),
        savedFilterOf({ id: 'b', isDefault: true }),
      ])?.map((saved) => saved.isDefault),
    ).toEqual([false, true]);
  });
});

describe('savedLayoutOf', () => {
  it('adds the density and copies the lists', () => {
    const layout = { order: ['sku'], widths: { sku: 120 }, hidden: ['name'] };
    const saved = savedLayoutOf(layout, 'compact');
    expect(saved).toEqual({ ...layout, density: 'compact' });
    expect(saved.order).not.toBe(layout.order);
    expect(saved.widths).not.toBe(layout.widths);
    expect(saved.hidden).not.toBe(layout.hidden);
  });
});

describe('emptyDataGridSettings', () => {
  it('is version 1 with no layout and no filters, and cannot be changed', () => {
    const empty: DataGridSettings = emptyDataGridSettings;
    expect(empty).toEqual({ version: 1, layout: null, savedFilters: [] });
    expect(Object.isFrozen(empty)).toBe(true);
    expect(Object.isFrozen(empty.savedFilters)).toBe(true);
  });
});

describe('rebaseSavedLayout', () => {
  const order = ['sku', 'name', 'category', 'location', 'quantity', 'status', 'updated'];

  function layoutWith(change: Partial<DataGridSavedLayout> = {}): DataGridSavedLayout {
    return { order, widths: {}, hidden: [], density: 'comfortable', ...change };
  }

  it('is the next layout when the base is the one the change started from', () => {
    const previous = layoutWith({ hidden: ['sku'] });
    const next = layoutWith({ hidden: ['sku', 'status'] });
    expect(rebaseSavedLayout(previous, previous, next, columns)).toBe(next);
  });

  it('makes only the change from previous to next on another base', () => {
    const base = layoutWith({ widths: { name: 200 }, density: 'compact' });
    const previous = layoutWith({ hidden: ['sku'], widths: { name: 200, location: 120 } });
    const next = layoutWith({
      order: ['name', 'sku', 'category', 'location', 'quantity', 'status', 'updated'],
      hidden: ['status'],
      widths: { name: 200, quantity: 90 },
    });

    expect(rebaseSavedLayout(base, previous, next, columns)).toEqual({
      order: next.order,
      // Showing SKU again leaves the base's SKU shown; hiding Status hides it.
      hidden: ['status'],
      // Removing Location's width and setting Quantity's; Name's is no change.
      widths: { name: 200, quantity: 90 },
      density: 'compact',
    });
  });

  it('moves again only the columns that moved, keeping moves made under it', () => {
    // Category moved after SKU in the base; the change moves Status after Updated.
    const base = layoutWith({
      order: ['sku', 'category', 'name', 'location', 'quantity', 'status', 'updated'],
    });
    const previous = layoutWith();
    const next = layoutWith({
      order: ['sku', 'name', 'category', 'location', 'quantity', 'updated', 'status'],
    });

    expect(rebaseSavedLayout(base, previous, next, columns).order).toEqual([
      'sku',
      'category',
      'name',
      'location',
      'quantity',
      'updated',
      'status',
    ]);
  });

  it('drops a move undone under it and keeps the one after', () => {
    // Name moved right (that save failed), then Status moved right.
    const confirmed = layoutWith();
    const afterFailedMove = layoutWith({
      order: ['sku', 'category', 'name', 'location', 'quantity', 'status', 'updated'],
    });
    const afterSecondMove = layoutWith({
      order: ['sku', 'category', 'name', 'location', 'quantity', 'updated', 'status'],
    });

    const stored = rebaseSavedLayout(confirmed, afterFailedMove, afterSecondMove, columns);
    expect(stored.order).toEqual([
      'sku',
      'name',
      'category',
      'location',
      'quantity',
      'updated',
      'status',
    ]);
    // Rolling the view back to it lands on the same order.
    expect(rebaseSavedLayout(stored, afterSecondMove, afterSecondMove, columns)).toEqual(stored);
  });

  it("keeps the base's order and takes a new density", () => {
    const base = layoutWith({
      order: ['updated', 'sku', 'name', 'category', 'location', 'quantity', 'status'],
      hidden: ['category'],
    });
    const previous = layoutWith();
    const next = layoutWith({ density: 'compact' });

    expect(rebaseSavedLayout(base, previous, next, columns)).toEqual({
      ...base,
      density: 'compact',
    });
  });
});
