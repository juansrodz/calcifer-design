import { describe, expect, it } from 'vitest';
import { createDataGridColumnHelper, type DataGridColumnDef } from './columns';
import {
  clampColumnWidth,
  isFixedColumn,
  isSameColumnLayout,
  maxColumnWidth,
  minColumnWidth,
  moveColumnOver,
  normaliseColumnLayout,
} from './columnLayout';

interface PartRow {
  sku: string;
  name: string;
  qty: number;
}

const columnHelper = createDataGridColumnHelper<PartRow>();

// Built with `columns`, as the grid's own are, then held as the grid holds them.
const definitions: DataGridColumnDef<PartRow>[] = columnHelper.columns([
  columnHelper.accessor('sku', { header: 'SKU' }),
  columnHelper.accessor('name', { header: 'Name', enableHiding: false }),
  columnHelper.accessor('qty', { header: 'Qty', pin: 'end' }),
  columnHelper.accessor('qty', { header: 'Qty' }),
  columnHelper.accessor('sku', { header: 'SKU', minSize: 80, maxSize: 200 }),
  columnHelper.accessor('sku', { header: 'SKU', size: 140 }),
]);

function definitionAt(index: number): DataGridColumnDef<PartRow> {
  const definition = definitions[index];
  if (!definition) throw new Error(`no column definition at ${index}`);
  return definition;
}

const skuColumn = definitionAt(0);
const nameColumn = definitionAt(1);
const qtyColumn = definitionAt(2);
const plainQtyColumn = definitionAt(3);
const boundedColumn = definitionAt(4);
const sizedColumn = definitionAt(5);

const emptyLayout = { order: [], widths: {}, hidden: [] };

describe('normaliseColumnLayout', () => {
  it('drops unknown ids, pinned ids from order and unhideable ids from hidden', () => {
    const columns = [skuColumn, nameColumn, qtyColumn];
    expect(
      normaliseColumnLayout(
        {
          order: ['ghost', 'qty', 'name', 'sku'],
          hidden: ['name', 'ghost', 'sku'],
          widths: { ghost: 100 },
        },
        columns,
      ),
    ).toEqual({ order: ['name', 'sku'], hidden: ['sku'], widths: {} });
  });

  it('appends unlisted columns in definition order', () => {
    const columns = [skuColumn, nameColumn, plainQtyColumn];
    expect(normaliseColumnLayout({ order: ['name'] }, columns).order).toEqual([
      'name',
      'sku',
      'qty',
    ]);
  });

  it('gives the definition order for no layout at all', () => {
    const columns = [skuColumn, nameColumn, qtyColumn];
    expect(normaliseColumnLayout(undefined, columns)).toEqual({
      order: ['sku', 'name'],
      hidden: [],
      widths: {},
    });
  });

  it('lists an id once, where it first appears', () => {
    const columns = [skuColumn, nameColumn, plainQtyColumn];
    expect(
      normaliseColumnLayout({ order: ['qty', 'sku', 'qty'], hidden: ['sku', 'sku'] }, columns),
    ).toEqual({ order: ['qty', 'sku', 'name'], hidden: ['sku'], widths: {} });
  });

  it('keeps hidden in definition order, whatever order it was given in', () => {
    const columns = [skuColumn, nameColumn, plainQtyColumn];
    expect(normaliseColumnLayout({ hidden: ['qty', 'sku'] }, columns).hidden).toEqual([
      'sku',
      'qty',
    ]);
    // Even where the layout's own order puts the later column first.
    expect(
      normaliseColumnLayout({ order: ['qty', 'sku'], hidden: ['qty', 'sku'] }, columns).hidden,
    ).toEqual(['sku', 'qty']);
  });

  it("clamps widths to the column's bounds", () => {
    const columns = [skuColumn, nameColumn, plainQtyColumn];
    expect(normaliseColumnLayout({ widths: { sku: 10, name: 5000 } }, columns).widths).toEqual({
      sku: minColumnWidth,
      name: maxColumnWidth,
    });
    expect(minColumnWidth).toBe(60);
    expect(maxColumnWidth).toBe(960);
  });

  it('drops a width that is not a finite number', () => {
    const columns = [skuColumn, nameColumn];
    expect(
      normaliseColumnLayout(
        { widths: { sku: Number.NaN, name: Number.POSITIVE_INFINITY } },
        columns,
      ).widths,
    ).toEqual({});
  });
});

