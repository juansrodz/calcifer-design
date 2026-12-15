import { createDataGridColumnHelper } from './columns';
import { columnIdOf, createQueryMatcher } from './query';
import type { DataGridQuery, DataGridSettings, DataGridStorage } from './types';

export type InventoryStatus = 'in stock' | 'low' | 'out';

export interface InventoryRow {
  id: string;
  sku: string;
  name: string;
  category: string;
  location: string;
  quantity: number;
  status: InventoryStatus;
  updated: string;
  supplier: string;
  unitCost: number;
  reorderLevel: number;
  bin: string;
  notes: string;
}

const itemNames: [string, ...string[]] = [
  'Hex bolt M6',
  'Washer 8 mm',
  'Cable tie 200 mm',
  'Pallet wrap',
  'Safety gloves',
  'Box cutter',
  'Label roll',
  'Torque wrench',
  'Cardboard box S',
  'Hand truck',
];
const categories: [string, ...string[]] = ['Fasteners', 'Packaging', 'Safety', 'Tools'];
const locations: [string, ...string[]] = ['A-01', 'A-02', 'B-04', 'B-07', 'C-12', 'D-03'];
const statuses: [InventoryStatus, ...InventoryStatus[]] = ['in stock', 'in stock', 'low', 'out'];
const suppliers: [string, ...string[]] = ['Harbor Supply', 'Northline', 'Acme Fixings'];
const notes: [string, ...string[]] = ['', 'Reorder soon', '', 'Fragile', 'Counted in October'];

function cycleThrough<Item>(items: readonly [Item, ...Item[]], index: number): Item {
  return items[index % items.length] ?? items[0];
}

// Deterministic: every field derives from the index, so a story and its test agree.
export function makeInventoryRows(count: number): InventoryRow[] {
  return Array.from({ length: count }, (_unused, index) => {
    const cycle = Math.floor(index / itemNames.length);
    const baseName = cycleThrough(itemNames, index);
    const status = cycleThrough(statuses, index);
    const day = (index % 28) + 1;
    return {
      id: `item-${index + 1}`,
      sku: `SKU-${String(1000 + index)}`,
      name: cycle === 0 ? baseName : `${baseName} (${cycle + 1})`,
      category: cycleThrough(categories, index),
      location: cycleThrough(locations, index * 3),
      quantity: status === 'out' ? 0 : ((index * 37) % 240) + 5,
      status,
      updated: `2026-10-${String(day).padStart(2, '0')}`,
      supplier: cycleThrough(suppliers, index * 5),
      unitCost: ((index * 53) % 400) + 3,
      reorderLevel: ((index * 11) % 40) + 10,
      bin: `B${String(((index * 7) % 30) + 1).padStart(2, '0')}`,
      notes: cycleThrough(notes, index * 3),
    };
  });
}

export interface FileRow {
  id: string;
  name: string;
  kind: 'folder' | 'file';
  size: number;
  modified: string;
  /** How many files a folder holds; 0 for a file. */
  itemCount: number;
}

export function makeFileRows(count: number): FileRow[] {
  return Array.from({ length: count }, (_unused, index) => {
    const kind = index % 4 === 0 ? 'folder' : 'file';
    return {
      id: `entry-${index + 1}`,
      name: kind === 'folder' ? `Folder ${index + 1}` : `Document ${index + 1}.pdf`,
      kind,
      size: kind === 'folder' ? 0 : ((index * 53) % 900) * 1024 + 2048,
      modified: `2026-09-${String((index % 28) + 1).padStart(2, '0')}`,
      itemCount: 0,
    };
  });
}

const columnHelper = createDataGridColumnHelper<InventoryRow>();

export const inventoryColumns = columnHelper.columns([
  columnHelper.accessor('sku', { header: 'SKU' }),
  columnHelper.accessor('name', { header: 'Name' }),
  columnHelper.accessor('category', { header: 'Category' }),
  columnHelper.accessor('location', { header: 'Location' }),
  columnHelper.accessor('quantity', { header: 'Quantity' }),
  columnHelper.accessor('status', { header: 'Status' }),
  columnHelper.accessor('updated', { header: 'Updated' }),
]);

/** The inventory columns and five more, twelve in all: enough for the column list's search. */
export const wideInventoryColumns = columnHelper.columns([
  ...inventoryColumns,
  columnHelper.accessor('supplier', { header: 'Supplier' }),
  columnHelper.accessor('unitCost', {
    header: 'Unit cost',
    cell: (context) => context.getValue().toFixed(2),
    textValue: (row) => row.unitCost.toFixed(2),
  }),
  columnHelper.accessor('reorderLevel', { header: 'Reorder level' }),
  columnHelper.accessor('bin', { header: 'Bin' }),
  columnHelper.accessor('notes', { header: 'Notes' }),
]);

const categoryOptions = categories.map((category) => ({ value: category, label: category }));
const statusOptions = [
  { value: 'in stock', label: 'In stock' },
  { value: 'low', label: 'Low' },
  { value: 'out', label: 'Out' },
];

/** The inventory columns with filters; search skips the date column. */
export const filterableInventoryColumns = columnHelper.columns([
  columnHelper.accessor('sku', { header: 'SKU' }),
  columnHelper.accessor('name', { header: 'Name', filter: { type: 'text' } }),
  columnHelper.accessor('category', {
    header: 'Category',
    filter: { type: 'multiSelect', options: categoryOptions },
  }),
  columnHelper.accessor('location', { header: 'Location', filter: { type: 'text' } }),
  columnHelper.accessor('quantity', { header: 'Quantity' }),
  columnHelper.accessor('status', {
    header: 'Status',
    filter: { type: 'select', options: statusOptions },
  }),
  columnHelper.accessor('updated', { header: 'Updated', searchable: false }),
]);

