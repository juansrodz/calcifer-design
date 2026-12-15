import { composeStories } from '@storybook/react';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { axe, axeDocument } from '../../../test/axe';
import { installElementSize } from '../../../test/elementSize';
import { createDataGridColumnHelper } from './columns';
import { DataGrid } from './DataGrid';
import * as stories from './DataGrid.stories';
import {
  filterableInventoryColumns,
  inventoryColumns,
  makeInventoryRows,
  type InventoryRow,
} from './fixtures';

const { Basic, PinnedColumns } = composeStories(stories);

type GridProps = React.ComponentProps<typeof DataGrid<InventoryRow>>;

function renderGrid(overrides: Partial<GridProps> = {}) {
  return render(
    <DataGrid<InventoryRow>
      gridId="columns-grid"
      heading="Inventory"
      rows={makeInventoryRows(10)}
      columns={filterableInventoryColumns}
      getRowId={(row) => row.id}
      {...overrides}
    />,
  );
}

/** CSS with its whitespace collapsed, and none just inside parentheses. */
function onOneLine(css: string): string {
  return css.replace(/\s+/g, ' ').replace(/\( /g, '(').replace(/ \)/g, ')');
}

/** The start's room: the sum of the leading columns' rooms. */
const leadingSizeDeclaration =
  '--data-grid-leading-size: calc(var(--data-grid-select-room) + var(--data-grid-expand-room) + var(--data-grid-drag-room));';

const columnHelper = createDataGridColumnHelper<InventoryRow>();

const pinnedColumns = columnHelper.columns([
  columnHelper.accessor('sku', { header: 'SKU', pin: 'end' }),
  columnHelper.accessor('name', { header: 'Name' }),
  columnHelper.accessor('category', { header: 'Category', pin: 'start' }),
  columnHelper.accessor('location', { header: 'Location' }),
]);

function headerNames(): (string | null)[] {
  return screen.getAllByRole('columnheader').map((header) => header.textContent);
}

/** The text of every data cell (not the checkbox column's) in the first body row. */
function firstRowTexts(): (string | null)[] {
  const firstRow = screen.getAllByRole('row')[1];
  if (!firstRow) throw new Error('no body row is rendered');
  return within(firstRow)
    .getAllByRole('gridcell')
    .map((cell) => cell.textContent);
}

function ariaColIndexesOf(cells: HTMLElement[]): (string | null)[] {
  return cells.map((cell) => cell.getAttribute('aria-colindex'));
}

/** The filter strip's cells, while it shows: the second row's. */
function filterStripCells(): HTMLElement[] {
  const stripRow = screen.getAllByRole('row')[1];
  if (!stripRow) throw new Error('no filter strip is rendered');
  return [...stripRow.querySelectorAll<HTMLElement>('td')];
}

let restoreElementSize: () => void;

beforeEach(() => {
  restoreElementSize = installElementSize({ viewportHeight: 400, rowHeight: 40 });
});

afterEach(() => {
  restoreElementSize();
});

