import type { RowData } from '@tanstack/react-table';
import { useEffect, useRef, useState } from 'react';
import type { DataGridColumnDef } from './columns';
import type { DataGridLabels } from './labels';
import { changedLiveMessage } from './liveMessage';
import {
  defaultSavedLayoutOf,
  emptyDataGridSettings,
  isSameSavedLayout,
  normaliseGridSettings,
  rebaseSavedLayout,
} from './settings';
import {
  createSettingsQueue,
  type SaveFailure,
  type SettingsQueue,
  type SettingsUpdater,
} from './settingsQueue';
import type {
  DataGridDensity,
  DataGridQuery,
  DataGridSavedFilter,
  DataGridSavedLayout,
  DataGridSettings,
  DataGridStorage,
} from './types';
import { useLatest } from './useLatest';

/** How long after the user's last layout or density change the layout is saved. */
const layoutSaveDelayMs = 1000;

export interface UseGridSettingsOptions<Row extends RowData> {
  /** Read once, on mount, as `storage` is. */
  gridId: string;
  storage: DataGridStorage | undefined;
  columns: readonly DataGridColumnDef<Row, unknown>[];
  /** The `density` prop: the density a reset goes back to. */
  defaultDensity: DataGridDensity;
  /** The column layout and density the grid shows. */
  layout: DataGridSavedLayout;
  /** The default saved filter may replace the query: no `initialQuery`, and not read-only. */
  canApplyDefaultFilter: boolean;
  labels: Pick<DataGridLabels, 'layoutReset' | 'settingsSaveFailed'>;
  onSettingsError?: (error: unknown, action: 'load' | 'save') => void;
  /** Says a message in an open dialog's live region; `false` when no dialog is open. */
  announceInDialog?: (message: string) => boolean;
  /** Shows a layout and its density, reporting it as a layout change. */
  applyLayout: (layout: DataGridSavedLayout) => void;
  /** A saved filter's query is about to be put in place: the default on load, or the user's pick. */
  onSavedFilterApplied?: (savedFilter: DataGridSavedFilter) => void;
  /** Puts a query in place, reporting it as a query change. */
  applyQuery: (query: DataGridQuery) => void;
  /** Puts the column layout back to its defaults and the density back to `defaultDensity`. */
  clearLayout: () => void;
}

export interface GridSettings {
  /** `'off'` without storage; `'failed'` once a load fails, for the rest of the mount. */
  status: 'off' | 'loading' | 'ready' | 'failed';
  /** The settings with every change made so far, saved or not yet. */
  settings: DataGridSettings;
  /** `status === 'ready'`: settings can be saved. */
  canSave: boolean;
  /**
   * Applies a change at once and saves it, announcing `success` once saved. A failed save is
   * undone and announced. Resolves whether it saved, even when the grid hides or unmounts first.
   */
  update: (updater: SettingsUpdater, announce?: { success?: string }) => Promise<boolean>;
  /** The user changed the query through the grid's controls: the loaded settings leave it be. */
  noteUserQueryChange: () => void;
  /** The user changed the layout or the density: saved once they stop, and kept over a load. */
  noteUserLayoutChange: () => void;
  /** Puts the layout and density back to the defaults, and saves that at once. */
  resetLayout: () => void;
  /** Shows a saved filter's query and layout, as the default filter is shown on load. */
  applySavedFilter: (savedFilter: DataGridSavedFilter) => void;
  /** Says something in the settings live region. */
  announce: (message: string) => void;
  /** The text of the settings live region. */
  announcement: string;
}

/** Runs an app callback; what it throws is thrown again in a task, as a handler's would be. */
function callApp(callback: () => void) {
  try {
    callback();
  } catch (error) {
    setTimeout(() => {
      throw error;
    });
  }
}

/**
 * The user's settings for one grid: loaded on mount, applied once unless the user got there first,
 * and saved one change at a time. Settings the grid could not read are never saved over.
 */
