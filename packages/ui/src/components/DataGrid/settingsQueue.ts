import { emptyDataGridSettings } from './settings';
import type { DataGridSettings } from './types';

export type SettingsUpdater = (settings: DataGridSettings) => DataGridSettings;

export interface SettingsQueueOptions {
  /** Stores the settings; rejects when it cannot. */
  send: (settings: DataGridSettings) => Promise<void>;
  /** Runs after each save with the settings to show, and the failure when the save failed. */
  onSettled: (shown: DataGridSettings, failure: { error: unknown } | null) => void;
}

export interface SettingsQueue {
  /** Sets the confirmed settings: what storage held when it was loaded. */
  start: (confirmed: DataGridSettings) => void;
  /** Queues a change and returns the settings to show now: the confirmed ones with every change. */
  enqueue: (updater: SettingsUpdater) => DataGridSettings;
  /**
   * After this, `onSettled` is never called and `enqueue` does nothing; saves already queued still
   * send, in order, so a change made just before is not lost.
   */
  dispose: () => void;
}

/**
 * Applies changes one save at a time. Each save sends its change on top of the confirmed settings,
 * the result of the last save that worked, so a change that fails is dropped and the ones queued
 * behind it stay.
 */
export function createSettingsQueue({ send, onSettled }: SettingsQueueOptions): SettingsQueue {
  let confirmed = emptyDataGridSettings;
  const queued: SettingsUpdater[] = [];
  let isSending = false;
  let isDisposed = false;

  const shown = () => queued.reduce((settings, updater) => updater(settings), confirmed);

  const sendNext = () => {
    const updater = queued[0];
    if (updater === undefined || isSending) return;
    isSending = true;
    let sent: DataGridSettings;
    let saving: Promise<void>;
    try {
      sent = updater(confirmed);
      saving = send(sent);
    } catch (error) {
      sent = confirmed;
      saving = Promise.reject(error);
    }
    const settle = (failure: { error: unknown } | null) => {
      queued.shift();
      isSending = false;
      if (failure === null) confirmed = sent;
      try {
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
    enqueue: (updater) => {
      if (isDisposed) return confirmed;
      queued.push(updater);
      sendNext();
      return shown();
    },
    dispose: () => {
      isDisposed = true;
    },
  };
}
