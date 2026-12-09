import type { RowData } from '@tanstack/react-table';
import type { DataGridColumnDef } from './columns';
import { isSameColumnLayout, normaliseColumnLayout } from './columnLayout';
import { columnsById, normaliseQuery } from './query';
import type {
  DataGridColumnLayout,
  DataGridDensity,
  DataGridFilterValue,
  DataGridQuery,
  DataGridSavedFilter,
  DataGridSavedLayout,
  DataGridSettings,
} from './types';

export const maxFilterNameLength = 80;

/** No layout and no saved filters. Frozen: grids and tests share it, so nothing may change it. */
export const emptyDataGridSettings: DataGridSettings = {
  version: 1,
  layout: null,
  savedFilters: [],
};
Object.freeze(emptyDataGridSettings.savedFilters);
Object.freeze(emptyDataGridSettings);

/** The layout with the density it was chosen under, as the grid stores them together. */
export function savedLayoutOf(
  layout: DataGridColumnLayout,
  density: DataGridDensity,
): DataGridSavedLayout {
  return {
    order: [...layout.order],
    widths: { ...layout.widths },
    hidden: [...layout.hidden],
    density,
  };
}

/** The layout a reset goes back to: the columns as defined, at the grid's `density` prop. */
export function defaultSavedLayoutOf<Row extends RowData>(
  columns: readonly DataGridColumnDef<Row, unknown>[],
  density: DataGridDensity,
): DataGridSavedLayout {
  return { ...normaliseColumnLayout(undefined, columns), density };
}

/** Whether two saved layouts are the same, density included. */
export function isSameSavedLayout(
  first: DataGridSavedLayout,
  second: DataGridSavedLayout,
): boolean {
  return first.density === second.density && isSameColumnLayout(first, second);
}

/** The longest run of ids, not necessarily adjacent, that both orders hold in the same order. */
function commonSequenceOf(first: readonly string[], second: readonly string[]): Set<string> {
  // lengths[firstIndex][secondIndex]: the longest common run of the two orders' tails from there.
  const lengths = Array.from({ length: first.length + 1 }, () =>
    new Array<number>(second.length + 1).fill(0),
  );
  for (let firstIndex = first.length - 1; firstIndex >= 0; firstIndex -= 1) {
    for (let secondIndex = second.length - 1; secondIndex >= 0; secondIndex -= 1) {
      const row = lengths[firstIndex] as number[];
      const below = lengths[firstIndex + 1] as number[];
      row[secondIndex] =
        first[firstIndex] === second[secondIndex]
          ? (below[secondIndex + 1] ?? 0) + 1
          : Math.max(below[secondIndex] ?? 0, row[secondIndex + 1] ?? 0);
    }
  }
  const common = new Set<string>();
  let firstIndex = 0;
  let secondIndex = 0;
  while (firstIndex < first.length && secondIndex < second.length) {
    if (first[firstIndex] === second[secondIndex]) {
      common.add(first[firstIndex] as string);
      firstIndex += 1;
      secondIndex += 1;
    } else if (
      (lengths[firstIndex + 1]?.[secondIndex] ?? 0) >= (lengths[firstIndex]?.[secondIndex + 1] ?? 0)
    ) {
      firstIndex += 1;
    } else {
      secondIndex += 1;
    }
  }
  return common;
}

/**
 * `base`'s order with the columns moved from `previous` to `next` moved again: each one goes back
 * in right after the column it follows in `next`, so moves made under it are kept.
 */
function rebaseOrder(
  base: readonly string[],
  previous: readonly string[],
  next: readonly string[],
): string[] {
  const unmoved = commonSequenceOf(previous, next);
  const moved = new Set(next.filter((columnId) => !unmoved.has(columnId)));
  if (moved.size === 0) return [...base];
  const order = base.filter((columnId) => !moved.has(columnId));
  next.forEach((columnId, index) => {
    if (!moved.has(columnId)) return;
    const after = index === 0 ? -1 : order.indexOf(next[index - 1] as string);
    order.splice(after + 1, 0, columnId);
  });
  return order;
}

/**
 * `base` with the change from `previous` to `next` made to it: columns hidden or shown, widths set
 * or removed, columns moved, a new density; so a change applies alone when one before it is undone.
 */