describe('column layout', () => {
  it("renders headers, filter cells and body cells in the initial layout's order", async () => {
    const user = userEvent.setup();
    renderGrid({ selectionMode: 'multiple', initialColumnLayout: { order: ['name', 'sku'] } });

    // The select-all header has no text; the names follow it.
    expect(headerNames()).toEqual([
      '',
      'Name',
      'SKU',
      'Category',
      'Location',
      'Quantity',
      'Status',
      'Updated',
    ]);
    // The checkbox cell has no text either.
    expect(firstRowTexts()).toEqual([
      '',
      'Hex bolt M6',
      'SKU-1000',
      'Fasteners',
      'A-01',
      '5',
      'in stock',
      '2026-10-01',
    ]);

    await user.click(screen.getByRole('button', { name: 'Filters' }));
    const firstFilter = screen.getByRole('searchbox', { name: 'Filter by Name' });
    const stripCells = filterStripCells();
    expect(stripCells).toHaveLength(8);
    // The checkbox column's cell first, then Name's, which holds the first filter, under Name.
    expect(stripCells[1]).toContainElement(firstFilter);
    expect(stripCells[1]).toHaveAttribute('aria-colindex', '2');
    expect(headerNames()[1]).toBe('Name');
  });

  it('leaves hidden columns out of the header, the strip, the rows and the counts', async () => {
    const user = userEvent.setup();
    renderGrid({
      initialColumnLayout: { hidden: ['category'] },
      initialQuery: { filters: { category: ['Safety'] } },
    });

    expect(headerNames()).toEqual(['SKU', 'Name', 'Location', 'Quantity', 'Status', 'Updated']);
    expect(screen.queryByRole('columnheader', { name: 'Category' })).not.toBeInTheDocument();
    expect(screen.getByRole('grid')).toHaveAttribute('aria-colcount', '6');
    expect(ariaColIndexesOf(screen.getAllByRole('columnheader'))).toEqual([
      '1',
      '2',
      '3',
      '4',
      '5',
      '6',
    ]);
    // A filter on the hidden column still narrows the rows and counts in the badge.
    const safetyRows = makeInventoryRows(10).filter((row) => row.category === 'Safety');
    expect(safetyRows.length).toBeGreaterThan(0);
    expect(screen.getAllByRole('row')).toHaveLength(safetyRows.length + 1);
    expect(screen.queryByText('Safety')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Filters, 1 active' })).toBeInTheDocument();
    expect(screen.getByText(`${safetyRows.length} of 10 rows`)).toBeInTheDocument();

    for (const row of screen.getAllByRole('row').slice(1)) {
      const cells = within(row).getAllByRole('gridcell');
      expect(cells).toHaveLength(6);
      expect(ariaColIndexesOf(cells)).toEqual(['1', '2', '3', '4', '5', '6']);
    }

    // The strip shows the visible columns' cells.
    await user.click(screen.getByRole('button', { name: 'Filters, 1 active' }));
    const stripCells = filterStripCells();
    expect(stripCells).toHaveLength(6);
    expect(ariaColIndexesOf(stripCells)).toEqual(['1', '2', '3', '4', '5', '6']);
    expect(screen.queryByRole('combobox', { name: 'Filter by Category' })).not.toBeInTheDocument();
    expect(screen.getByRole('searchbox', { name: 'Filter by Name' })).toBeInTheDocument();
  });

  it('keeps 0.9.x output with no layout props', () => {
    render(<Basic />);
    expect(headerNames()).toEqual([
      'SKU',
      'Name',
      'Category',
      'Location',
      'Quantity',
      'Status',
      'Updated',
    ]);
    expect(screen.getByRole('grid')).toHaveAttribute('aria-colcount', '7');
    expect(firstRowTexts()).toEqual([
      'SKU-1000',
      'Hex bolt M6',
      'Fasteners',
      'A-01',
      '5',
      'in stock',
      '2026-10-01',
    ]);
  });

  it('keeps a pinned column at its edge whatever the order says', () => {
    renderGrid({
      columns: pinnedColumns,
      initialColumnLayout: { order: ['location', 'sku', 'category', 'name'] },
    });
    expect(headerNames()).toEqual(['Category', 'Location', 'Name', 'SKU']);
    expect(firstRowTexts()).toEqual(['Fasteners', 'A-01', 'Hex bolt M6', 'SKU-1000']);
    expect(screen.getByRole('grid')).toHaveAttribute('aria-colcount', '4');
  });

  it('does not report on mount', () => {
    const onColumnLayoutChange = vi.fn();
    renderGrid({
      initialColumnLayout: { order: ['name', 'sku'], hidden: ['category'], widths: { sku: 120 } },
      onColumnLayoutChange,
    });
    expect(onColumnLayoutChange).not.toHaveBeenCalled();
  });

  it('arrow keys walk the visible columns in layout order', async () => {
    const user = userEvent.setup();
    // Without filters the toolbar has no controls, so the grid is the first tab stop.
    renderGrid({
      columns: inventoryColumns,
      initialColumnLayout: { order: ['name', 'sku', 'status'], hidden: ['category'] },
    });

    await user.tab();
    expect(document.activeElement).toBe(screen.getByRole('columnheader', { name: 'Name' }));
    await user.keyboard('{ArrowRight}');
    expect(document.activeElement).toBe(screen.getByRole('columnheader', { name: 'SKU' }));
    await user.keyboard('{ArrowRight}');
    expect(document.activeElement).toBe(screen.getByRole('columnheader', { name: 'Status' }));
    await user.keyboard('{ArrowRight}');
    // Category is hidden, so Location is next.
    expect(document.activeElement).toBe(screen.getByRole('columnheader', { name: 'Location' }));
    await user.keyboard('{End}');
    expect(document.activeElement).toBe(screen.getByRole('columnheader', { name: 'Updated' }));
    expect(document.activeElement).toHaveAttribute('aria-colindex', '6');
  });
});

describe('widths and pinning', () => {
  const widthProperties = ['inlineSize', 'minInlineSize', 'maxInlineSize'] as const;

  /** The inline size, minimum and maximum a cell's style gives it. */
  function widthStylesOf(element: HTMLElement): string[] {
    return widthProperties.map((property) => element.style[property]);
  }

  const sizedColumns = columnHelper.columns([
    columnHelper.accessor('sku', { header: 'SKU', size: 180 }),
    columnHelper.accessor('name', { header: 'Name' }),
  ]);

  it('gives a fixed column its exact width and a flexible one none', () => {
    renderGrid({ columns: sizedColumns });
    expect(widthStylesOf(screen.getByRole('columnheader', { name: 'SKU' }))).toEqual([
      '180px',
      '180px',
      '180px',
    ]);
    expect(widthStylesOf(screen.getByRole('columnheader', { name: 'Name' }))).toEqual(['', '', '']);
    // Only the header cell carries the width: it sets the column's width for the body cells too.
    for (const cell of screen.getAllByRole('gridcell')) expect(cell).not.toHaveAttribute('style');
  });

  it("uses the layout width over the definition's size", () => {
    renderGrid({ columns: sizedColumns, initialColumnLayout: { widths: { sku: 222 } } });
    expect(widthStylesOf(screen.getByRole('columnheader', { name: 'SKU' }))).toEqual([
      '222px',
      '222px',
      '222px',
    ]);
  });

  it('makes the table max-content once every visible column is fixed', () => {
    const fixedColumns = columnHelper.columns([
      columnHelper.accessor('sku', { header: 'SKU', size: 120 }),
      columnHelper.accessor('name', { header: 'Name', size: 200 }),
    ]);
    const { unmount } = renderGrid({ columns: fixedColumns });
    expect(screen.getByRole('grid')).toHaveAttribute('data-max-content');
    unmount();

    // One flexible column keeps the table as wide as its card.
    const { unmount: unmountMixed } = renderGrid({ columns: sizedColumns });
    expect(screen.getByRole('grid')).not.toHaveAttribute('data-max-content');
    unmountMixed();

    // Hide the flexible one and every visible column is fixed.
    const { unmount: unmountHidden } = renderGrid({
      columns: sizedColumns,
      initialColumnLayout: { hidden: ['name'] },
    });
    expect(screen.getByRole('grid')).toHaveAttribute('data-max-content');
    unmountHidden();

    // A width the user gave a flexible column fixes it.
    renderGrid({ columns: sizedColumns, initialColumnLayout: { widths: { name: 240 } } });
    expect(screen.getByRole('grid')).toHaveAttribute('data-max-content');
  });

  it('leaves a grid with no sizes and no pins as it was', () => {
    render(<Basic />);
    const grid = screen.getByRole('grid');
    for (const attribute of [
      'data-max-content',
      'data-select-column',
      'data-expand-column',
      'data-actions-column',
    ]) {
      expect(grid).not.toHaveAttribute(attribute);
    }
    for (const cell of [
      ...screen.getAllByRole('columnheader'),
      ...screen.getAllByRole('gridcell'),
    ]) {
      expect(cell).not.toHaveAttribute('style');
      expect(cell).not.toHaveClass('columnPinned');
    }
  });

  it('pins start columns after the checkbox and expand columns, end columns before the actions', () => {
    render(<PinnedColumns />);
    const grid = screen.getByRole('grid');
    expect(grid).toHaveAttribute('data-select-column');
    expect(grid).toHaveAttribute('data-actions-column');
    expect(grid).not.toHaveAttribute('data-expand-column');

    // The checkbox column, SKU, the unpinned columns in their order, Status, the actions column.
    const names = headerNames();
    expect(names).toHaveLength(14);
    expect(names.slice(0, 4)).toEqual(['', 'SKU', 'Name', 'Category']);
    expect(names.slice(-2)).toEqual(['Status', 'Actions']);
    expect(names.filter((name) => name === 'Status')).toHaveLength(1);

    const skuHeader = screen.getByRole('columnheader', { name: 'SKU' });
    const statusHeader = screen.getByRole('columnheader', { name: 'Status' });
    const nameHeader = screen.getByRole('columnheader', { name: 'Name' });
    for (const header of [skuHeader, statusHeader]) {
      expect(header).toHaveClass('pinnedHeader', 'columnPinned');
    }
    expect(skuHeader.style.insetInlineStart).toBe('calc(var(--data-grid-leading-size) + 0px)');
    expect(statusHeader.style.insetInlineEnd).toBe('calc(var(--data-grid-trailing-size) + 0px)');
    // SKU's definition sets its width; Status has none and is held to the pinned default.
    expect(widthStylesOf(skuHeader)).toEqual(['120px', '120px', '120px']);
    expect(widthStylesOf(statusHeader)).toEqual(['150px', '150px', '150px']);
    expect(nameHeader).not.toHaveClass('columnPinned');
    expect(nameHeader.style.insetInlineStart).toBe('');
    expect(nameHeader.style.insetInlineEnd).toBe('');

    const firstRowCells = within(screen.getAllByRole('row')[1] as HTMLElement).getAllByRole(
      'gridcell',
    );
    expect(firstRowCells).toHaveLength(14);
    const skuCell = firstRowCells[1] as HTMLElement;
    const statusCell = firstRowCells[12] as HTMLElement;
    expect(skuCell).toHaveTextContent('SKU-1000');
    expect(statusCell).toHaveTextContent('in stock');
    for (const cell of [skuCell, statusCell]) {
      expect(cell).toHaveClass('cell', 'pinnedCell', 'columnPinned');
      expect(cell.style.inlineSize).toBe('');
    }
    expect(skuCell.style.insetInlineStart).toBe('calc(var(--data-grid-leading-size) + 0px)');
    expect(statusCell.style.insetInlineEnd).toBe('calc(var(--data-grid-trailing-size) + 0px)');
    expect(firstRowCells[2]).not.toHaveClass('columnPinned');
    // The checkbox and actions cells keep their own pinned classes and nothing more.
    expect(firstRowCells[0]).toHaveClass('selectCell');
    expect(firstRowCells[0]).not.toHaveClass('columnPinned');
    expect(firstRowCells[13]).toHaveClass('actionsCell');
    expect(firstRowCells[13]).not.toHaveClass('columnPinned');
  });

  it('offsets each pinned column by the pinned columns before it', () => {
    const pinnedBothSides = columnHelper.columns([
      columnHelper.accessor('sku', { header: 'SKU', pin: 'start', size: 120 }),
      columnHelper.accessor('name', { header: 'Name', pin: 'start' }),
      columnHelper.accessor('category', { header: 'Category' }),
      columnHelper.accessor('status', { header: 'Status', pin: 'end', size: 90 }),
      columnHelper.accessor('updated', { header: 'Updated', pin: 'end' }),
    ]);
    // 510px of pinned columns stick only in a view more than twice as wide.
    restoreElementSize();
    restoreElementSize = installElementSize({
      viewportHeight: 400,
      rowHeight: 40,
      viewportWidth: 1280,
    });
    const { unmount } = renderGrid({ columns: pinnedBothSides });
    const offsetsOf = () =>
      Object.fromEntries(
        screen
          .getAllByRole('columnheader')
          .map((header) => [
            header.textContent,
            header.style.insetInlineStart || header.style.insetInlineEnd,
          ]),
      );
    expect(offsetsOf()).toEqual({
      SKU: 'calc(var(--data-grid-leading-size) + 0px)',
      Name: 'calc(var(--data-grid-leading-size) + 120px)',
      Category: '',
      Status: 'calc(var(--data-grid-trailing-size) + 150px)',
      Updated: 'calc(var(--data-grid-trailing-size) + 0px)',
    });
    // Every body cell takes the offset of its header.
    const bodyRow = screen.getAllByRole('row')[1] as HTMLElement;
    expect(
      within(bodyRow)
        .getAllByRole('gridcell')
        .map((cell) => cell.style.insetInlineStart || cell.style.insetInlineEnd),
    ).toEqual([
      'calc(var(--data-grid-leading-size) + 0px)',
      'calc(var(--data-grid-leading-size) + 120px)',
      '',
      'calc(var(--data-grid-trailing-size) + 150px)',
      'calc(var(--data-grid-trailing-size) + 0px)',
    ]);
    unmount();

    // A hidden pinned column leaves no gap behind it.
    renderGrid({ columns: pinnedBothSides, initialColumnLayout: { hidden: ['sku', 'updated'] } });
    expect(offsetsOf()).toEqual({
      Name: 'calc(var(--data-grid-leading-size) + 0px)',
      Category: '',
      Status: 'calc(var(--data-grid-trailing-size) + 0px)',
    });
  });

  it('pins a column without a size at 150px', () => {
    renderGrid({
      columns: columnHelper.columns([
        columnHelper.accessor('sku', { header: 'SKU', pin: 'start' }),
        columnHelper.accessor('name', { header: 'Name' }),
      ]),
    });
    expect(widthStylesOf(screen.getByRole('columnheader', { name: 'SKU' }))).toEqual([
      '150px',
      '150px',
      '150px',
    ]);
  });

  it('holds a size to the grid’s smallest and widest width, as it does a width the user sets', () => {
    renderGrid({
      columns: columnHelper.columns([
        columnHelper.accessor('sku', { header: 'SKU', size: 40 }),
        columnHelper.accessor('name', { header: 'Name', size: 2000 }),
        // Its own bounds win over the grid's.
        columnHelper.accessor('category', { header: 'Category', size: 80, minSize: 100 }),
        columnHelper.accessor('location', { header: 'Location', size: 700, maxSize: 500 }),
      ]),
    });
    expect(widthStylesOf(screen.getByRole('columnheader', { name: 'SKU' }))).toEqual([
      '60px',
      '60px',
      '60px',
    ]);
    expect(screen.getByRole('columnheader', { name: 'Name' }).style.inlineSize).toBe('960px');
    expect(screen.getByRole('columnheader', { name: 'Category' }).style.inlineSize).toBe('100px');
    expect(screen.getByRole('columnheader', { name: 'Location' }).style.inlineSize).toBe('500px');
  });

  it('offsets a pinned column by the width the column before it shows, not its size', () => {
    renderGrid({
      columns: columnHelper.columns([
        columnHelper.accessor('sku', { header: 'SKU', pin: 'start', size: 40 }),
        columnHelper.accessor('name', { header: 'Name', pin: 'start' }),
        columnHelper.accessor('category', { header: 'Category' }),
      ]),
    });
    expect(screen.getByRole('columnheader', { name: 'Name' }).style.insetInlineStart).toBe(
      'calc(var(--data-grid-leading-size) + 60px)',
    );
  });

  it('adds the checkbox and expand columns to a start-pinned column’s inset', () => {
    renderGrid({
      selectionMode: 'multiple',
      renderExpandedRow: (row) => <p>Details of {row.name}</p>,
      columns: columnHelper.columns([
        columnHelper.accessor('sku', { header: 'SKU', pin: 'start', size: 120 }),
        columnHelper.accessor('name', { header: 'Name', pin: 'start' }),
        columnHelper.accessor('category', { header: 'Category' }),
      ]),
    });
    const grid = screen.getByRole('grid');
    expect(grid).toHaveAttribute('data-select-column');
    expect(grid).toHaveAttribute('data-expand-column');
    // Each pinned header adds its own offset to the room both columns take at the start...
    expect(screen.getByRole('columnheader', { name: 'SKU' }).style.insetInlineStart).toBe(
      'calc(var(--data-grid-leading-size) + 0px)',
    );
    expect(screen.getByRole('columnheader', { name: 'Name' }).style.insetInlineStart).toBe(
      'calc(var(--data-grid-leading-size) + 120px)',
    );
    // ...which the stylesheet makes the sum of the leading columns' rooms.
    const stylesheet = readFileSync(join(import.meta.dirname, 'DataGrid.module.css'), 'utf8');
    expect(onOneLine(stylesheet)).toContain(leadingSizeDeclaration);
  });

  describe('in a narrow view', () => {
    /**
     * The element size stub with a scroll area `viewportWidth` wide, where the checkbox header is
     * 40px wide and the row actions header 72px, as the stylesheet lays them out.
     */
    function installView(viewportWidth: number) {
      restoreElementSize();
      const restoreSize = installElementSize({ viewportHeight: 400, rowHeight: 40, viewportWidth });
      const elementPrototype = HTMLElement.prototype;
      const measureOther = elementPrototype.getBoundingClientRect;
      elementPrototype.getBoundingClientRect = function getBoundingClientRect(this: HTMLElement) {
        const builtInWidth = this.classList.contains('selectHeader')
          ? 40
          : this.classList.contains('actionsHeader')
            ? 72
            : null;
        if (builtInWidth === null) return measureOther.call(this);
        return { ...measureOther.call(this), width: builtInWidth, right: builtInWidth };
      };
      restoreElementSize = () => {
        elementPrototype.getBoundingClientRect = measureOther;
        restoreSize();
      };
    }

    /** SKU's and Status's header and first-row cells, and the checkbox and actions cells. */
    function pinnedStoryCells() {
      const firstRowCells = within(screen.getAllByRole('row')[1] as HTMLElement).getAllByRole(
        'gridcell',
      );
      return {
        appPinned: [
          screen.getByRole('columnheader', { name: 'SKU' }),
          screen.getByRole('columnheader', { name: 'Status' }),
          firstRowCells[1] as HTMLElement,
          firstRowCells[12] as HTMLElement,
        ],
        builtIn: [
          screen.getAllByRole('columnheader')[0] as HTMLElement,
          screen.getByRole('columnheader', { name: 'Actions' }),
          firstRowCells[0] as HTMLElement,
          firstRowCells[13] as HTMLElement,
        ],
      };
    }

    it('releases the app-pinned columns once they and the built-in ones pass half the view', () => {
      // SKU 120 and Status 150 with the checkbox's 40 and the actions' 72: 382px, over 600's half.
      // SKU and Status alone (270) would fit: the built-in columns count.
      installView(600);
      render(<PinnedColumns />);
      const { appPinned, builtIn } = pinnedStoryCells();
      for (const cell of appPinned) {
        expect(cell).not.toHaveClass('pinnedHeader');
        expect(cell).not.toHaveClass('pinnedCell');
        expect(cell).not.toHaveClass('columnPinned');
        expect(cell.style.insetInlineStart).toBe('');
        expect(cell.style.insetInlineEnd).toBe('');
      }
      // They keep their places and their widths.
      expect(headerNames().slice(0, 2)).toEqual(['', 'SKU']);
      expect(headerNames().slice(-2)).toEqual(['Status', 'Actions']);
      expect(widthStylesOf(appPinned[0] as HTMLElement)).toEqual(['120px', '120px', '120px']);
      // The checkbox and actions columns keep sticking.
      expect(builtIn[0]).toHaveClass('pinnedHeader', 'selectHeader');
      expect(builtIn[1]).toHaveClass('pinnedHeader', 'actionsHeader');
      expect(builtIn[2]).toHaveClass('pinnedCell', 'selectCell');
      expect(builtIn[3]).toHaveClass('pinnedCell', 'actionsCell');
    });

    it('keeps the app-pinned columns stuck in a view more than twice as wide as all pinned columns', () => {
      installView(800);
      render(<PinnedColumns />);
      const { appPinned } = pinnedStoryCells();
      expect(appPinned[0]).toHaveClass('pinnedHeader', 'columnPinned');
      expect(appPinned[1]).toHaveClass('pinnedHeader', 'columnPinned');
      expect(appPinned[2]).toHaveClass('pinnedCell', 'columnPinned');
      expect(appPinned[3]).toHaveClass('pinnedCell', 'columnPinned');
      expect(appPinned[0]?.style.insetInlineStart).toBe(
        'calc(var(--data-grid-leading-size) + 0px)',
      );
      expect(appPinned[3]?.style.insetInlineEnd).toBe('calc(var(--data-grid-trailing-size) + 0px)');
    });

    it('pins the columns again once hiding one leaves them room, and never gives them a grip', async () => {
      // SKU 120 and Status 150 in a 500px view: 270 is over its half; SKU alone is not.
      installView(500);
      const user = userEvent.setup();
      renderGrid({
        enableColumnHiding: true,
        enableColumnReordering: true,
        columns: columnHelper.columns([
          columnHelper.accessor('sku', { header: 'SKU', pin: 'start', size: 120 }),
          columnHelper.accessor('name', { header: 'Name' }),
          columnHelper.accessor('category', { header: 'Category' }),
          columnHelper.accessor('status', { header: 'Status', pin: 'end' }),
        ]),
      });
      const skuHeader = screen.getByRole('columnheader', { name: 'SKU' });
      expect(skuHeader).not.toHaveClass('columnPinned');
      expect(skuHeader.style.insetInlineStart).toBe('');
      // Released, a pinned column still cannot move.
      expect(screen.queryByRole('button', { name: 'Move SKU' })).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Move Status' })).not.toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Move Name' })).toBeInTheDocument();

      await user.click(screen.getByRole('button', { name: 'Columns' }));
      const popup = await screen.findByRole('dialog', { name: /^Columns, / });
      await user.click(within(popup).getByRole('checkbox', { name: 'Status' }));

      expect(skuHeader).toHaveClass('pinnedHeader', 'columnPinned');
      expect(skuHeader.style.insetInlineStart).toBe('calc(var(--data-grid-leading-size) + 0px)');
      expect(screen.queryByRole('button', { name: 'Move SKU' })).not.toBeInTheDocument();
    });
  });

  it('moves the next start-pinned column into the place of one the user hides', async () => {
    const user = userEvent.setup();
    renderGrid({
      enableColumnHiding: true,
      columns: columnHelper.columns([
        columnHelper.accessor('sku', { header: 'SKU', pin: 'start', size: 120 }),
        columnHelper.accessor('name', { header: 'Name', pin: 'start', size: 100 }),
        columnHelper.accessor('category', { header: 'Category' }),
      ]),
    });
    const nameHeader = screen.getByRole('columnheader', { name: 'Name' });
    const nameCellOf = () =>
      within(screen.getAllByRole('row')[1] as HTMLElement).getByText('Hex bolt M6');
    expect(nameHeader.style.insetInlineStart).toBe('calc(var(--data-grid-leading-size) + 120px)');
    expect(nameCellOf().style.insetInlineStart).toBe('calc(var(--data-grid-leading-size) + 120px)');

    await user.click(screen.getByRole('button', { name: 'Columns' }));
    const popup = await screen.findByRole('dialog', { name: /^Columns, / });
    await user.click(within(popup).getByRole('checkbox', { name: 'SKU' }));

    expect(screen.queryByRole('columnheader', { name: 'SKU' })).not.toBeInTheDocument();
    expect(nameHeader.style.insetInlineStart).toBe('calc(var(--data-grid-leading-size) + 0px)');
    expect(nameCellOf().style.insetInlineStart).toBe('calc(var(--data-grid-leading-size) + 0px)');
  });

  it('has no max-content table while every column is hidden, and has one again once one shows', async () => {
    const user = userEvent.setup();
    renderGrid({
      enableColumnHiding: true,
      columns: columnHelper.columns([
        columnHelper.accessor('sku', { header: 'SKU', size: 120 }),
        columnHelper.accessor('name', { header: 'Name', size: 200 }),
      ]),
    });
    const grid = screen.getByRole('grid');
    expect(grid).toHaveAttribute('data-max-content');

    await user.click(screen.getByRole('button', { name: 'Columns' }));
    await user.click(await screen.findByRole('button', { name: 'Hide all' }));
    expect(screen.queryAllByRole('columnheader')).toHaveLength(0);
    // Every visible column (none) is fixed, which sizes nothing: the message keeps the card's width.
    expect(grid).not.toHaveAttribute('data-max-content');

    await user.keyboard('{Escape}');
    await user.click(within(grid).getByRole('checkbox', { name: 'SKU' }));
    expect(grid).toHaveAttribute('data-max-content');
  });

  it("puts a header's label and sort icon in a row of their own, beside the handle's room", () => {
    renderGrid({ columns: sizedColumns });
    const sizedHeader = screen.getByRole('columnheader', { name: 'SKU' });
    const flexibleHeader = screen.getByRole('columnheader', { name: 'Name' });
    // The label is its own element, which a fixed column can cut short; the icon is not in it.
    const label = sizedHeader.querySelector('.headerLabel');
    expect(label).toHaveTextContent('SKU');
    expect(label?.querySelector('.sortIcon')).toBeNull();
    expect(sizedHeader.querySelector('.headerContent > .sortIcon')).not.toBeNull();
    // Only a column with a width of its own cuts its label.
    expect(sizedHeader).toHaveAttribute('data-fixed');
    expect(flexibleHeader).not.toHaveAttribute('data-fixed');
    expect(sizedHeader).toHaveAccessibleName('SKU');
  });

  it("pins the filter strip's cells with their columns", async () => {
    const user = userEvent.setup();
    renderGrid({
      columns: columnHelper.columns([
        columnHelper.accessor('sku', { header: 'SKU', pin: 'start', filter: { type: 'text' } }),
        columnHelper.accessor('name', { header: 'Name', filter: { type: 'text' } }),
        columnHelper.accessor('status', { header: 'Status', pin: 'end' }),
      ]),
    });
    await user.click(screen.getByRole('button', { name: 'Filters' }));
    const stripCells = filterStripCells();
    expect(stripCells).toHaveLength(3);
    const [skuCell, nameCell, statusCell] = stripCells;
    expect(skuCell).toHaveClass('filterCell', 'pinnedFilter', 'columnPinned');
    expect(skuCell?.style.insetInlineStart).toBe('calc(var(--data-grid-leading-size) + 0px)');
    expect(nameCell).not.toHaveClass('columnPinned');
    expect(statusCell).toHaveClass('pinnedFilter', 'columnPinned');
    expect(statusCell?.style.insetInlineEnd).toBe('calc(var(--data-grid-trailing-size) + 0px)');
  });

  describe('the stylesheet', () => {
    // jsdom lays nothing out, so what the browser would draw is pinned in the rules themselves.
    const stylesheet = readFileSync(join(import.meta.dirname, 'DataGrid.module.css'), 'utf8');

    /** The bodies of the blocks whose prelude, whitespace collapsed, is `prelude`. */
    function blockBodies(source: string, prelude: string): string[] {
      const css = source.replace(/\/\*[\s\S]*?\*\//g, '');
      const wanted = prelude.replace(/\s+/g, ' ').trim();
      const bodies: string[] = [];
      for (const match of css.matchAll(/([^{}]*)\{/g)) {
        if (match[1]?.replace(/\s+/g, ' ').trim() !== wanted) continue;
        const bodyStart = match.index + match[0].length;
        let depth = 1;
        let bodyEnd = bodyStart;
        while (depth > 0 && bodyEnd < css.length) {
          if (css[bodyEnd] === '{') depth += 1;
          if (css[bodyEnd] === '}') depth -= 1;
          bodyEnd += 1;
        }
        bodies.push(css.slice(bodyStart, bodyEnd - 1));
      }
      return bodies;
    }

    /** The one block with this prelude; a rule that matches nothing fails rather than skips. */
    function blockBody(source: string, prelude: string): string {
      const bodies = blockBodies(source, prelude);
      expect(bodies, `${prelude} matches ${bodies.length} blocks`).toHaveLength(1);
      return bodies[0] ?? '';
    }

    it('declares the sizes pinned columns offset by, set by the columns the table has', () => {
      const tableBody = blockBody(stylesheet, '.table');
      // Each leading column's room is 0px until the table is marked with that column.
      expect(tableBody).toContain('--data-grid-select-room: 0px;');
      expect(tableBody).toContain('--data-grid-expand-room: 0px;');
      expect(tableBody).toContain('--data-grid-drag-room: 0px;');
      expect(onOneLine(tableBody)).toContain(leadingSizeDeclaration);
      expect(tableBody).toContain('--data-grid-trailing-size: 0px;');
      expect(blockBody(stylesheet, '.table[data-select-column]')).toContain(
        '--data-grid-select-room: var(--data-grid-select-size);',
      );
      expect(blockBody(stylesheet, '.table[data-expand-column]')).toContain(
        '--data-grid-expand-room: var(--data-grid-expand-size);',
      );
      expect(blockBody(stylesheet, '.table[data-drag-column]')).toContain(
        '--data-grid-drag-room: var(--data-grid-drag-size);',
      );
      expect(blockBody(stylesheet, '.table[data-actions-column]')).toContain(
        '--data-grid-trailing-size: var(--data-grid-actions-size);',
      );
    });

    it('slides a picked-up column’s header under the pinned headers, above its neighbours', () => {
      // The picked-up header is raised over the headers that slide aside for it; a pinned header
      // must stay above it too, or a header moved toward the start paints over a pinned one.
      const zIndexOf = (prelude: string) =>
        Number(
          blockBodies(stylesheet, prelude)
            .join('')
            .match(/z-index: (\d+);/)?.[1],
        );
      const draggedLayer = zIndexOf('.headerCell[data-dragging]');
      const pinnedLayer = zIndexOf('.headerCell.pinnedHeader, .filterCell.pinnedFilter');
      expect(draggedLayer).toBeGreaterThan(0);
      expect(pinnedLayer).toBeGreaterThan(draggedLayer);
    });

    it('sizes the table to its columns once every one of them is fixed', () => {
      expect(blockBody(stylesheet, '.table[data-max-content]')).toContain('width: max-content;');
    });

    it('keeps the selected row’s outline visible across pinned cells, except the focused one', () => {
      const forcedColorsBodies = blockBodies(stylesheet, '@media (forced-colors: active)');
      const pinnedRules = forcedColorsBodies.flatMap((body) =>
        blockBodies(
          body,
          ".row[data-highlighted] .cell.pinnedCell:not(:focus-visible), .row[aria-selected='true'] .cell.pinnedCell:not(:focus-visible)",
        ),
      );
      expect(pinnedRules).toHaveLength(1);
      expect(pinnedRules[0]).toContain('outline-style: solid;');
      expect(pinnedRules[0]).toContain('outline-width: var(--focus-ring-width);');
      expect(pinnedRules[0]).toContain('outline-offset: calc(var(--focus-ring-width) * -1);');
      // No pinned rule without the `:focus-visible` exception is left: it would give the focused
      // pinned cell the row's outline in place of its focus ring.
      const strayRules = forcedColorsBodies.flatMap((body) =>
        blockBodies(
          body,
          ".row[data-highlighted] .cell.pinnedCell, .row[aria-selected='true'] .cell.pinnedCell",
        ),
      );
      expect(strayRules).toHaveLength(0);
    });

    it('leaves a focused pinned cell its focus ring in forced colours', () => {
      // The pinned rule above is the more specific, so it must not apply to the focused cell: the
      // focus rule's ring would be the same outline as the row's, and a focused cell would look
      // like an unfocused one.
      const focusBody = blockBody(
        stylesheet,
        '.headerCell:focus-visible, .filterCell:focus-visible, .cell:focus-visible, .detailCell:focus-visible',
      );
      expect(focusBody).toContain('outline: var(--focus-ring-width) solid var(--color-focus);');
    });

    it('cuts a fixed column’s label with an ellipsis and keeps the sort icon whole', () => {
      expect(blockBody(stylesheet, '.headerCell[data-fixed] .headerLabel')).toMatch(
        /overflow: hidden;\s*text-overflow: ellipsis;/,
      );
      expect(blockBody(stylesheet, '.sortIcon')).toContain('flex: none;');
      // The row the label and icon share must not cut a column that sizes to its content.
      expect(blockBody(stylesheet, '.headerContent')).not.toContain('overflow');
    });

    it('keeps an app-pinned data cell to one line in compact density', () => {
      const compactBody = blockBody(
        stylesheet,
        ".table[data-density='compact'] .cell:not(.pinnedCell), .table[data-density='compact'] .cell.columnPinned",
      );
      expect(compactBody).toContain('max-width: 0;');
      expect(compactBody).toContain('text-overflow: ellipsis;');
    });

    it('pads and aligns an app-pinned cell as a data cell, not as a control cell', () => {
      const pinnedBody = blockBody(
        stylesheet,
        '.headerCell.pinnedHeader.columnPinned, .filterCell.pinnedFilter.columnPinned, .cell.pinnedCell.columnPinned',
      );
      expect(pinnedBody).toContain('padding-inline: var(--space-3);');
      expect(pinnedBody).toContain('text-align: start;');
    });
  });
});

