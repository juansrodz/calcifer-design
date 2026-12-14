import type { DataGridSettings, DataGridStorage } from './types';

export interface BrowserGridStorageOptions {
  /** Where to keep the settings; `window.localStorage` when not given. */
  storage?: Storage;
  /** Put before the grid id to make the key; `'calcifer-data-grid:'` when not given. */
  keyPrefix?: string;
}

/**
 * A `DataGridStorage` over the browser's storage, one JSON entry per grid. The storage is read when
 * `load` or `save` runs, not when this is called, so it is safe to create on a server. Each rejects
 * with the storage's own error, and `load` with a `SyntaxError` for a value that is not JSON.
 *
 * The key does not name the user: on a shared device put the signed-in user's id in `keyPrefix`
 * (or pass `sessionStorage`), or the next user sees these saved filters and their search terms.
 */
export function createBrowserGridStorage(options: BrowserGridStorageOptions = {}): DataGridStorage {
  const keyPrefix = options.keyPrefix ?? 'calcifer-data-grid:';
  const storageOf = () => options.storage ?? window.localStorage;
  return {
    load: async (gridId) => {
      const stored = storageOf().getItem(`${keyPrefix}${gridId}`);
      // Not checked here: the grid normalises what comes back, whatever was stored.
      return stored === null ? null : (JSON.parse(stored) as DataGridSettings | null);
    },
    save: async (gridId, settings) => {
      storageOf().setItem(`${keyPrefix}${gridId}`, JSON.stringify(settings));
    },
  };
}