export function useGridSettings<Row extends RowData>(
  options: UseGridSettingsOptions<Row>,
): GridSettings {
  const { gridId, storage, layout } = options;
  const [mount] = useState({ gridId, storage });
  const [status, setStatus] = useState<GridSettings['status']>(storage ? 'loading' : 'off');
  const [settings, setSettings] = useState(emptyDataGridSettings);
  const [announcement, setAnnouncement] = useState('');
  const optionsRef = useLatest(options);
  // Read by timers and promise callbacks, which outlive the render that made them.
  const statusRef = useRef(status);
  const queueRef = useRef<SettingsQueue | null>(null);
  // The layout the grid shows; set here too when this hook changes it, before the grid renders.
  const layoutRef = useLatest(layout);
  // The layout the saved settings hold once every queued change is in: the next save sends the
  // change from it to the layout shown.
  const savedLayoutRef = useRef(layout);
  // What a `null` stored layout means: the layout the grid started with, or the one a reset made.
  const fallbackLayoutRef = useRef(layout);
  const layoutTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  // A layout save came due while the load was pending.
  const layoutSaveDueRef = useRef(false);
  // Set by the first load that is read; a later one (the effect run again) applies nothing.
  const firstLoadAppliedRef = useRef(false);
  // The saves the effect's earlier runs left sending; reading storage again waits for them.
  const earlierSavesRef = useRef<Promise<void> | null>(null);
  // Changes the user made through the grid's own controls, which settings loaded late leave be.
  const userChangedQueryRef = useRef(false);
  const userChangedLayoutRef = useRef(false);

  const changeStatus = (nextStatus: GridSettings['status']) => {
    statusRef.current = nextStatus;
    setStatus(nextStatus);
  };

  const announce = (message: string) => {
    setAnnouncement((current) => changedLiveMessage(current, message));
  };

  // A modal dialog may hide the grid's region, so a failure while one is open is said in it.
  const announceSaveFailed = () => {
    const { labels, announceInDialog } = optionsRef.current;
    if (announceInDialog?.(labels.settingsSaveFailed) !== true) announce(labels.settingsSaveFailed);
  };

  const cancelLayoutSave = () => {
    if (layoutTimerRef.current !== null) clearTimeout(layoutTimerRef.current);
    layoutTimerRef.current = null;
    layoutSaveDueRef.current = false;
  };

  /** The change from the saved layout to the shown one, as an updater; `null` if there is none. */
  const takeLayoutChange = (): SettingsUpdater | null => {
    const previous = savedLayoutRef.current;
    const next = layoutRef.current;
    if (isSameSavedLayout(previous, next)) return null;
    savedLayoutRef.current = next;
    const fallback = fallbackLayoutRef.current;
    const columns = optionsRef.current.columns;
    return (stored) => ({
      ...stored,
      layout: rebaseSavedLayout(stored.layout ?? fallback, previous, next, columns),
    });
  };

  const enqueue = (updater: SettingsUpdater, success?: string): Promise<boolean> => {
    const queue = queueRef.current;
    if (queue === null || statusRef.current !== 'ready') return Promise.resolve(false);
    return new Promise((resolve) => {
      const answer = (failure: SaveFailure | null) => {
        if (failure !== null) announceSaveFailed();
        else if (success !== undefined) announce(success);
        resolve(failure === null);
        // Once the run is gone its queue settles silently, so the app hears of the failure here.
        if (failure !== null && queueRef.current !== queue) {
          callApp(() => optionsRef.current.onSettingsError?.(failure.error, 'save'));
        }
      };
      setSettings(queue.enqueue(updater, answer));
    });
  };

  const saveLayoutNow = () => {
    layoutTimerRef.current = null;
    if (statusRef.current === 'loading') {
      layoutSaveDueRef.current = true;
      return;
    }
    const updater = takeLayoutChange();
    if (updater !== null) void enqueue(updater);
  };

  // Runs after the save's own answer, so an app callback that throws cannot leave it waiting.
  const settle = (shown: DataGridSettings, failure: SaveFailure | null) => {
    setSettings(shown);
    if (failure === null) return;
    // The shown layout follows the settings back, keeping a change not saved yet.
    const { columns, applyLayout, onSettingsError } = optionsRef.current;
    const shownLayout = shown.layout ?? fallbackLayoutRef.current;
    const current = layoutRef.current;
    const restored = rebaseSavedLayout(shownLayout, savedLayoutRef.current, current, columns);
    savedLayoutRef.current = shownLayout;
    const layoutChanged = !isSameSavedLayout(restored, current);
    if (layoutChanged) layoutRef.current = restored;
    if (layoutChanged) callApp(() => applyLayout(restored));
    callApp(() => onSettingsError?.(failure.error, 'save'));
  };

  const applyLoaded = (raw: DataGridSettings | null) => {
    const { columns, defaultDensity, canApplyDefaultFilter, applyLayout, applyQuery } =
      optionsRef.current;
    const loaded =
      raw === null ? emptyDataGridSettings : normaliseGridSettings(raw, columns, defaultDensity);
    if (loaded === null) {
      failLoad(new Error('Unreadable grid settings'));
      return;
    }
    queueRef.current?.start(loaded);
    const isFirstLoad = !firstLoadAppliedRef.current;
    firstLoadAppliedRef.current = true;
    const defaultFilter = loaded.savedFilters.find((savedFilter) => savedFilter.isDefault);
    const appliesFilter =
      isFirstLoad &&
      defaultFilter !== undefined &&
      canApplyDefaultFilter &&
      !userChangedQueryRef.current;
    const layoutToApply = (appliesFilter ? defaultFilter.layout : null) ?? loaded.layout;
    if (isFirstLoad && layoutToApply !== null && !userChangedLayoutRef.current) {
      layoutRef.current = layoutToApply;
      applyLayout(layoutToApply);
    }
    if (appliesFilter) {
      optionsRef.current.onSavedFilterApplied?.(defaultFilter);
      applyQuery(defaultFilter.query);
    }
    savedLayoutRef.current = loaded.layout ?? fallbackLayoutRef.current;
    setSettings(loaded);
    changeStatus('ready');
    if (layoutSaveDueRef.current) {
      layoutSaveDueRef.current = false;
      saveLayoutNow();
    }
  };

  const failLoad = (error: unknown) => {
    cancelLayoutSave();
    changeStatus('failed');
    optionsRef.current.onSettingsError?.(error, 'load');
  };

  const handlersRef = useLatest({ applyLoaded, failLoad, settle, takeLayoutChange });

  useEffect(() => {
    const { gridId: mountedGridId, storage: mountedStorage } = mount;
    if (mountedStorage === undefined || statusRef.current === 'failed') return;
    let active = true;
    const queue = createSettingsQueue({
      send: (sent) => mountedStorage.save(mountedGridId, sent),
      onSettled: (shown, failure) => handlersRef.current.settle(shown, failure),
    });
    queueRef.current = queue;
    // It reads refs only, so the one of this render does at unmount what the newest would.
    const { takeLayoutChange: takeLayoutChangeOnUnmount } = handlersRef.current;
    const read = () => mountedStorage.load(mountedGridId);
    const earlierSaves = earlierSavesRef.current;
    let loading: Promise<DataGridSettings | null>;
    try {
      // Run again (a hidden grid shown again): read what the earlier runs' saves wrote.
      loading = earlierSaves === null ? read() : earlierSaves.then(() => (active ? read() : null));
    } catch (error) {
      loading = Promise.reject(error);
    }
    loading.then(
      (raw) => {
        if (active) handlersRef.current.applyLoaded(raw);
      },
      (error: unknown) => {
        if (active) handlersRef.current.failLoad(error);
      },
    );
    return () => {
      active = false;
      // A layout change still waiting out its delay is saved now; nothing answers it.
      if (layoutTimerRef.current !== null) {
        clearTimeout(layoutTimerRef.current);
        layoutTimerRef.current = null;
        if (statusRef.current === 'ready') {
          const updater = takeLayoutChangeOnUnmount();
          if (updater !== null) queue.enqueue(updater);
        } else {
          // Sent by the next run's load, if there is one.
          layoutSaveDueRef.current = true;
        }
      }
      queue.dispose();
      queueRef.current = null;
      // The earlier runs' saves too: this run may have been hidden before they landed.
      earlierSavesRef.current = Promise.all([earlierSaves, queue.whenIdle()]).then(() => undefined);
      // Until storage is read again, nothing is saved: the next run's queue starts from that read.
      if (statusRef.current === 'ready') {
        statusRef.current = 'loading';
        setStatus('loading');
      }
    };
  }, [mount, handlersRef]);

  const scheduleLayoutSave = () => {
    if (mount.storage === undefined || statusRef.current === 'failed') return;
    if (layoutTimerRef.current !== null) clearTimeout(layoutTimerRef.current);
    layoutTimerRef.current = setTimeout(saveLayoutNow, layoutSaveDelayMs);
  };

  return {
    status,
    settings,
    canSave: status === 'ready',
    update: (updater, announceOn) => enqueue(updater, announceOn?.success),
    noteUserQueryChange: () => {
      userChangedQueryRef.current = true;
    },
    noteUserLayoutChange: () => {
      userChangedLayoutRef.current = true;
      scheduleLayoutSave();
    },
    resetLayout: () => {
      const { columns, defaultDensity, clearLayout, labels } = optionsRef.current;
      cancelLayoutSave();
      const resetTo = defaultSavedLayoutOf(columns, defaultDensity);
      layoutRef.current = resetTo;
      fallbackLayoutRef.current = resetTo;
      userChangedLayoutRef.current = true;
      clearLayout();
      if (statusRef.current === 'ready') {
        savedLayoutRef.current = resetTo;
        void enqueue((stored) => ({ ...stored, layout: null }), labels.layoutReset);
        return;
      }
      // Saved once the load is in, so that a stored layout does not come back next time.
      if (statusRef.current === 'loading') layoutSaveDueRef.current = true;
      announce(labels.layoutReset);
    },
    applySavedFilter: (savedFilter) => {
      const { applyLayout, applyQuery, onSavedFilterApplied } = optionsRef.current;
      layoutRef.current = savedFilter.layout;
      applyLayout(savedFilter.layout);
      onSavedFilterApplied?.(savedFilter);
      applyQuery(savedFilter.query);
      // The layout shown is the user's layout now, saved as their own changes are.
      scheduleLayoutSave();
    },
    announce,
    announcement,
  };
}
