import { afterEach, describe, expect, it, vi } from 'vitest';
import { createBrowserGridStorage } from './browserGridStorage';
import { emptyDataGridSettings } from './settings';
import type { DataGridSettings } from './types';

/** A `Storage` held in a map, so a test can read what the adapter wrote. */
function createFakeStorage(): Storage {
  const entries = new Map<string, string>();
  return {
    get length() {
      return entries.size;
    },
    clear: () => entries.clear(),
    getItem: (key) => entries.get(key) ?? null,
    key: (index) => [...entries.keys()][index] ?? null,
    removeItem: (key) => {
      entries.delete(key);
    },
    setItem: (key, value) => {
      entries.set(key, value);
    },
  };
}

const settings: DataGridSettings = {
  version: 1,
  layout: { order: ['sku', 'name'], widths: { sku: 120 }, hidden: ['name'], density: 'compact' },
  savedFilters: [],
};

afterEach(() => {
  vi.restoreAllMocks();
});

describe('createBrowserGridStorage', () => {
  it('resolves null when nothing is stored', async () => {
    const storage = createBrowserGridStorage({ storage: createFakeStorage() });
    await expect(storage.load('inventory')).resolves.toBeNull();
  });

  it('round-trips settings under the prefix and the grid id', async () => {
    const fakeStorage = createFakeStorage();
    const storage = createBrowserGridStorage({ storage: fakeStorage });
    await storage.save('inventory', settings);
    expect(fakeStorage.getItem('calcifer-data-grid:inventory')).toBe(JSON.stringify(settings));
    await expect(storage.load('inventory')).resolves.toEqual(settings);
    await expect(storage.load('orders')).resolves.toBeNull();
  });

  it('uses the key prefix it is given', async () => {
    const fakeStorage = createFakeStorage();
    const storage = createBrowserGridStorage({ storage: fakeStorage, keyPrefix: 'acme:grid:' });
    await storage.save('inventory', emptyDataGridSettings);
    expect(fakeStorage.getItem('acme:grid:inventory')).not.toBeNull();
    expect(fakeStorage.getItem('calcifer-data-grid:inventory')).toBeNull();
  });

  it('rejects when the stored value is not JSON', async () => {
    const fakeStorage = createFakeStorage();
    fakeStorage.setItem('calcifer-data-grid:inventory', '{not json');
    const storage = createBrowserGridStorage({ storage: fakeStorage });
    await expect(storage.load('inventory')).rejects.toBeInstanceOf(SyntaxError);
  });

  it('rejects with the error the storage throws on save', async () => {
    const quotaError = new Error('Quota exceeded');
    const fakeStorage = createFakeStorage();
    fakeStorage.setItem = () => {
      throw quotaError;
    };
    const storage = createBrowserGridStorage({ storage: fakeStorage });
    await expect(storage.save('inventory', settings)).rejects.toBe(quotaError);
  });

  it('rejects when the browser storage cannot be reached', async () => {
    const blockedError = new Error('Access denied');
    vi.spyOn(window, 'localStorage', 'get').mockImplementation(() => {
      throw blockedError;
    });
    const storage = createBrowserGridStorage();
    await expect(storage.load('inventory')).rejects.toBe(blockedError);
    await expect(storage.save('inventory', settings)).rejects.toBe(blockedError);
  });

  it('does not touch the browser storage until it is called', async () => {
    const localStorageGetter = vi.spyOn(window, 'localStorage', 'get');
    const storage = createBrowserGridStorage();
    expect(localStorageGetter).not.toHaveBeenCalled();
    await storage.load('inventory');
    expect(localStorageGetter).toHaveBeenCalled();
  });

  it('uses window.localStorage by default', async () => {
    window.localStorage.clear();
    const storage = createBrowserGridStorage();
    await storage.save('inventory', settings);
    expect(window.localStorage.getItem('calcifer-data-grid:inventory')).toBe(
      JSON.stringify(settings),
    );
    await expect(storage.load('inventory')).resolves.toEqual(settings);
    window.localStorage.clear();
  });
});
