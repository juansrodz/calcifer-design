import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { installElementSize } from '../../../test/elementSize';
import { createDataGridColumnHelper } from './columns';
import { DataGrid } from './DataGrid';

interface ItemRow {
  id: string;
  name: string;
  quantity: number;
  category: string;
}

function makeItems(count: number): ItemRow[] {
  return Array.from({ length: count }, (_unused, index) => ({
    id: `item-${index + 1}`,
    name: `Item ${index + 1}`,
    quantity: (index + 1) * 10,
    category: index % 2 === 0 ? 'Tools' : 'Parts',
  }));
}

const columnHelper = createDataGridColumnHelper<ItemRow>();

const itemColumns = columnHelper.columns([
  columnHelper.accessor('name', { header: 'Name', filter: { type: 'text' } }),
  columnHelper.accessor('quantity', { header: 'Quantity' }),
  columnHelper.accessor('category', { header: 'Category' }),
]);

type GridProps = React.ComponentProps<typeof DataGrid<ItemRow>>;

function renderGrid(overrides: Partial<GridProps> = {}) {
  return render(
    <DataGrid<ItemRow>
      gridId="row-drag-grid"
      heading="Items"
      rows={makeItems(10)}
      columns={itemColumns}
      getRowId={(row) => row.id}
      {...overrides}
    />,
  );
}

/** Selection and expansion on, with the grip column: the checkbox, expand and grip columns. */
const allLeadingColumns: Partial<GridProps> = {
  selectionMode: 'multiple',
  renderExpandedRow: (row) => <p>Details of {row.name}</p>,
  onRowDrop: () => {},
};

function rowNamed(name: string): HTMLElement {
  const row = screen.getByRole('gridcell', { name }).closest('tr');
  if (!row) throw new Error(`${name} is not rendered`);
  return row;
}

function cellIn(row: HTMLElement, ariaColIndex: number): HTMLElement {
  const cell = row.querySelector<HTMLElement>(`:scope > [aria-colindex="${ariaColIndex}"]`);
  if (!cell) throw new Error(`no cell at column ${ariaColIndex}`);
  return cell;
}

/** The body cell at an `aria-rowindex` and `aria-colindex`, both counted from 1. */
function cellAt(ariaRowIndex: number, ariaColIndex: number): HTMLElement {
  const row = screen
    .getAllByRole('row')
    .find((candidate) => candidate.getAttribute('aria-rowindex') === String(ariaRowIndex));
  if (!row) throw new Error(`row ${ariaRowIndex} is not rendered`);
  return cellIn(row, ariaColIndex);
}

function grip(name: string): HTMLElement {
  return screen.getByRole('button', { name: `Move ${name}` });
}

/** Focuses the grid's one tab stop, which is its first header cell. */
function focusGrid() {
  const tabStop = screen.getByRole('grid').querySelector<HTMLElement>('[tabindex="0"]');
  if (tabStop === null) throw new Error('the grid has no tab stop');
  tabStop.focus();
}

/** Moves focus from the first header cell to the grip cell of the first body row. */
async function arrowToFirstGripCell(user: ReturnType<typeof userEvent.setup>) {
  focusGrid();
  await user.keyboard('{ArrowDown}{ArrowRight}{ArrowRight}');
  expect(cellAt(2, 3)).toHaveFocus();
}

let restoreElementSize: () => void;

beforeEach(() => {
  restoreElementSize = installElementSize({ viewportHeight: 600, rowHeight: 40 });
});

afterEach(() => {
  restoreElementSize();
});

