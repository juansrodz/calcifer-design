import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { axe } from '../../../test/axe';
import { installElementSize } from '../../../test/elementSize';
import {
  dragOverlay,
  findDragLiveRegion,
  installDragLabelRects,
  installRowRects,
} from '../../../test/rowDragRects';
import { createDataGridColumnHelper } from './columns';
import { DataGrid } from './DataGrid';
import { makeFileRows, type FileRow } from './fixtures';
import { pinnedEntryIndexesOf, type GridEntry } from './useGridEntries';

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

/** The live region recorders a test starts, disconnected after it. */
const observers: MutationObserver[] = [];

let restoreElementSize: () => void;

beforeEach(() => {
  restoreElementSize = installElementSize({ viewportHeight: 600, rowHeight: 40 });
});

afterEach(() => {
  for (const observer of observers.splice(0)) observer.disconnect();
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

const fileColumnHelper = createDataGridColumnHelper<FileRow>();

const fileColumns = fileColumnHelper.columns([
  fileColumnHelper.accessor('name', { header: 'Name' }),
  fileColumnHelper.accessor('kind', { header: 'Kind' }),
]);

type FileGridProps = React.ComponentProps<typeof DataGrid<FileRow>>;

/** Folder 1, Document 2.pdf, Document 3.pdf, Document 4.pdf, Folder 5, Document 6.pdf and on. */
const fileRows = makeFileRows(10);

function renderFileGrid(overrides: Partial<FileGridProps> = {}) {
  return render(
    <DataGrid<FileRow>
      gridId="file-drag-grid"
      heading="Files"
      rows={fileRows}
      columns={fileColumns}
      getRowId={(row) => row.id}
      {...overrides}
    />,
  );
}

const moveRowInstructions =
  'To drop rows onto another row, press Space to pick them up, use the up and down arrow keys to choose a row, then press Space to drop them or Escape to cancel.';

/** Every text the live region takes, in order, from now on. */
function recordAnnouncements(region: HTMLElement): string[] {
  const announcements: string[] = [];
  const observer = new MutationObserver(() => {
    const text = region.textContent ?? '';
    if (text !== '' && announcements.at(-1) !== text) announcements.push(text);
  });
  observer.observe(region, { childList: true, subtree: true, characterData: true });
  observers.push(observer);
  return announcements;
}

/** Focuses a row's grip cell and enters it with Enter, which lands on the grip. */
async function enterGrip(user: ReturnType<typeof userEvent.setup>, rowName: string) {
  const gripCell = grip(rowName).closest('td');
  if (gripCell === null) throw new Error(`${rowName} has no grip cell`);
  act(() => gripCell.focus());
  await user.keyboard('{Enter}');
  expect(grip(rowName)).toHaveFocus();
}

function draggedRowNames(): string[] {
  return [...document.querySelectorAll('tbody tr[data-dragged]')].map(
    (row) => row.querySelector('[aria-colindex]:not([data-toggle-cell])')?.textContent ?? '',
  );
}

function dropTargetNames(): string[] {
  return [...document.querySelectorAll('tbody tr[data-drop-target]')].map(
    (row) => row.querySelector('[aria-colindex]:not([data-toggle-cell])')?.textContent ?? '',
  );
}

/** How far the overlay has moved down from where the drag started. */
function overlayOffset(): number {
  const transform = dragOverlay()?.style.transform ?? '';
  const offset = /translate3d\([-\d.]+px, ([-\d.]+)px/.exec(transform)?.[1];
  if (offset === undefined) throw new Error(`no overlay translation in "${transform}"`);
  return Number(offset);
}

describe('dragging rows onto rows', () => {
  let restoreLabelRects: () => void;
  let restoreRowRects: () => void;

  beforeEach(() => {
    restoreLabelRects = installDragLabelRects();
    restoreRowRects = installRowRects();
  });

  afterEach(() => {
    restoreRowRects();
    restoreLabelRects();
  });

  it("each arrow key centres the drag on the next row's centre", async () => {
    const user = userEvent.setup();
    renderFileGrid({ onRowDrop: () => {} });
    await findDragLiveRegion();

    // Document 4.pdf is entry 3: its row spans 160 to 200, so its centre is at 180.
    await enterGrip(user, 'Document 4.pdf');
    await user.keyboard(' ');
    expect(dragOverlay()).toHaveStyle({ top: '160px', height: '40px' });

    // Folder 5's centre is at 220: the label's top goes to 208, 48px down from 160.
    await user.keyboard('{ArrowDown}');
    expect(overlayOffset()).toBe(48);
    expect(dropTargetNames()).toEqual(['Folder 5']);

    await user.keyboard('{ArrowDown}');
    expect(overlayOffset()).toBe(88);
    expect(dropTargetNames()).toEqual(['Document 6.pdf']);

    await user.keyboard('{ArrowUp}');
    expect(overlayOffset()).toBe(48);
    expect(dropTargetNames()).toEqual(['Folder 5']);
    await user.keyboard('{Escape}');
  });

  it('while dragging, an arrow key pressed before dnd-kit listens does not scroll the body', () => {
    renderFileGrid({ onRowDrop: () => {} });
    const fileGrip = grip('Document 4.pdf');
    const gripCell = fileGrip.closest('td');
    if (gripCell === null) throw new Error('no grip cell');
    act(() => gripCell.focus());
    fireEvent.keyDown(gripCell, { key: 'Enter', code: 'Enter' });
    expect(fileGrip).toHaveFocus();

    // Before the pick-up the arrow keys are left to the page.
    expect(fireEvent.keyDown(fileGrip, { key: 'ArrowDown', code: 'ArrowDown' })).toBe(true);
    fireEvent.keyDown(fileGrip, { key: ' ', code: 'Space' });
    expect(draggedRowNames()).toEqual(['Document 4.pdf']);
    // dnd-kit starts listening on the document a task later; the grip claims the key until then.
    expect(fireEvent.keyDown(fileGrip, { key: 'ArrowDown', code: 'ArrowDown' })).toBe(false);
    expect(fireEvent.keyDown(fileGrip, { key: 'ArrowUp', code: 'ArrowUp' })).toBe(false);
    fireEvent.keyDown(document, { key: 'Escape', code: 'Escape' });
  });

  it('the grip is a native button described by the instructions', async () => {
    renderFileGrid({ onRowDrop: () => {} });
    const fileGrip = grip('Document 4.pdf');
    await waitFor(() => expect(fileGrip).toHaveAccessibleDescription(moveRowInstructions));
    expect(fileGrip.tagName).toBe('BUTTON');
    expect(fileGrip).toHaveAttribute('tabindex', '-1');
    expect(fileGrip).not.toHaveAttribute('aria-roledescription');
    expect(fileGrip).not.toHaveAttribute('role');
  });

  it('Space, ArrowDown, Space drops a row onto the next one and announces each step', async () => {
    const user = userEvent.setup();
    const onRowDrop = vi.fn();
    renderFileGrid({ onRowDrop });
    const announcements = recordAnnouncements(await findDragLiveRegion());

    await enterGrip(user, 'Document 4.pdf');
    await user.keyboard(' ');
    expect(draggedRowNames()).toEqual(['Document 4.pdf']);
    // The row a drag starts over is its own, which is no target.
    expect(dropTargetNames()).toEqual([]);

    await user.keyboard('{ArrowDown}');
    expect(dropTargetNames()).toEqual(['Folder 5']);
    expect(draggedRowNames()).toEqual(['Document 4.pdf']);

    await user.keyboard(' ');
    expect(onRowDrop).toHaveBeenCalledTimes(1);
    expect(onRowDrop).toHaveBeenCalledWith(fileRows[4], [fileRows[3]]);
    expect(announcements).toEqual([
      'Picked up Document 4.pdf.',
      'Over Folder 5.',
      'Dropped Document 4.pdf on Folder 5.',
    ]);
    expect(draggedRowNames()).toEqual([]);
    expect(dropTargetNames()).toEqual([]);
    expect(grip('Document 4.pdf')).toHaveFocus();
  });

  it('a selected row carries every selected row, in the order shown, and the selection stays', async () => {
    const user = userEvent.setup();
    const onRowDrop = vi.fn();
    const onSelectedRowIdsChange = vi.fn();
    const items = makeItems(200);
    renderGrid({
      rows: items,
      selectionMode: 'multiple',
      defaultSelectedRowIds: ['item-150', 'item-2'],
      onSelectedRowIdsChange,
      onRowDrop,
    });
    const announcements = recordAnnouncements(await findDragLiveRegion());
    // Row 150 is far below the view, so it is not rendered.
    expect(screen.queryByRole('gridcell', { name: 'Item 150' })).not.toBeInTheDocument();

    await enterGrip(user, 'Item 2');
    await user.keyboard(' ');
    await user.keyboard('{ArrowDown}{ArrowDown}{ArrowDown}');
    expect(dropTargetNames()).toEqual(['Item 5']);
    await user.keyboard(' ');

    expect(onRowDrop).toHaveBeenCalledTimes(1);
    expect(onRowDrop).toHaveBeenCalledWith(items[4], [items[1], items[149]]);
    expect(announcements[0]).toBe('Picked up 2 rows.');
    expect(announcements.at(-1)).toBe('Dropped 2 rows on Item 5.');
    // Space on the grip picks up and drops; it toggles no row.
    expect(onSelectedRowIdsChange).not.toHaveBeenCalled();
    expect(screen.getByRole('checkbox', { name: 'Select Item 2' })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: 'Select Item 5' })).not.toBeChecked();
  });

  it('a row that refuses the rows is announced, shows no outline and takes no drop', async () => {
    const user = userEvent.setup();
    const onRowDrop = vi.fn();
    const canDropOnRow = vi.fn<(target: FileRow, dragged: FileRow[]) => boolean>(
      (target) => target.kind === 'folder',
    );
    renderFileGrid({ onRowDrop, canDropOnRow });
    const announcements = recordAnnouncements(await findDragLiveRegion());

    await enterGrip(user, 'Document 2.pdf');
    await user.keyboard(' ');
    await user.keyboard('{ArrowDown}');
    expect(announcements.at(-1)).toBe('Cannot drop on Document 3.pdf.');
    expect(dropTargetNames()).toEqual([]);

    await user.keyboard(' ');
    expect(onRowDrop).not.toHaveBeenCalled();
    expect(announcements.at(-1)).toBe('Cancelled moving Document 2.pdf.');

    expect(canDropOnRow).toHaveBeenCalled();
    for (const [target, dragged] of canDropOnRow.mock.calls) {
      expect(target).toBe(fileRows[2]);
      expect(dragged).toEqual([fileRows[1]]);
    }
  });

  it('never asks canDropOnRow about a dragged row', async () => {
    const user = userEvent.setup();
    const canDropOnRow = vi.fn<(target: ItemRow, dragged: ItemRow[]) => boolean>(() => true);
    const items = makeItems(10);
    renderGrid({
      rows: items,
      selectionMode: 'multiple',
      defaultSelectedRowIds: ['item-2', 'item-3'],
      onRowDrop: () => {},
      canDropOnRow,
    });
    const announcements = recordAnnouncements(await findDragLiveRegion());

    await enterGrip(user, 'Item 2');
    await user.keyboard(' ');
    // Over Item 3, a dragged row, then Item 4.
    await user.keyboard('{ArrowDown}');
    expect(announcements.at(-1)).toBe('Cannot drop on Item 3.');
    expect(dropTargetNames()).toEqual([]);
    await user.keyboard('{ArrowDown}');
    expect(dropTargetNames()).toEqual(['Item 4']);
    await user.keyboard('{Escape}');

    expect(canDropOnRow).toHaveBeenCalled();
    for (const [target] of canDropOnRow.mock.calls) {
      expect(['item-2', 'item-3']).not.toContain(target.id);
    }
  });

  describe('the floating label', () => {
    let restoreGripRects: () => void;

    /** Puts every grip at `left`, 24px wide, as a pinned grip column would be once scrolled. */
    function placeGrips(left: number) {
      const buttonPrototype = HTMLButtonElement.prototype;
      const measureOther = buttonPrototype.getBoundingClientRect;
      buttonPrototype.getBoundingClientRect = function getBoundingClientRect(
        this: HTMLButtonElement,
      ) {
        if (!this.classList.contains('dragGrip')) return measureOther.call(this);
        // eslint-disable-next-line id-length -- DOMRect names its coordinates "x" and "y"
        return DOMRect.fromRect({ x: left, y: 0, width: 24, height: 24 });
      };
      restoreGripRects = () => {
        buttonPrototype.getBoundingClientRect = measureOther;
      };
    }

    /** How far the overlay has moved sideways from the grabbed row's start. */
    function overlaySideways(): number {
      const transform = dragOverlay()?.style.transform ?? '';
      const offset = /translate3d\(([-\d.]+)px/.exec(transform)?.[1];
      if (offset === undefined) throw new Error(`no overlay translation in "${transform}"`);
      return Number(offset);
    }

    afterEach(() => {
      restoreGripRects();
    });

    it("starts at the grip, not at the row's start, which can be scrolled out of view", async () => {
      placeGrips(120);
      const user = userEvent.setup();
      renderFileGrid({ onRowDrop: () => {} });
      await findDragLiveRegion();

      await enterGrip(user, 'Document 4.pdf');
      await user.keyboard(' ');
      // The row starts at 0 and the grip at 120: the label moves 120px along, and stays there.
      expect(overlaySideways()).toBe(120);
      await user.keyboard('{ArrowDown}');
      expect(overlaySideways()).toBe(120);
      expect(dragOverlay()).toHaveStyle({ direction: 'ltr' });
      await user.keyboard('{Escape}');
    });

    it('shows how many rows it carries through the draggedCount label', async () => {
      placeGrips(0);
      const user = userEvent.setup();
      renderFileGrid({
        onRowDrop: () => {},
        selectionMode: 'multiple',
        defaultSelectedRowIds: ['entry-2', 'entry-3'],
        labels: { draggedCount: (count) => `${count} st` },
      });
      await findDragLiveRegion();

      await enterGrip(user, 'Document 2.pdf');
      await user.keyboard(' ');
      expect(dragOverlay()).toHaveTextContent('Document 2.pdf2 st');
      await user.keyboard('{Escape}');
    });

    it("ends at the grip's right edge in a right-to-left page", async () => {
      const stylesheet = document.createElement('style');
      stylesheet.textContent = 'html { direction: rtl; }';
      document.head.append(stylesheet);
      try {
        placeGrips(676);
        const user = userEvent.setup();
        renderFileGrid({ onRowDrop: () => {} });
        await findDragLiveRegion();

        await enterGrip(user, 'Document 4.pdf');
        await user.keyboard(' ');
        // The row ends at 800 and the grip at 700: the label's end moves 100px back.
        expect(overlaySideways()).toBe(-100);
        expect(dragOverlay()).toHaveStyle({ direction: 'rtl' });
        await user.keyboard('{Escape}');
      } finally {
        stylesheet.remove();
      }
    });
  });

  it('Escape cancels the drag and keeps focus on the grip', async () => {
    const user = userEvent.setup();
    const onRowDrop = vi.fn();
    renderFileGrid({ onRowDrop });
    const announcements = recordAnnouncements(await findDragLiveRegion());

    await enterGrip(user, 'Document 4.pdf');
    await user.keyboard(' ');
    await user.keyboard('{ArrowDown}');
    await user.keyboard('{Escape}');

    expect(onRowDrop).not.toHaveBeenCalled();
    expect(announcements.at(-1)).toBe('Cancelled moving Document 4.pdf.');
    // The grid did not take the Escape as leaving the cell.
    expect(grip('Document 4.pdf')).toHaveFocus();
    expect(draggedRowNames()).toEqual([]);
    expect(dropTargetNames()).toEqual([]);
  });

  it('Tab cancels the drag over a row that takes it, as Escape does', async () => {
    const user = userEvent.setup();
    const onRowDrop = vi.fn();
    renderFileGrid({ onRowDrop });
    const announcements = recordAnnouncements(await findDragLiveRegion());

    await enterGrip(user, 'Document 4.pdf');
    await user.keyboard(' ');
    await user.keyboard('{ArrowDown}');
    expect(dropTargetNames()).toEqual(['Folder 5']);
    await user.keyboard('{Tab}');

    expect(onRowDrop).not.toHaveBeenCalled();
    expect(announcements.at(-1)).toBe('Cancelled moving Document 4.pdf.');
    expect(draggedRowNames()).toEqual([]);
    expect(grip('Document 4.pdf')).toHaveFocus();
  });

  describe('rows the app replaces mid-drag', () => {
    function rerenderedGrid(rows: FileRow[], onRowDrop: FileGridProps['onRowDrop']) {
      return (
        <DataGrid<FileRow>
          gridId="file-drag-grid"
          heading="Files"
          rows={rows}
          columns={fileColumns}
          getRowId={(row) => row.id}
          onRowDrop={onRowDrop}
        />
      );
    }

    it('drop nothing once the grabbed row is gone', async () => {
      const user = userEvent.setup();
      const onRowDrop = vi.fn();
      const { rerender } = renderFileGrid({ onRowDrop });
      const announcements = recordAnnouncements(await findDragLiveRegion());

      await enterGrip(user, 'Document 6.pdf');
      await user.keyboard(' ');
      await user.keyboard('{ArrowUp}');
      expect(dropTargetNames()).toEqual(['Folder 5']);
      rerender(
        rerenderedGrid(
          fileRows.filter((row) => row.id !== 'entry-6'),
          onRowDrop,
        ),
      );
      await user.keyboard(' ');

      expect(onRowDrop).not.toHaveBeenCalled();
      expect(announcements.at(-1)).toBe('Cancelled moving Document 6.pdf.');
    });

    it('hand over the rows as they are at the drop', async () => {
      const user = userEvent.setup();
      const onRowDrop = vi.fn();
      const { rerender } = renderFileGrid({ onRowDrop });
      await findDragLiveRegion();

      await enterGrip(user, 'Document 4.pdf');
      await user.keyboard(' ');
      await user.keyboard('{ArrowDown}');
      const refetched = fileRows.map((row) => ({ ...row }));
      rerender(rerenderedGrid(refetched, onRowDrop));
      await user.keyboard(' ');

      expect(onRowDrop).toHaveBeenCalledTimes(1);
      const [target, dragged] = onRowDrop.mock.calls[0] as [FileRow, FileRow[]];
      expect(target).toBe(refetched[4]);
      expect(dragged).toHaveLength(1);
      expect(dragged[0]).toBe(refetched[3]);
    });
  });

  it('a drop the app answers by removing the dragged row leaves focus in the grid', async () => {
    const user = userEvent.setup();
    const consoleError = vi.spyOn(console, 'error');
    function RemovingGrid() {
      const [rows, setRows] = useState(fileRows);
      return (
        <DataGrid<FileRow>
          gridId="removing-grid"
          heading="Files"
          rows={rows}
          columns={fileColumns}
          getRowId={(row) => row.id}
          onRowDrop={(_target, dragged) =>
            setRows((current) => current.filter((row) => !dragged.includes(row)))
          }
        />
      );
    }
    render(<RemovingGrid />);
    const announcements = recordAnnouncements(await findDragLiveRegion());

    await enterGrip(user, 'Document 4.pdf');
    await user.keyboard(' ');
    await user.keyboard('{ArrowDown}');
    await user.keyboard(' ');
    await act(() => new Promise((resolve) => requestAnimationFrame(resolve)));

    expect(screen.queryByRole('gridcell', { name: 'Document 4.pdf' })).not.toBeInTheDocument();
    expect(announcements.at(-1)).toBe('Dropped Document 4.pdf on Folder 5.');
    const focused = document.activeElement;
    expect(focused?.getAttribute('role')).toBe('gridcell');
    expect(screen.getByRole('grid')).toContainElement(focused as HTMLElement);
    expect(consoleError).not.toHaveBeenCalled();
    consoleError.mockRestore();
  });

  it('passes axe', async () => {
    const { container } = renderGrid(allLeadingColumns);
    await findDragLiveRegion();
    expect(await axe(container)).toHaveNoViolations();
  });
});

describe('the pinned entries', () => {
  const entries: GridEntry<{ id: string }>[] = [
    { kind: 'row', row: { id: 'first' }, rowIndex: 0 },
    { kind: 'detail', row: { id: 'first' }, rowIndex: 0 },
    { kind: 'row', row: { id: 'second' }, rowIndex: 1 },
    { kind: 'row', row: { id: 'third' }, rowIndex: 2 },
  ];

  it('hold the focused entry', () => {
    expect(pinnedEntryIndexesOf(1, null, entries)).toEqual(new Set([1]));
    expect(pinnedEntryIndexesOf(-1, null, entries)).toEqual(new Set());
  });

  it("hold the dragged row's entry alongside the focused one", () => {
    expect(pinnedEntryIndexesOf(0, 'third', entries)).toEqual(new Set([0, 3]));
    expect(pinnedEntryIndexesOf(-1, 'second', entries)).toEqual(new Set([2]));
    // Not a detail panel's entry: the row's own.
    expect(pinnedEntryIndexesOf(-1, 'first', entries)).toEqual(new Set([0]));
    // A row no longer shown pins nothing.
    expect(pinnedEntryIndexesOf(-1, 'gone', entries)).toEqual(new Set());
  });
});
