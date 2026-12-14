import { describe, expect, it, vi } from 'vitest';
import { createSettingsQueue } from './settingsQueue';
import { emptyDataGridSettings, savedLayoutOf } from './settings';
import { emptyDataGridQuery } from './query';
import type { DataGridSavedFilter, DataGridSettings } from './types';

interface PendingSave {
  settings: DataGridSettings;
  resolve: () => void;
  reject: (error: unknown) => void;
}

const emptyLayout = { order: [], widths: {}, hidden: [] };

function savedFilterNamed(name: string): DataGridSavedFilter {
  return {
    id: name,
    name,
    query: emptyDataGridQuery,
    layout: savedLayoutOf(emptyLayout, 'comfortable'),
    isDefault: false,
  };
}

/** An updater that adds one saved filter, so the settings show which changes they hold. */
function addFilter(name: string) {
  return (settings: DataGridSettings): DataGridSettings => ({
    ...settings,
    savedFilters: [...settings.savedFilters, savedFilterNamed(name)],
  });
}

function namesOf(settings: DataGridSettings): string[] {
  return settings.savedFilters.map((saved) => saved.name);
}

function createFixture() {
  const saves: PendingSave[] = [];
  const send = vi.fn(
    (settings: DataGridSettings) =>
      new Promise<void>((resolve, reject) => {
        saves.push({ settings, resolve, reject });
      }),
  );
  const onSettled = vi.fn<(shown: DataGridSettings, failure: { error: unknown } | null) => void>();
  const queue = createSettingsQueue({ send, onSettled });
  queue.start(emptyDataGridSettings);
  return { queue, saves, send, onSettled };
}

/** Lets promise callbacks run. */
async function settle() {
  await Promise.resolve();
  await Promise.resolve();
}

