import { composeStories } from '@storybook/react';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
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

const { Basic } = composeStories(stories);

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
    const stripCells = screen.getAllByRole('row')[1]?.querySelectorAll<HTMLElement>('td');
    expect(stripCells).toHaveLength(8);
    // The checkbox column's cell first, then Name's, which holds the first filter, under Name.
    expect(stripCells?.[1]).toContainElement(firstFilter);
    expect(stripCells?.[1]).toHaveAttribute('aria-colindex', '2');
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
    const stripCells = screen.getAllByRole('row')[1]?.querySelectorAll('td');
    expect(stripCells).toHaveLength(6);
    expect(ariaColIndexesOf([...(stripCells ?? [])])).toEqual(['1', '2', '3', '4', '5', '6']);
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