describe('clampColumnWidth', () => {
  it("uses the column's own minSize and maxSize", () => {
    expect(clampColumnWidth(50, boundedColumn)).toBe(80);
    expect(clampColumnWidth(300, boundedColumn)).toBe(200);
    expect(clampColumnWidth(120, boundedColumn)).toBe(120);
  });

  it('falls back to 60 and 960', () => {
    expect(clampColumnWidth(10, skuColumn)).toBe(60);
    expect(clampColumnWidth(5000, skuColumn)).toBe(960);
  });
});

describe('isFixedColumn', () => {
  it('is true for a width in the layout', () => {
    expect(isFixedColumn(skuColumn, { ...emptyLayout, widths: { sku: 120 } })).toBe(true);
  });

  it('is true for a definition size', () => {
    expect(isFixedColumn(sizedColumn, emptyLayout)).toBe(true);
  });

  it('is true for a pinned column, with no width or size of its own', () => {
    expect(isFixedColumn(qtyColumn, emptyLayout)).toBe(true);
  });

  it('is false otherwise', () => {
    expect(isFixedColumn(skuColumn, emptyLayout)).toBe(false);
    expect(isFixedColumn(skuColumn, { ...emptyLayout, widths: { name: 120 } })).toBe(false);
  });
});

describe('isSameColumnLayout', () => {
  it('finds two layouts with the same columns hidden the same, whichever hid them first', () => {
    const columns = [skuColumn, nameColumn, plainQtyColumn];
    const hidSkuFirst = normaliseColumnLayout({ hidden: ['sku', 'qty'] }, columns);
    const hidQtyFirst = normaliseColumnLayout({ hidden: ['qty', 'sku'] }, columns);
    expect(isSameColumnLayout(hidSkuFirst, hidQtyFirst)).toBe(true);
  });

  it('compares order, hidden and widths value for value', () => {
    const layout = { order: ['alpha', 'bravo'], hidden: ['bravo'], widths: { alpha: 100 } };
    expect(
      isSameColumnLayout(layout, {
        order: ['alpha', 'bravo'],
        hidden: ['bravo'],
        widths: { alpha: 100 },
      }),
    ).toBe(true);
    expect(isSameColumnLayout(layout, { ...layout, order: ['bravo', 'alpha'] })).toBe(false);
    expect(isSameColumnLayout(layout, { ...layout, hidden: [] })).toBe(false);
    expect(isSameColumnLayout(layout, { ...layout, widths: { alpha: 101 } })).toBe(false);
    expect(isSameColumnLayout(layout, { ...layout, widths: { bravo: 100 } })).toBe(false);
    expect(isSameColumnLayout(layout, { ...layout, widths: {} })).toBe(false);
  });
});

describe('moveColumnOver', () => {
  it('moves a column to the place of the one it is over, hidden ids keeping their slots', () => {
    // charlie is hidden, and still holds its slot in the order.
    expect(moveColumnOver(['alpha', 'bravo', 'charlie', 'delta'], 'bravo', 'delta')).toEqual([
      'alpha',
      'charlie',
      'delta',
      'bravo',
    ]);
    expect(moveColumnOver(['alpha', 'bravo', 'charlie', 'delta'], 'delta', 'alpha')).toEqual([
      'delta',
      'alpha',
      'bravo',
      'charlie',
    ]);
  });

  it('leaves the order alone for the same column or an id it does not hold', () => {
    const order = ['alpha', 'bravo', 'charlie'];
    expect(moveColumnOver(order, 'bravo', 'bravo')).toBe(order);
    expect(moveColumnOver(order, 'ghost', 'alpha')).toBe(order);
    expect(moveColumnOver(order, 'alpha', 'ghost')).toBe(order);
  });
});
