import { useRef, useState } from 'react';
import type { MenuItem } from '../Menu/Menu';
import type { GridCardHeaderProps } from './GridCardHeader';
import type { GridSavedFiltersProps } from './GridSavedFilters';
import type { DataGridLabels } from './labels';
import { changedLiveMessage } from './liveMessage';
import { isSameQuery } from './query';
import type {
  DataGridQuery,
  DataGridSavedFilter,
  DataGridSavedLayout,
  DataGridSettings,
} from './types';
import type { GridSettings } from './useGridSettings';

export interface UseSavedFiltersOptions {
  gridSettings: GridSettings;
  /** The user can change the query: saved filters need that. */
  queryEnabled: boolean;
  /** The query and layout the grid shows, which a new saved filter holds. */
  query: DataGridQuery;
  layout: DataGridSavedLayout;
  labels: DataGridLabels;
}

export interface SavedFilters {
  /** The more menu's Save current filter, or `null` while filters cannot be saved. */
  menuItem: MenuItem | null;
  /** The toolbar's saved-filters popover, once a filter is saved. */
  popover: GridSavedFiltersProps | undefined;
  dialog: GridCardHeaderProps['saveFilterDialog'];
  /** A saved filter is about to be applied, by the user or as the default on load. */
  markApplied: (savedFilter: DataGridSavedFilter) => void;
  /** The shown query changed: unless that is the apply itself, no filter is applied any more. */
  noteQueryChange: (query: DataGridQuery) => void;
  /** Says a message in the save dialog's live region; `false` when the dialog is not open. */
  announceInDialog: (message: string) => boolean;
}

function isSameName(first: string, second: string): boolean {
  return first.toLowerCase() === second.toLowerCase();
}

/** A new saved filter's id; random, so it is generated once, before any updater runs. */
function newSavedFilterId(): string {
  // `randomUUID` exists only in secure contexts.
  const { crypto } = globalThis as { crypto?: Partial<Crypto> };
  if (typeof crypto?.randomUUID === 'function') return crypto.randomUUID();
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

/**
 * Adds the filter, or replaces the one with its name in place, keeping that one's id and, unless
 * the new one is the default, its default flag.
 */
function withSavedFilter(
  settings: DataGridSettings,
  savedFilter: DataGridSavedFilter,
): DataGridSettings {
  const replacedIndex = settings.savedFilters.findIndex((entry) =>
    isSameName(entry.name, savedFilter.name),
  );
  const others = savedFilter.isDefault
    ? settings.savedFilters.map((entry) => ({ ...entry, isDefault: false }))
    : settings.savedFilters;
  const savedFilters =
    replacedIndex === -1
      ? [...others, savedFilter]
      : others.map((entry, index) =>
          index === replacedIndex
            ? { ...savedFilter, id: entry.id, isDefault: savedFilter.isDefault || entry.isDefault }
            : entry,
        );
  return { ...settings, savedFilters };
}

/** Makes the filter with `defaultId` the only default, or clears the default with `null`. */
function withDefaultFilter(settings: DataGridSettings, defaultId: string | null): DataGridSettings {
  return {
    ...settings,
    savedFilters: settings.savedFilters.map((entry) => ({
      ...entry,
      isDefault: entry.id === defaultId,
    })),
  };
}

function withoutSavedFilter(settings: DataGridSettings, id: string): DataGridSettings {
  return { ...settings, savedFilters: settings.savedFilters.filter((entry) => entry.id !== id) };
}

/**
 * Saving, applying, setting a default and deleting the user's saved filters. They need storage
 * that loaded and a query the user can change.
 */
export function useSavedFilters({
  gridSettings,
  queryEnabled,
  query,
  layout,
  labels,
}: UseSavedFiltersOptions): SavedFilters {
  const [appliedId, setAppliedId] = useState<string | null>(null);
  // The query an apply is putting in place: its change keeps the mark, any other clears it.
  const applyingQueryRef = useRef<DataGridQuery | null>(null);
  // Counts query changes, so a save marks its filter only if the query is still the one it holds.
  const queryChangesRef = useRef(0);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [dialogAnnouncement, setDialogAnnouncement] = useState('');
  const enabled = gridSettings.canSave && queryEnabled;
  const { savedFilters } = gridSettings.settings;
  const findFilter = (id: string) => savedFilters.find((entry) => entry.id === id);

  const save = async (name: string, useAsDefault: boolean): Promise<boolean> => {
    const replaced = savedFilters.find((entry) => isSameName(entry.name, name));
    const savedFilter: DataGridSavedFilter = {
      id: replaced?.id ?? newSavedFilterId(),
      name,
      query,
      layout,
      isDefault: useAsDefault,
    };
    const queryChangesBefore = queryChangesRef.current;
    const saved = await gridSettings.update((stored) => withSavedFilter(stored, savedFilter), {
      success: labels.filterSaved(name),
    });
    if (saved && queryChangesRef.current === queryChangesBefore) {
      applyingQueryRef.current = null;
      setAppliedId(savedFilter.id);
    }
    return saved;
  };

  const popover: GridSavedFiltersProps | undefined =
    enabled && savedFilters.length > 0
      ? {
          entries: savedFilters.map((entry) => ({
            id: entry.id,
            name: entry.name,
            isDefault: entry.isDefault,
            applied: entry.id === appliedId,
          })),
          onApply: (id) => {
            const savedFilter = findFilter(id);
            if (savedFilter === undefined) return;
            gridSettings.applySavedFilter(savedFilter);
            gridSettings.announce(labels.filterApplied(savedFilter.name));
          },
          onToggleDefault: (id) => {
            const savedFilter = findFilter(id);
            if (savedFilter === undefined) return;
            const becomesDefault = !savedFilter.isDefault;
            void gridSettings.update(
              (stored) => withDefaultFilter(stored, becomesDefault ? id : null),
              {
                success: becomesDefault
                  ? labels.defaultFilterSet(savedFilter.name)
                  : labels.defaultFilterCleared,
              },
            );
          },
          onDelete: (id) => {
            const savedFilter = findFilter(id);
            if (savedFilter === undefined) return;
            if (appliedId === id) setAppliedId(null);
            void gridSettings.update((stored) => withoutSavedFilter(stored, id), {
              success: labels.filterDeleted(savedFilter.name),
            });
          },
          labels,
        }
      : undefined;

  return {
    menuItem: enabled
      ? { id: 'save-filter', label: labels.saveFilter, onSelect: () => setDialogOpen(true) }
      : null,
    popover,
    dialog: enabled
      ? {
          open: dialogOpen,
          onOpenChange: setDialogOpen,
          savedNames: savedFilters.map((entry) => entry.name),
          onSave: save,
          announcement: dialogAnnouncement,
          labels,
        }
      : undefined,
    markApplied: (savedFilter) => {
      applyingQueryRef.current = savedFilter.query;
      setAppliedId(savedFilter.id);
    },
    noteQueryChange: (nextQuery) => {
      queryChangesRef.current += 1;
      const applyingQuery = applyingQueryRef.current;
      applyingQueryRef.current = null;
      if (applyingQuery === null || !isSameQuery(applyingQuery, nextQuery)) setAppliedId(null);
    },
    announceInDialog: (message) => {
      if (!enabled || !dialogOpen) return false;
      setDialogAnnouncement((current) => changedLiveMessage(current, message));
      return true;
    },
  };
}