describe('the grip column', () => {
  it('is absent without onRowDrop', () => {
    renderGrid({ selectionMode: 'multiple', renderExpandedRow: (row) => <p>{row.name}</p> });
    // The checkbox, expand and three columns of the app's own.
    expect(screen.getByRole('grid')).toHaveAttribute('aria-colcount', '5');
    expect(screen.getByRole('grid')).not.toHaveAttribute('data-drag-column');
    expect(screen.queryByRole('columnheader', { name: 'Move' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Move Item/ })).not.toBeInTheDocument();
    expect(cellIn(rowNamed('Item 1'), 3)).toHaveTextContent('Item 1');
  });

  it('adds one column after the checkbox and expand columns', () => {
    renderGrid(allLeadingColumns);
    const grid = screen.getByRole('grid');
    expect(grid).toHaveAttribute('aria-colcount', '6');
    expect(grid).toHaveAttribute('data-drag-column');

    const row = rowNamed('Item 1');
    expect(cellIn(row, 1)).toContainElement(
      screen.getByRole('checkbox', { name: 'Select Item 1' }),
    );
    expect(cellIn(row, 2)).toContainElement(
      screen.getByRole('button', { name: 'Show details for Item 1' }),
    );
    expect(cellIn(row, 3)).toContainElement(grip('Item 1'));
    expect(cellIn(row, 4)).toHaveTextContent('Item 1');
    expect(cellIn(row, 5)).toHaveTextContent('10');

    expect(screen.getByRole('columnheader', { name: 'Move' })).toHaveAttribute(
      'aria-colindex',
      '3',
    );
    const grips = screen.getAllByRole('button', { name: /^Move Item/ });
    expect(grips).toHaveLength(10);
    for (const gripButton of grips) {
      const cell = gripButton.closest('td');
      expect(cell).toHaveAttribute('aria-colindex', '3');
      // A grip is out of the tab order until its cell is entered.
      expect(gripButton).toHaveAttribute('tabindex', '-1');
    }
  });

  it('is the first column when nothing else leads', () => {
    renderGrid({ onRowDrop: () => {} });
    expect(screen.getByRole('grid')).toHaveAttribute('aria-colcount', '4');
    expect(screen.getByRole('columnheader', { name: 'Move' })).toHaveAttribute(
      'aria-colindex',
      '1',
    );
    expect(cellIn(rowNamed('Item 1'), 1)).toContainElement(grip('Item 1'));
    expect(cellIn(rowNamed('Item 1'), 2)).toHaveTextContent('Item 1');
  });

  it('names the header and the grips from labels', () => {
    renderGrid({
      onRowDrop: () => {},
      labels: { moveRowsColumn: 'Reorder', moveRow: (rowLabel) => `Drag ${rowLabel}` },
    });
    expect(screen.getByRole('columnheader', { name: 'Reorder' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Drag Item 1' })).toBeInTheDocument();
  });

  it('keeps the row actions column last', () => {
    renderGrid({
      onRowDrop: () => {},
      renderRowActions: (row) => <button type="button">Edit {row.name}</button>,
    });
    expect(screen.getByRole('grid')).toHaveAttribute('aria-colcount', '5');
    expect(screen.getByRole('columnheader', { name: 'Actions' })).toHaveAttribute(
      'aria-colindex',
      '5',
    );
    expect(cellIn(rowNamed('Item 1'), 5)).toContainElement(
      screen.getByRole('button', { name: 'Edit Item 1' }),
    );
  });
});

describe('the grip cell', () => {
  it('Enter moves focus to the grip and Escape returns to the cell', async () => {
    const user = userEvent.setup();
    renderGrid(allLeadingColumns);
    await arrowToFirstGripCell(user);

    await user.keyboard('{Enter}');
    expect(grip('Item 1')).toHaveFocus();
    expect(grip('Item 1')).toHaveAttribute('tabindex', '0');

    await user.keyboard('{Escape}');
    expect(cellAt(2, 3)).toHaveFocus();
    expect(grip('Item 1')).toHaveAttribute('tabindex', '-1');
  });

  it('F2 moves focus to the grip and Escape returns to the cell', async () => {
    const user = userEvent.setup();
    renderGrid(allLeadingColumns);
    await arrowToFirstGripCell(user);

    await user.keyboard('{F2}');
    expect(grip('Item 1')).toHaveFocus();

    await user.keyboard('{Escape}');
    expect(cellAt(2, 3)).toHaveFocus();
  });

  it('is not a click on the row', async () => {
    const user = userEvent.setup();
    const onRowClick = vi.fn();
    renderGrid({ ...allLeadingColumns, onRowClick, highlightOnClick: true });

    await user.click(cellIn(rowNamed('Item 2'), 3));
    expect(onRowClick).not.toHaveBeenCalled();
    expect(rowNamed('Item 2')).not.toHaveAttribute('data-highlighted');

    // The cells of the app's own columns are.
    await user.click(cellIn(rowNamed('Item 2'), 4));
    expect(onRowClick).toHaveBeenCalledTimes(1);
    expect(rowNamed('Item 2')).toHaveAttribute('data-highlighted');
  });

  it('is not a click on the row when the grip itself is pressed', async () => {
    const user = userEvent.setup();
    const onRowClick = vi.fn();
    renderGrid({ onRowDrop: () => {}, onRowClick });

    await user.click(grip('Item 2'));
    expect(onRowClick).not.toHaveBeenCalled();
  });
});

describe('the rows that span the columns', () => {
  it('the filter strip has a cell for the grip column', async () => {
    const user = userEvent.setup();
    renderGrid({
      ...allLeadingColumns,
      renderRowActions: (row) => <button type="button">Edit {row.name}</button>,
    });
    await user.click(screen.getByRole('button', { name: 'Filters' }));

    const strip = document.querySelector<HTMLElement>('thead tr[aria-rowindex="2"]');
    if (strip === null) throw new Error('the filter strip is not rendered');
    const stripCells = within(strip).getAllByRole('gridcell');
    // The checkbox, expand and grip columns, the three columns, then the row actions column.
    expect(stripCells.map((cell) => cell.getAttribute('aria-colindex'))).toEqual([
      '1',
      '2',
      '3',
      '4',
      '5',
      '6',
      '7',
    ]);
    expect(screen.getByRole('grid')).toHaveAttribute('aria-colcount', '7');
    for (const leadingCell of stripCells.slice(0, 3)) expect(leadingCell).toBeEmptyDOMElement();
    expect(stripCells[3]).toContainElement(
      screen.getByRole('searchbox', { name: 'Filter by Name' }),
    );
  });

  it('the empty and loading states span every column', () => {
    const { rerender } = renderGrid({ ...allLeadingColumns, rows: [] });
    const emptyCell = screen.getByRole('grid').querySelector('tbody td');
    expect(emptyCell).toHaveAttribute('colspan', '6');

    rerender(
      <DataGrid<ItemRow>
        gridId="row-drag-grid"
        heading="Items"
        rows={[]}
        columns={itemColumns}
        getRowId={(row) => row.id}
        {...allLeadingColumns}
        loading
      />,
    );
    expect(screen.getByRole('grid').querySelector('tbody td')).toHaveAttribute('colspan', '6');
  });

  it('the all-hidden state keeps the grip column', () => {
    renderGrid({
      onRowDrop: () => {},
      initialColumnLayout: { hidden: ['name', 'quantity', 'category'] },
    });
    const grid = screen.getByRole('grid');
    expect(grid).toHaveAttribute('aria-colcount', '1');
    expect(screen.getAllByRole('columnheader')).toHaveLength(1);
    expect(screen.getByRole('columnheader', { name: 'Move' })).toBeInTheDocument();
    expect(grid.querySelector('tbody td')).toHaveAttribute('colspan', '1');
  });

  it('an expanded row detail spans the grip column too', () => {
    renderGrid({ ...allLeadingColumns, defaultExpandedRowIds: ['item-1'] });
    const detailCell = screen.getByText('Details of Item 1').closest('td');
    expect(detailCell).toHaveAttribute('colspan', '6');
  });

  it('the load error row spans every column', () => {
    renderGrid({
      onRowDrop: () => {},
      mode: 'server',
      hasMore: true,
      loadError: 'Could not load rows',
    });
    expect(screen.getByText('Could not load rows').closest('td')).toHaveAttribute('colspan', '4');
  });
});
