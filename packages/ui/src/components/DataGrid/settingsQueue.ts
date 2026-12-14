import { emptyDataGridSettings } from './settings';
import type { DataGridSettings } from './types';

export type SettingsUpdater = (settings: DataGridSettings) => DataGridSettings;

export interface SaveFailure {
  error: unknown;
}

interface QueuedChange {
  updater: SettingsUpdater;
  onSaved?: (failure: SaveFailure | null) => void;
}

export interface SettingsQueueOptions {
  /** Stores the settings; rejects when it cannot. */
  send: (settings: DataGridSettings) => Promise<void>;
  /** Runs after each save with the settings to show, and the failure when the save failed. */
  onSettled: (shown: DataGridSettings, failure: SaveFailure | null) => void;
}

export interface SettingsQueue {
  /** Sets the confirmed settings: what storage held when it was loaded. */
  start: (confirmed: DataGridSettings) => void;
  /**
   * Queues a change and returns the settings to show now: the confirmed ones with every change.
   * `onSaved` hears this change's failure, or `null` once it saved, before `onSettled` and even
   * after dispose.
   */
  enqueue: (
    updater: SettingsUpdater,
    onSaved?: (failure: SaveFailure | null) => void,
  ) => DataGridSettings;
  /**
   * After this, `onSettled` is never called and `enqueue` does nothing; saves already queued still
   * send, in order, so a change made just before is not lost.
   */
  dispose: () => void;
  /** Resolves once every queued save has settled, whether it worked or not. */
  whenIdle: () => Promise<void>;
}

/**
 * Applies changes one save at a time, each on top of the last save that worked, so a change that
 * fails is dropped and the ones queued behind it stay.
 */
export function createSettingsQueue({ send, onSettled }: SettingsQueueOptions): SettingsQueue {
  let confirmed = emptyDataGridSettings;
  const queued: QueuedChange[] = [];
  let isSending = false;
  let isDisposed = false;
  let idleWaiters: (() => void)[] = [];

  const shown = () => queued.reduce((settings, change) => change.updater(settings), confirmed);

  const sendNext = () => {
    const change = queued[0];
    if (change === undefined && !isSending) {
      const waiters = idleWaiters;
      idleWaiters = [];
      for (const resolveIdle of waiters) resolveIdle();
    }
    if (change === undefined || isSending) return;
    isSending = true;
    let sent: DataGridSettings;
    let saving: Promise<void>;
    try {
      sent = change.updater(confirmed);
      saving = send(sent);
    } catch (error) {
      sent = confirmed;
      saving = Promise.reject(error);
    }
    const settle = (failure: SaveFailure | null) => {
      queued.shift();
      isSending = false;
      if (failure === null) confirmed = sent;
      try {
        change.onSaved?.(failure);
        if (!isDisposed) onSettled(shown(), failure);
      } finally {
        sendNext();
      }
    };
    saving.then(
      () => settle(null),
      (error: unknown) => settle({ error }),
    );
  };

  return {
    start: (settings) => {
      confirmed = settings;
    },
    enqueue: (updater, onSaved) => {
      if (isDisposed) return confirmed;
      queued.push({ updater, onSaved });
      sendNext();
      return shown();
    },
    dispose: () => {
      isDisposed = true;
    },
    whenIdle: () =>
      queued.length === 0
        ? Promise.resolve()
        : new Promise((resolve) => {
            idleWaiters.push(resolve);
          }),
  };
}