describe('showing and hiding', () => {
  const { ColumnHiding, ManyColumns } = composeStories(stories);

  const unhideableNameColumns = columnHelper.columns([
    columnHelper.accessor('sku', { header: 'SKU' }),
    columnHelper.accessor('name', { header: 'Name', enableHiding: false }),
    columnHelper.accessor('category', { header: 'Category' }),
    columnHelper.accessor('location', { header: 'Location' }),
  ]);

  const inventoryNames = ['SKU', 'Name', 'Category', 'Location', 'Quantity', 'Status', 'Updated'];

  /** The names of the checkboxes in a container, top to bottom. */
  function checkboxNames(container: HTMLElement): (string | undefined)[] {
    return within(container)
      .getAllByRole('checkbox')
      .map((checkbox) => checkbox.closest('label')?.textContent ?? undefined);
  }

  async function openColumnsPopover(user: ReturnType<typeof userEvent.setup>) {
    await user.click(screen.getByRole('button', { name: 'Columns' }));
    return screen.findByRole('dialog', { name: /^Columns, / });
  }

  it('offers no Columns button without enableColumnHiding', () => {
    renderGrid();
    // The toolbar is there, for the filters, and has no Columns button.
    expect(screen.getByRole('button', { name: 'Filters' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Columns' })).not.toBeInTheDocument();
  });

  it('the Columns button opens a list headed with the counts', async () => {
    const user = userEvent.setup();
    render(<ColumnHiding />);
    const columnsButton = screen.getByRole('button', { name: 'Columns' });
    expect(columnsButton).toHaveAttribute('aria-pressed', 'false');

    await user.click(columnsButton);
    const popup = await screen.findByRole('dialog', { name: 'Columns, 7 of 7 shown' });
    expect(columnsButton).toHaveAttribute('aria-pressed', 'true');
    expect(
      within(popup).getByRole('heading', { name: 'Columns, 7 of 7 shown' }),
    ).toBeInTheDocument();
    expect(checkboxNames(popup)).toEqual(inventoryNames);
    for (const checkbox of within(popup).getAllByRole('checkbox')) {
      expect(checkbox).toBeChecked();
    }

    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(columnsButton).toHaveAttribute('aria-pressed', 'false');
  });

  it('lists the columns as they show: start-pinned, the layout order, end-pinned', async () => {
    const user = userEvent.setup();
    renderGrid({
      columns: pinnedColumns,
      enableColumnHiding: true,
      initialColumnLayout: { order: ['location', 'name'] },
    });
    const popup = await openColumnsPopover(user);
    expect(checkboxNames(popup)).toEqual(['Category', 'Location', 'Name', 'SKU']);
    expect(headerNames()).toEqual(['Category', 'Location', 'Name', 'SKU']);
  });

  it('unchecking hides the column and reports', async () => {
    const user = userEvent.setup();
    const onColumnLayoutChange = vi.fn();
    render(<ColumnHiding onColumnLayoutChange={onColumnLayoutChange} />);
    const popup = await openColumnsPopover(user);

    await user.click(within(popup).getByRole('checkbox', { name: 'Category' }));
    expect(screen.queryByRole('columnheader', { name: 'Category' })).not.toBeInTheDocument();
    expect(headerNames()).toEqual(['SKU', 'Name', 'Location', 'Quantity', 'Status', 'Updated']);
    expect(screen.getByRole('grid')).toHaveAttribute('aria-colcount', '6');
    expect(
      await screen.findByRole('dialog', { name: 'Columns, 6 of 7 shown' }),
    ).toBeInTheDocument();
    expect(within(popup).getByRole('checkbox', { name: 'Category' })).not.toBeChecked();
    expect(onColumnLayoutChange).toHaveBeenCalledTimes(1);
    expect(onColumnLayoutChange).toHaveBeenCalledWith({
      order: ['sku', 'name', 'category', 'location', 'quantity', 'status', 'updated'],
      widths: {},
      hidden: ['category'],
    });

    // Checking it brings it back, in its place, and reports again.
    await user.click(within(popup).getByRole('checkbox', { name: 'Category' }));
    expect(headerNames()).toEqual(inventoryNames);
    expect(onColumnLayoutChange).toHaveBeenCalledTimes(2);
    expect(onColumnLayoutChange).toHaveBeenLastCalledWith(expect.objectContaining({ hidden: [] }));
  });

  it('an unhideable column is checked and disabled, and Hide all leaves it', async () => {
    const user = userEvent.setup();
    renderGrid({ columns: unhideableNameColumns, enableColumnHiding: true });
    const popup = await openColumnsPopover(user);
    const nameCheckbox = within(popup).getByRole('checkbox', { name: 'Name' });
    expect(nameCheckbox).toBeChecked();
    expect(nameCheckbox).toHaveAttribute('aria-disabled', 'true');
    expect(within(popup).getByRole('checkbox', { name: 'SKU' })).not.toHaveAttribute(
      'aria-disabled',
      'true',
    );

    await user.click(within(popup).getByRole('button', { name: 'Hide all' }));
    expect(headerNames()).toEqual(['Name']);
    expect(
      await screen.findByRole('dialog', { name: 'Columns, 1 of 4 shown' }),
    ).toBeInTheDocument();
    expect(nameCheckbox).toBeChecked();

    await user.click(nameCheckbox);
    expect(headerNames()).toEqual(['Name']);
  });

  it('Show all brings every column back', async () => {
    const user = userEvent.setup();
    const onColumnLayoutChange = vi.fn();
    render(
      <ColumnHiding
        initialColumnLayout={{ hidden: ['category', 'location'] }}
        onColumnLayoutChange={onColumnLayoutChange}
      />,
    );
    expect(headerNames()).toEqual(['SKU', 'Name', 'Quantity', 'Status', 'Updated']);
    const popup = await openColumnsPopover(user);
    expect(
      within(popup).getByRole('heading', { name: 'Columns, 5 of 7 shown' }),
    ).toBeInTheDocument();

    await user.click(within(popup).getByRole('button', { name: 'Show all' }));
    expect(headerNames()).toEqual(inventoryNames);
    expect(
      within(popup).getByRole('heading', { name: 'Columns, 7 of 7 shown' }),
    ).toBeInTheDocument();
    expect(onColumnLayoutChange).toHaveBeenCalledTimes(1);
    expect(onColumnLayoutChange).toHaveBeenCalledWith(expect.objectContaining({ hidden: [] }));
  });

  it('has no search field below 10 columns', async () => {
    const user = userEvent.setup();
    render(<ColumnHiding />);
    const popup = await openColumnsPopover(user);
    expect(within(popup).queryByRole('searchbox')).not.toBeInTheDocument();
  });

  it('the search shows from 10 columns and filters by name', async () => {
    const user = userEvent.setup();
    render(<ManyColumns />);
    const popup = await openColumnsPopover(user);
    expect(checkboxNames(popup)).toHaveLength(12);
    const search = within(popup).getByRole('searchbox', { name: 'Find a column' });
    expect(within(popup).queryByText('No matching columns')).not.toBeInTheDocument();

    // Case-insensitive, and anywhere in the name: "Category" and "Reorder level" both hold "or".
    await user.type(search, 'OR');
    expect(checkboxNames(popup)).toEqual(['Category', 'Reorder level']);
    // The heading counts every column, not those the search leaves.
    expect(
      within(popup).getByRole('heading', { name: 'Columns, 12 of 12 shown' }),
    ).toBeInTheDocument();

    await user.clear(search);
    await user.type(search, 'zzz');
    expect(within(popup).queryByRole('checkbox')).not.toBeInTheDocument();
    expect(within(popup).getByText('No matching columns')).toBeInTheDocument();

    await user.clear(search);
    expect(checkboxNames(popup)).toHaveLength(12);
    expect(within(popup).queryByText('No matching columns')).not.toBeInTheDocument();
  });

  it('every column hidden shows the message and the list', async () => {
    const user = userEvent.setup();
    const { container } = render(<ColumnHiding />);
    const columnsButton = screen.getByRole('button', { name: 'Columns' });
    await openColumnsPopover(user);
    await user.click(screen.getByRole('button', { name: 'Hide all' }));

    const grid = screen.getByRole('grid');
    expect(within(grid).getByText('All columns are hidden.')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('All columns are hidden.');
    expect(screen.queryAllByRole('columnheader')).toHaveLength(0);
    // The message's cell is a column: the count is never under the columns present.
    expect(grid).toHaveAttribute('aria-colcount', '1');
    expect(within(grid).getByText('All columns are hidden.').closest('td')).toHaveAttribute(
      'aria-colindex',
      '1',
    );

    await user.keyboard('{Escape}');
    await waitFor(() => expect(columnsButton).toHaveFocus());
    // The body's list is the popover's, without its heading.
    expect(checkboxNames(grid)).toEqual(inventoryNames);
    expect(within(grid).queryByRole('heading')).not.toBeInTheDocument();
    expect(await axe(container)).toHaveNoViolations();

    // Tab leaves the toolbar for the list: the grid has no cell to stop at.
    await user.tab();
    expect(document.activeElement).toBe(within(grid).getByRole('checkbox', { name: 'SKU' }));
    await user.keyboard(' ');
    expect(headerNames()).toEqual(['SKU']);
    expect(firstRowTexts()).toEqual(['SKU-1000']);
    expect(grid).toHaveAttribute('aria-colcount', '1');
    expect(screen.getByRole('status')).toBeEmptyDOMElement();
    // The list left with the focus that was in it; the grid's own tab stop takes it.
    expect(document.activeElement).toBe(screen.getByRole('columnheader', { name: 'SKU' }));
  });

  it('hiding the focused column leaves the grid a valid tab stop', async () => {
    const user = userEvent.setup();
    render(<ColumnHiding />);
    const columnsButton = screen.getByRole('button', { name: 'Columns' });
    // The toolbar sits before the grid: the Columns button, then the grid's one tab stop.
    await user.tab();
    expect(document.activeElement).toBe(columnsButton);
    await user.tab();
    expect(document.activeElement).toBe(screen.getByRole('columnheader', { name: 'SKU' }));
    await user.keyboard('{ArrowRight}{ArrowRight}');
    expect(document.activeElement).toBe(screen.getByRole('columnheader', { name: 'Category' }));

    const popup = await openColumnsPopover(user);
    await user.click(within(popup).getByRole('checkbox', { name: 'Category' }));
    await user.keyboard('{Escape}');
    await waitFor(() => expect(columnsButton).toHaveFocus());

    // Back in the grid, the held place is the column that took Category's.
    await user.tab();
    expect(document.activeElement).toBe(screen.getByRole('columnheader', { name: 'Location' }));
    expect(document.activeElement).toHaveAttribute('aria-colindex', '3');
  });

  it('still applies the sort of a hidden column', () => {
    renderGrid({
      initialColumnLayout: { hidden: ['quantity'] },
      initialSorting: [{ id: 'quantity', desc: false }],
    });
    const rows = makeInventoryRows(10);
    const bySkuByQuantity = [...rows]
      .sort((first, second) => first.quantity - second.quantity)
      .map((row) => row.sku);
    // The sort moves rows, or the test would tell nothing.
    expect(bySkuByQuantity).not.toEqual(rows.map((row) => row.sku));

    expect(screen.queryByRole('columnheader', { name: 'Quantity' })).not.toBeInTheDocument();
    const firstCellTexts = screen
      .getAllByRole('row')
      .slice(1)
      .map((row) => within(row).getAllByRole('gridcell')[0]?.textContent);
    expect(firstCellTexts).toEqual(bySkuByQuantity);
  });

  it('has no axe violations with the popover open', async () => {
    const user = userEvent.setup();
    render(<ColumnHiding />);
    await openColumnsPopover(user);
    expect(await axeDocument()).toHaveNoViolations();
  });
});