/** The wide columns with SKU pinned to the start, 120px wide, and Status to the end. */
export const pinnedInventoryColumns = columnHelper.columns(
  wideInventoryColumns.map((column) => {
    const columnId = columnIdOf(column);
    if (columnId === 'sku') return { ...column, pin: 'start' as const, size: 120 };
    if (columnId === 'status') return { ...column, pin: 'end' as const };
    return column;
  }),
);

export interface MockInventoryServerOptions {
  /** How many rows the server holds. */
  total: number;
  pageSize: number;
  /** How long each fetch takes. Defaults to none. */
  delayMs?: number;
  /** The page, counting from 0, whose first fetch rejects; later fetches of it succeed. */
  failOnPage?: number;
}

export interface InventoryPage {
  rows: InventoryRow[];
  /** How many rows match the query, on every page. */
  total: number;
}

function compareValues(first: unknown, second: unknown): number {
  if (typeof first === 'number' && typeof second === 'number') return first - second;
  return String(first).localeCompare(String(second), 'en', { numeric: true });
}

/**
 * A stand-in for a back end: it keeps the rows that match the given query, with the filters and
 * search of `filterableInventoryColumns`, sorts them by its sorting, and returns one page of them.
 * The first fetch of `failOnPage` rejects, to show a failed load and its retry.
 */
export function createMockInventoryServer({
  total,
  pageSize,
  delayMs = 0,
  failOnPage,
}: MockInventoryServerOptions) {
  const allRows = makeInventoryRows(total);
  let failurePending = failOnPage !== undefined;

  async function fetchPage({
    page,
    query,
  }: {
    page: number;
    query: DataGridQuery;
  }): Promise<InventoryPage> {
    await new Promise((resolve) => setTimeout(resolve, delayMs));
    if (failurePending && page === failOnPage) {
      failurePending = false;
      throw new Error(`Page ${page} could not be loaded`);
    }
    const matcher = createQueryMatcher(filterableInventoryColumns, query);
    const matched = matcher ? allRows.filter(matcher) : [...allRows];
    // Array#sort is stable, so equal rows keep the order the server holds them in.
    matched.sort((first, second) => {
      for (const { id, desc } of query.sorting) {
        const key = id as keyof InventoryRow;
        const result = compareValues(first[key], second[key]);
        if (result !== 0) return desc ? -result : result;
      }
      return 0;
    });
    return { rows: matched.slice(page * pageSize, (page + 1) * pageSize), total: matched.length };
  }

  return { fetchPage };
}

export interface MockFileServerOptions {
  /** How many entries the server holds. */
  total: number;
  /** How long each fetch and move takes. Defaults to none. */
  delayMs?: number;
}

export interface FilePage {
  rows: FileRow[];
  /** How many entries the server holds now. */
  total: number;
}

/**
 * A stand-in for a back end that holds a file list. It returns the entries from an offset, and
 * moves files into a folder, which then counts them. While `setMovesFail(true)` is on, a move
 * rejects and changes nothing.
 */
export function createMockFileServer({ total, delayMs = 0 }: MockFileServerOptions) {
  let entries = makeFileRows(total);
  let movesFail = false;
  const pause = () => new Promise<void>((resolve) => setTimeout(resolve, delayMs));

  async function fetchRows({
    offset,
    limit,
  }: {
    offset: number;
    limit: number;
  }): Promise<FilePage> {
    await pause();
    const rows = entries.slice(offset, offset + limit).map((entry) => ({ ...entry }));
    return { rows, total: entries.length };
  }

  async function moveRows({
    rowIds,
    folderId,
  }: {
    rowIds: string[];
    folderId: string;
  }): Promise<void> {
    await pause();
    if (movesFail) throw new Error('The server refused the move');
    const movedIds = new Set(rowIds);
    entries = entries
      .filter((entry) => !movedIds.has(entry.id))
      .map((entry) =>
        entry.id === folderId ? { ...entry, itemCount: entry.itemCount + movedIds.size } : entry,
      );
  }

  return {
    fetchRows,
    moveRows,
    setMovesFail: (fails: boolean) => {
      movesFail = fails;
    },
  };
}

export interface FlakyGridStorageOptions {
  /** Every nth save, counting from 1, rejects and keeps nothing. */
  failEvery: number;
  /** How long each load and save takes. Defaults to none. */
  delayMs?: number;
}

/**
 * A stand-in for an app's back end that keeps one grid's settings in memory, to show a save that
 * is undone and announced. It starts with nothing stored.
 */
export function createFlakyGridStorage({
  failEvery,
  delayMs = 0,
}: FlakyGridStorageOptions): DataGridStorage {
  let stored: DataGridSettings | null = null;
  let saveCount = 0;
  const pause = () => new Promise<void>((resolve) => setTimeout(resolve, delayMs));
  return {
    load: async () => {
      await pause();
      return stored;
    },
    save: async (_gridId, settings) => {
      await pause();
      saveCount += 1;
      if (saveCount % failEvery === 0) throw new Error(`Save ${saveCount} was refused`);
      stored = settings;
    },
  };
}