export function rebaseSavedLayout<Row extends RowData>(
  base: DataGridSavedLayout,
  previous: DataGridSavedLayout,
  next: DataGridSavedLayout,
  columns: readonly DataGridColumnDef<Row, unknown>[],
): DataGridSavedLayout {
  if (isSameSavedLayout(base, previous)) return next;
  const previousHidden = new Set(previous.hidden);
  const nextHidden = new Set(next.hidden);
  const hidden = [
    ...base.hidden.filter((columnId) => !previousHidden.has(columnId) || nextHidden.has(columnId)),
    ...next.hidden.filter((columnId) => !previousHidden.has(columnId)),
  ];
  const changedWidthIds = new Set(
    [...Object.keys(previous.widths), ...Object.keys(next.widths)].filter(
      (columnId) => previous.widths[columnId] !== next.widths[columnId],
    ),
  );
  const widths = Object.fromEntries([
    ...Object.entries(base.widths).filter(([columnId]) => !changedWidthIds.has(columnId)),
    ...Object.entries(next.widths).filter(([columnId]) => changedWidthIds.has(columnId)),
  ]);
  const layout = normaliseColumnLayout(
    { order: rebaseOrder(base.order, previous.order, next.order), widths, hidden },
    columns,
  );
  return { ...layout, density: previous.density === next.density ? base.density : next.density };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function stringsOf(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === 'string')
    : [];
}

function numbersByKeyOf(value: unknown): Record<string, number> {
  if (!isRecord(value)) return {};
  return Object.fromEntries(
    Object.entries(value).filter(
      (entry): entry is [string, number] => typeof entry[1] === 'number',
    ),
  );
}

/** A query from stored data: each part checked for its type, then normalised against the columns. */
function queryFrom<Row extends RowData>(
  raw: unknown,
  columns: readonly DataGridColumnDef<Row, unknown>[],
): DataGridQuery {
  const stored = isRecord(raw) ? raw : {};
  const knownIds = columnsById(columns);
  const sorting = Array.isArray(stored.sorting)
    ? stored.sorting.flatMap((sort: unknown) =>
        isRecord(sort) &&
        typeof sort.id === 'string' &&
        knownIds.has(sort.id) &&
        typeof sort.desc === 'boolean'
          ? [{ id: sort.id, desc: sort.desc }]
          : [],
      )
    : [];
  return normaliseQuery(
    {
      sorting,
      // Each value's shape is checked by `normaliseQuery`.
      filters: isRecord(stored.filters)
        ? (stored.filters as Record<string, DataGridFilterValue>)
        : {},
      matchMode: stored.matchMode === 'any' ? 'any' : 'all',
      search: typeof stored.search === 'string' ? stored.search : '',
    },
    columns,
  );
}

function layoutFrom<Row extends RowData>(
  raw: unknown,
  columns: readonly DataGridColumnDef<Row, unknown>[],
  defaultDensity: DataGridDensity,
): DataGridSavedLayout {
  const stored = isRecord(raw) ? raw : {};
  const layout = normaliseColumnLayout(
    {
      order: stringsOf(stored.order),
      widths: numbersByKeyOf(stored.widths),
      hidden: stringsOf(stored.hidden),
    },
    columns,
  );
  const density =
    stored.density === 'comfortable' || stored.density === 'compact'
      ? stored.density
      : defaultDensity;
  return { ...layout, density };
}

function savedFiltersFrom<Row extends RowData>(
  raw: unknown,
  columns: readonly DataGridColumnDef<Row, unknown>[],
  defaultDensity: DataGridDensity,
): DataGridSavedFilter[] {
  if (!Array.isArray(raw)) return [];
  const savedFilters: DataGridSavedFilter[] = [];
  const seenIds = new Set<string>();
  let hasDefault = false;
  for (const entry of raw as unknown[]) {
    if (!isRecord(entry) || typeof entry.id !== 'string' || entry.id === '') continue;
    if (typeof entry.name !== 'string' || seenIds.has(entry.id)) continue;
    const name = entry.name.trim().slice(0, maxFilterNameLength).trimEnd();
    if (name === '') continue;
    seenIds.add(entry.id);
    const isDefault: boolean = entry.isDefault === true && !hasDefault;
    hasDefault = hasDefault || isDefault;
    savedFilters.push({
      id: entry.id,
      name,
      query: queryFrom(entry.query, columns),
      layout: layoutFrom(entry.layout, columns, defaultDensity),
      isDefault,
    });
  }
  return savedFilters;
}

/**
 * Settings from whatever storage held, keeping only what can apply: `null` unless it is a
 * version 1 object; saved filters without an id and a name, or repeating an id, are dropped; names
 * are trimmed to 80 characters; queries and layouts lose what the columns do not have; only the
 * first default stays default. A density that is not a density becomes `defaultDensity`.
 */
export function normaliseGridSettings<Row extends RowData>(
  raw: unknown,
  columns: readonly DataGridColumnDef<Row, unknown>[],
  defaultDensity: DataGridDensity,
): DataGridSettings | null {
  if (!isRecord(raw) || raw.version !== 1) return null;
  return {
    version: 1,
    layout: isRecord(raw.layout) ? layoutFrom(raw.layout, columns, defaultDensity) : null,
    savedFilters: savedFiltersFrom(raw.savedFilters, columns, defaultDensity),
  };
}