describe('createSettingsQueue', () => {
  it('returns the shown settings at once and sends the change', () => {
    const { queue, send } = createFixture();
    const shown = queue.enqueue(addFilter('first'));
    expect(namesOf(shown)).toEqual(['first']);
    expect(send).toHaveBeenCalledTimes(1);
    expect(namesOf(send.mock.calls[0]?.[0] ?? emptyDataGridSettings)).toEqual(['first']);
  });

  it('sends one save at a time, the second built on the first result', async () => {
    const { queue, saves, send, onSettled } = createFixture();
    queue.enqueue(addFilter('first'));
    const shown = queue.enqueue(addFilter('second'));
    expect(namesOf(shown)).toEqual(['first', 'second']);
    expect(send).toHaveBeenCalledTimes(1);

    saves[0]?.resolve();
    await settle();
    expect(onSettled).toHaveBeenCalledTimes(1);
    expect(namesOf(onSettled.mock.calls[0]?.[0] ?? emptyDataGridSettings)).toEqual([
      'first',
      'second',
    ]);
    expect(onSettled.mock.calls[0]?.[1]).toBeNull();
    expect(send).toHaveBeenCalledTimes(2);
    expect(namesOf(saves[1]?.settings ?? emptyDataGridSettings)).toEqual(['first', 'second']);

    saves[1]?.resolve();
    await settle();
    expect(onSettled).toHaveBeenCalledTimes(2);
    expect(send).toHaveBeenCalledTimes(2);
  });

  it('drops only the failed change and reports the failure once', async () => {
    const { queue, saves, send, onSettled } = createFixture();
    queue.enqueue(addFilter('first'));
    queue.enqueue(addFilter('second'));
    const failure = new Error('offline');

    saves[0]?.reject(failure);
    await settle();
    expect(onSettled).toHaveBeenCalledTimes(1);
    expect(namesOf(onSettled.mock.calls[0]?.[0] ?? emptyDataGridSettings)).toEqual(['second']);
    expect(onSettled.mock.calls[0]?.[1]).toEqual({ error: failure });
    // The second save is built on the confirmed settings, which never held the first change.
    expect(send).toHaveBeenCalledTimes(2);
    expect(namesOf(saves[1]?.settings ?? emptyDataGridSettings)).toEqual(['second']);

    saves[1]?.resolve();
    await settle();
    expect(onSettled).toHaveBeenCalledTimes(2);
    expect(onSettled.mock.calls[1]?.[1]).toBeNull();
    expect(namesOf(onSettled.mock.calls[1]?.[0] ?? emptyDataGridSettings)).toEqual(['second']);
  });

  it('shows the confirmed settings again after the only change fails', async () => {
    const { queue, saves, onSettled } = createFixture();
    queue.enqueue(addFilter('only'));
    saves[0]?.reject(new Error('quota'));
    await settle();
    expect(onSettled.mock.calls[0]?.[0]).toEqual(emptyDataGridSettings);
    expect(queue.enqueue((settings) => settings)).toEqual(emptyDataGridSettings);
  });

  it('builds on the settings it was started with', () => {
    const { queue, send } = createFixture();
    const loaded: DataGridSettings = {
      version: 1,
      layout: null,
      savedFilters: [savedFilterNamed('loaded')],
    };
    queue.start(loaded);
    const shown = queue.enqueue(addFilter('added'));
    expect(namesOf(shown)).toEqual(['loaded', 'added']);
    expect(namesOf(send.mock.calls[0]?.[0] ?? emptyDataGridSettings)).toEqual(['loaded', 'added']);
  });

  it('treats a send that throws as a failed save', async () => {
    const failure = new Error('no storage');
    const onSettled =
      vi.fn<(shown: DataGridSettings, failure: { error: unknown } | null) => void>();
    const queue = createSettingsQueue({
      send: () => {
        throw failure;
      },
      onSettled,
    });
    queue.start(emptyDataGridSettings);
    queue.enqueue(addFilter('first'));
    await settle();
    expect(onSettled).toHaveBeenCalledTimes(1);
    expect(onSettled.mock.calls[0]?.[1]).toEqual({ error: failure });
    expect(onSettled.mock.calls[0]?.[0]).toEqual(emptyDataGridSettings);
  });

  it('calls nothing when a save resolves after dispose', async () => {
    const { queue, saves, send, onSettled } = createFixture();
    queue.enqueue(addFilter('first'));
    queue.dispose();
    saves[0]?.resolve();
    await settle();
    expect(onSettled).not.toHaveBeenCalled();
    expect(send).toHaveBeenCalledTimes(1);
  });

  it('calls nothing when a save rejects after dispose', async () => {
    const { queue, saves, send, onSettled } = createFixture();
    queue.enqueue(addFilter('first'));
    queue.dispose();
    saves[0]?.reject(new Error('late'));
    await settle();
    expect(onSettled).not.toHaveBeenCalled();
    expect(send).toHaveBeenCalledTimes(1);
  });

  it('keeps sending the queued saves in order after dispose, silently', async () => {
    const { queue, saves, send, onSettled } = createFixture();
    queue.enqueue(addFilter('first'));
    queue.enqueue(addFilter('second'));
    queue.dispose();
    expect(send).toHaveBeenCalledTimes(1);

    saves[0]?.resolve();
    await settle();
    expect(send).toHaveBeenCalledTimes(2);
    expect(namesOf(saves[1]?.settings ?? emptyDataGridSettings)).toEqual(['first', 'second']);

    saves[1]?.resolve();
    await settle();
    expect(send).toHaveBeenCalledTimes(2);
    expect(onSettled).not.toHaveBeenCalled();
  });

  it('still drops only a failed change after dispose', async () => {
    const { queue, saves, send, onSettled } = createFixture();
    queue.enqueue(addFilter('first'));
    queue.enqueue(addFilter('second'));
    queue.dispose();

    saves[0]?.reject(new Error('offline'));
    await settle();
    expect(send).toHaveBeenCalledTimes(2);
    expect(namesOf(saves[1]?.settings ?? emptyDataGridSettings)).toEqual(['second']);
    expect(onSettled).not.toHaveBeenCalled();
  });

  it('sends a change made while the queue is busy before dispose, so an unmount flush is kept', async () => {
    const { queue, saves, send } = createFixture();
    queue.enqueue(addFilter('autosave'));
    // The unmount flush: queued behind the save in flight, then the queue is disposed.
    queue.enqueue(addFilter('flush'));
    queue.dispose();
    saves[0]?.resolve();
    await settle();
    expect(send).toHaveBeenCalledTimes(2);
    expect(namesOf(saves[1]?.settings ?? emptyDataGridSettings)).toEqual(['autosave', 'flush']);
  });

  it('tells each change whether it saved, with the error, before its onSettled', async () => {
    const { queue, saves, onSettled } = createFixture();
    const heard: string[] = [];
    onSettled.mockImplementation((_shown, failure) => {
      heard.push(failure === null ? 'settled' : 'settled failed');
    });
    const outcomeOf = (failure: { error: unknown } | null) =>
      failure === null ? 'saved' : String((failure.error as Error).message);
    queue.enqueue(addFilter('first'), (failure) => heard.push(`first ${outcomeOf(failure)}`));
    queue.enqueue(addFilter('second'), (failure) => heard.push(`second ${outcomeOf(failure)}`));
    saves[0]?.reject(new Error('Storage is full'));
    await settle();
    saves[1]?.resolve();
    await settle();
    expect(heard).toEqual(['first Storage is full', 'settled failed', 'second saved', 'settled']);
  });

  it('still tells each change whether it saved after dispose', async () => {
    const { queue, saves, onSettled } = createFixture();
    const first = vi.fn();
    const second = vi.fn();
    queue.enqueue(addFilter('first'), first);
    queue.enqueue(addFilter('second'), second);
    queue.dispose();
    saves[0]?.resolve();
    await settle();
    const storageFull = new Error('Storage is full');
    saves[1]?.reject(storageFull);
    await settle();
    expect(first).toHaveBeenCalledExactlyOnceWith(null);
    expect(second).toHaveBeenCalledExactlyOnceWith({ error: storageFull });
    expect(onSettled).not.toHaveBeenCalled();
  });

  it('sends nothing for a change made after dispose', () => {
    const { queue, send } = createFixture();
    queue.dispose();
    expect(queue.enqueue(addFilter('late'))).toEqual(emptyDataGridSettings);
    expect(send).not.toHaveBeenCalled();
  });

  it('whenIdle resolves at once with nothing queued', async () => {
    const { queue } = createFixture();
    const idle = vi.fn();
    void queue.whenIdle().then(idle);
    await settle();
    expect(idle).toHaveBeenCalledTimes(1);
  });

  it('whenIdle resolves once every queued save has settled, failed ones included', async () => {
    const { queue, saves } = createFixture();
    queue.enqueue(addFilter('first'));
    queue.enqueue(addFilter('second'));
    queue.dispose();
    const idle = vi.fn();
    void queue.whenIdle().then(idle);
    saves[0]?.reject(new Error('Storage is full'));
    await settle();
    expect(idle).not.toHaveBeenCalled();
    saves[1]?.resolve();
    await settle();
    expect(idle).toHaveBeenCalledTimes(1);
  });
});
