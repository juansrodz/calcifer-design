import { composeStories } from '@storybook/react';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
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
    expect(grid).toHaveAttribute('aria-colcount', '0');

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
