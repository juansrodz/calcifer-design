import { composeStories } from '@storybook/react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { axe } from '../../../test/axe';
import { installElementSize } from '../../../test/elementSize';
import { createDataGridColumnHelper } from './columns';
import { DataGrid } from './DataGrid';
import * as stories from './DataGrid.stories';
import { makeInventoryRows, type InventoryRow } from './fixtures';
import type { DataGridColumnLayout } from './types';

const { ResizableColumns } = composeStories(stories);

type GridProps = React.ComponentProps<typeof DataGrid<InventoryRow>>;

const columnHelper = createDataGridColumnHelper<InventoryRow>();

// SKU has a size of its own; Name sizes to its content.
const resizableColumns = columnHelper.columns([
  columnHelper.accessor('sku', { header: 'SKU', size: 180 }),
  columnHelper.accessor('name', { header: 'Name' }),
  columnHelper.accessor('category', { header: 'Category' }),
]);

function renderGrid(overrides: Partial<GridProps> = {}) {
  return render(
    <DataGrid<InventoryRow>
      gridId="resize-grid"
      heading="Inventory"
      rows={makeInventoryRows(10)}
      columns={resizableColumns}
      getRowId={(row) => row.id}
      enableColumnResizing
      {...overrides}
    />,
  );
}

function separatorOf(columnName: string): HTMLElement {
  return screen.getByRole('separator', { name: `Resize ${columnName}` });
}

function headerOf(columnName: string): HTMLElement {
  return screen.getByRole('columnheader', { name: columnName });
}

/** The layout the grid reported last. */
function lastReportedLayout(onColumnLayoutChange: ReturnType<typeof vi.fn>): DataGridColumnLayout {
  const lastCall = onColumnLayoutChange.mock.calls.at(-1);
  if (!lastCall) throw new Error('the layout was never reported');
  return lastCall[0] as DataGridColumnLayout;
}

/** The width a header cell reports it has been laid out at, which jsdom cannot measure itself. */
function stubRenderedWidth(element: HTMLElement, width: number) {
  element.getBoundingClientRect = () => ({ width, height: 0 }) as DOMRect;
}

/**
 * Lays the headers out at the widths given by name, as a browser would. Read when a handle
 * measures, so a width changed in `widths` is the width the column then has. Call it before
 * rendering to have the grid's first render see it.
 */
function stubHeaderWidths(widths: Record<string, number>) {
  HTMLTableCellElement.prototype.getBoundingClientRect = function getBoundingClientRect(
    this: HTMLElement,
  ) {
    return { width: widths[this.textContent ?? ''] ?? 0, height: 0 } as DOMRect;
  };
}

/** Move into the controls of the named header, as a keyboard user does: focus it, press F2. */
async function enterHeader(user: ReturnType<typeof userEvent.setup>, columnName: string) {
  act(() => headerOf(columnName).focus());
  await user.keyboard('{F2}');
  expect(document.activeElement).toBe(separatorOf(columnName));
}

let restoreElementSize: () => void;
const setPointerCapture = vi.fn();

beforeEach(() => {
  restoreElementSize = installElementSize({ viewportHeight: 400, rowHeight: 40 });
  // jsdom has no pointer capture; a handle holds the pointer in a browser.
  HTMLElement.prototype.setPointerCapture = setPointerCapture;
});

afterEach(() => {
  restoreElementSize();
  setPointerCapture.mockClear();
  delete (HTMLElement.prototype as Partial<HTMLElement>).setPointerCapture;
  delete (HTMLTableCellElement.prototype as Partial<HTMLTableCellElement>).getBoundingClientRect;
});

describe('column resizing', () => {
  it('shows no handle without enableColumnResizing', () => {
    renderGrid({ enableColumnResizing: false });
    expect(screen.queryByRole('separator')).not.toBeInTheDocument();
  });

  it('the handle is a named separator with its width', () => {
    renderGrid();
    const separator = separatorOf('SKU');
    expect(separator).toHaveAttribute('aria-valuenow', '180');
    expect(separator).toHaveAttribute('aria-valuemin', '60');
    expect(separator).toHaveAttribute('aria-valuemax', '960');
    expect(separator).toHaveAttribute('aria-valuetext', '180 pixels');
    expect(separator).toHaveAttribute('aria-orientation', 'vertical');
    // One handle for each column, each in its own header.
    expect(screen.getAllByRole('separator')).toHaveLength(3);
    expect(headerOf('SKU')).toContainElement(separator);
    // A header's name is its text: the handle's name is not part of it.
    expect(headerOf('SKU')).toHaveAccessibleName('SKU');
  });

  it("holds the handle's value to the column's own bounds", () => {
    renderGrid({
      columns: columnHelper.columns([
        columnHelper.accessor('sku', { header: 'SKU', size: 200, minSize: 100, maxSize: 300 }),
        columnHelper.accessor('name', { header: 'Name', size: 40 }),
      ]),
    });
    const skuSeparator = separatorOf('SKU');
    expect(skuSeparator).toHaveAttribute('aria-valuemin', '100');
    expect(skuSeparator).toHaveAttribute('aria-valuemax', '300');
    // A size under the grid's smallest width is held to it, in the header and in the value.
    expect(separatorOf('Name')).toHaveAttribute('aria-valuenow', '60');
    expect(headerOf('Name').style.inlineSize).toBe('60px');
  });

  it("F2 enters the header's controls and arrows resize", async () => {
    const user = userEvent.setup();
    const onColumnLayoutChange = vi.fn();
    renderGrid({ onColumnLayoutChange });
    await enterHeader(user, 'SKU');
    const separator = separatorOf('SKU');
    // Pressing a key in the grid's controls is never the header's sort.
    expect(headerOf('SKU')).not.toHaveAttribute('aria-sort');

    await user.keyboard('{ArrowRight}');
    expect(separator).toHaveAttribute('aria-valuenow', '190');
    expect(separator).toHaveAttribute('aria-valuetext', '190 pixels');
    expect(onColumnLayoutChange).toHaveBeenCalledTimes(1);
    expect(lastReportedLayout(onColumnLayoutChange).widths.sku).toBe(190);
    expect(headerOf('SKU').style.inlineSize).toBe('190px');

    await user.keyboard('{Shift>}{ArrowRight}{/Shift}');
    expect(separator).toHaveAttribute('aria-valuenow', '240');
    expect(lastReportedLayout(onColumnLayoutChange).widths.sku).toBe(240);

    await user.keyboard('{ArrowLeft}');
    expect(separator).toHaveAttribute('aria-valuenow', '230');
    expect(lastReportedLayout(onColumnLayoutChange).widths.sku).toBe(230);

    await user.keyboard('{ArrowDown}');
    expect(separator).toHaveAttribute('aria-valuenow', '220');
    expect(lastReportedLayout(onColumnLayoutChange).widths.sku).toBe(220);

    await user.keyboard('{ArrowUp}');
    expect(separator).toHaveAttribute('aria-valuenow', '230');
    expect(lastReportedLayout(onColumnLayoutChange).widths.sku).toBe(230);
    expect(onColumnLayoutChange).toHaveBeenCalledTimes(5);

    // Enter in the controls belongs to them, and does not sort the column.
    await user.keyboard('{Enter}');
    expect(headerOf('SKU')).not.toHaveAttribute('aria-sort');

    // Home gives up the user's width: SKU is back to its size.
    await user.keyboard('{Home}');
    expect(lastReportedLayout(onColumnLayoutChange).widths).not.toHaveProperty('sku');
    expect(onColumnLayoutChange).toHaveBeenCalledTimes(6);
    expect(separator).toHaveAttribute('aria-valuenow', '180');
    expect(headerOf('SKU').style.inlineSize).toBe('180px');

    // Home where the user has set nothing changes nothing, so reports nothing.
    await user.keyboard('{Home}');
    expect(onColumnLayoutChange).toHaveBeenCalledTimes(6);

    await user.keyboard('{Escape}');
    expect(document.activeElement).toBe(headerOf('SKU'));
  });

  it('keeps the handle out of the tab order until its cell is entered', async () => {
    const user = userEvent.setup();
    renderGrid();
    for (const columnName of ['SKU', 'Name', 'Category']) {
      expect(separatorOf(columnName)).toHaveAttribute('tabindex', '-1');
    }
    await enterHeader(user, 'SKU');
    expect(separatorOf('SKU')).toHaveAttribute('tabindex', '0');
    expect(separatorOf('Name')).toHaveAttribute('tabindex', '-1');
    await user.keyboard('{Escape}');
    expect(separatorOf('SKU')).toHaveAttribute('tabindex', '-1');
  });

  it('in right-to-left, ArrowLeft widens', async () => {
    document.documentElement.setAttribute('dir', 'rtl');
    try {
      const user = userEvent.setup();
      renderGrid();
      await enterHeader(user, 'SKU');
      const separator = separatorOf('SKU');

      await user.keyboard('{ArrowLeft}');
      expect(separator).toHaveAttribute('aria-valuenow', '190');
      await user.keyboard('{ArrowRight}');
      expect(separator).toHaveAttribute('aria-valuenow', '180');
      // Up and down keep their meaning.
      await user.keyboard('{ArrowUp}');
      expect(separator).toHaveAttribute('aria-valuenow', '190');
    } finally {
      document.documentElement.removeAttribute('dir');
    }
  });

  it("freezes a flexible column's rendered width first", async () => {
    const user = userEvent.setup();
    const onColumnLayoutChange = vi.fn();
    renderGrid({ onColumnLayoutChange });
    expect(headerOf('Name').style.inlineSize).toBe('');
    stubRenderedWidth(headerOf('Name'), 143.6);

    await enterHeader(user, 'Name');
    // The handle says the width the column has, which a column that sizes to its content reads
    // from the page when the handle takes focus.
    expect(separatorOf('Name')).toHaveAttribute('aria-valuenow', '144');
    expect(separatorOf('Name')).toHaveAttribute('aria-valuetext', '144 pixels');
    await user.keyboard('{ArrowRight}');
    expect(separatorOf('Name')).toHaveAttribute('aria-valuenow', '154');
    expect(lastReportedLayout(onColumnLayoutChange).widths).toEqual({ name: 154 });
    expect(headerOf('Name').style.inlineSize).toBe('154px');
    // Only the column resized has a width of its own now.
    expect(headerOf('Category').style.inlineSize).toBe('');

    // Home returns it to sizing to its content.
    await user.keyboard('{Home}');
    expect(lastReportedLayout(onColumnLayoutChange).widths).toEqual({});
    expect(headerOf('Name').style.inlineSize).toBe('');
  });

  it('a column that sizes to its content gives the width it is rendered at, focused or not', async () => {
    const user = userEvent.setup();
    const renderedWidths = { Name: 143.6, Category: 210 };
    stubHeaderWidths(renderedWidths);
    renderGrid();

    // Before anything is focused: the rendered width, not the grid's default size.
    expect(separatorOf('Name')).toHaveAttribute('aria-valuenow', '144');
    expect(separatorOf('Name')).toHaveAttribute('aria-valuetext', '144 pixels');
    expect(separatorOf('Category')).toHaveAttribute('aria-valuenow', '210');
    expect(separatorOf('Category')).toHaveAttribute('aria-valuetext', '210 pixels');
    // A column with a width of its own gives that, whatever the page lays it out at.
    expect(separatorOf('SKU')).toHaveAttribute('aria-valuenow', '180');

    // The layout around it changes what it is rendered at, and the handle follows.
    renderedWidths.Name = 130;
    await enterHeader(user, 'SKU');
    await user.keyboard('{ArrowRight}');
    expect(separatorOf('Name')).toHaveAttribute('aria-valuenow', '130');
    expect(separatorOf('Name')).toHaveAttribute('aria-valuetext', '130 pixels');
  });

  it('after Home on a frozen flexible column the handle says its rendered width again', async () => {
    const user = userEvent.setup();
    stubHeaderWidths({ Name: 143.6 });
    renderGrid();
    await enterHeader(user, 'Name');
    await user.keyboard('{ArrowRight}');
    expect(separatorOf('Name')).toHaveAttribute('aria-valuenow', '154');

    await user.keyboard('{Home}');
    // The handle still has focus, and the column is back to its content's width.
    expect(document.activeElement).toBe(separatorOf('Name'));
    expect(headerOf('Name').style.inlineSize).toBe('');
    expect(separatorOf('Name')).toHaveAttribute('aria-valuenow', '144');
    expect(separatorOf('Name')).toHaveAttribute('aria-valuetext', '144 pixels');
  });

  it("moves the next pinned column when a pinned column's width changes", async () => {
    // 510px of pinned columns, and more as they widen, stick only in a view over twice as wide.
    restoreElementSize();
    restoreElementSize = installElementSize({
      viewportHeight: 400,
      rowHeight: 40,
      viewportWidth: 1280,
    });
    const user = userEvent.setup();
    renderGrid({
      columns: columnHelper.columns([
        columnHelper.accessor('sku', { header: 'SKU', pin: 'start', size: 120 }),
        columnHelper.accessor('name', { header: 'Name', pin: 'start' }),
        columnHelper.accessor('category', { header: 'Category' }),
        columnHelper.accessor('status', { header: 'Status', pin: 'end', size: 90 }),
        columnHelper.accessor('updated', { header: 'Updated', pin: 'end' }),
      ]),
    });
    const startInsetOf = (columnName: string) => headerOf(columnName).style.insetInlineStart;
    const endInsetOf = (columnName: string) => headerOf(columnName).style.insetInlineEnd;
    expect(startInsetOf('Name')).toBe('calc(var(--data-grid-leading-size) + 120px)');
    expect(endInsetOf('Status')).toBe('calc(var(--data-grid-trailing-size) + 150px)');

    // Each pinned column holds the room of the ones before it: SKU's width is Name's offset.
    await enterHeader(user, 'SKU');
    await user.keyboard('{ArrowRight}');
    expect(startInsetOf('Name')).toBe('calc(var(--data-grid-leading-size) + 130px)');
    await user.keyboard('{Shift>}{ArrowLeft}{/Shift}');
    expect(startInsetOf('Name')).toBe('calc(var(--data-grid-leading-size) + 80px)');
    // SKU's own place is the edge's, whatever its width.
    expect(startInsetOf('SKU')).toBe('calc(var(--data-grid-leading-size) + 0px)');

    // At the end: Updated is nearest the edge, and Status sits past it.
    await user.keyboard('{Escape}');
    await enterHeader(user, 'Updated');
    await user.keyboard('{ArrowRight}');
    expect(endInsetOf('Status')).toBe('calc(var(--data-grid-trailing-size) + 160px)');
    expect(endInsetOf('Updated')).toBe('calc(var(--data-grid-trailing-size) + 0px)');
    // The columns that scroll are not pinned, whatever their neighbours do.
    expect(startInsetOf('Category')).toBe('');
    expect(endInsetOf('Category')).toBe('');
  });

  it('stops at the bounds', async () => {
    const user = userEvent.setup();
    const onColumnLayoutChange = vi.fn();
    renderGrid({
      onColumnLayoutChange,
      columns: columnHelper.columns([
        columnHelper.accessor('sku', { header: 'SKU', size: 960 }),
        columnHelper.accessor('name', { header: 'Name', size: 60 }),
      ]),
    });
    await enterHeader(user, 'SKU');
    await user.keyboard('{ArrowRight}{Shift>}{ArrowRight}{/Shift}');
    expect(separatorOf('SKU')).toHaveAttribute('aria-valuenow', '960');
    // Nothing changed, so nothing was reported.
    expect(onColumnLayoutChange).not.toHaveBeenCalled();
    await user.keyboard('{Shift>}{ArrowLeft}{/Shift}');
    expect(separatorOf('SKU')).toHaveAttribute('aria-valuenow', '910');

    await user.keyboard('{Escape}');
    await enterHeader(user, 'Name');
    await user.keyboard('{ArrowLeft}{Shift>}{ArrowLeft}{/Shift}');
    expect(separatorOf('Name')).toHaveAttribute('aria-valuenow', '60');
    expect(onColumnLayoutChange).toHaveBeenCalledTimes(1);
  });
});

describe('resizing with the pointer', () => {
  /** Press the handle at `clientX` and drag it to each of `moves`. */
  function drag(separator: HTMLElement, startX: number, moves: number[]) {
    fireEvent.pointerDown(separator, { clientX: startX, pointerId: 7, button: 0 });
    // The press focuses the handle in a browser; jsdom does not.
    act(() => separator.focus());
    for (const clientX of moves) {
      fireEvent.pointerMove(separator, { clientX, pointerId: 7 });
    }
  }

  it('drags with the pointer, and reports once at the end', () => {
    const onColumnLayoutChange = vi.fn();
    renderGrid({ onColumnLayoutChange });
    const separator = separatorOf('SKU');

    fireEvent.pointerDown(separator, { clientX: 500, pointerId: 7, button: 0 });
    expect(setPointerCapture).toHaveBeenCalledWith(7);

    fireEvent.pointerMove(separator, { clientX: 540, pointerId: 7 });
    // The width follows the pointer as it moves, and nothing is reported yet.
    expect(separator).toHaveAttribute('aria-valuenow', '220');
    expect(headerOf('SKU').style.inlineSize).toBe('220px');
    fireEvent.pointerMove(separator, { clientX: 560, pointerId: 7 });
    expect(separator).toHaveAttribute('aria-valuenow', '240');
    expect(onColumnLayoutChange).not.toHaveBeenCalled();

    fireEvent.pointerUp(separator, { clientX: 560, pointerId: 7 });
    expect(separator).toHaveAttribute('aria-valuenow', '240');
    expect(onColumnLayoutChange).toHaveBeenCalledTimes(1);
    expect(lastReportedLayout(onColumnLayoutChange).widths).toEqual({ sku: 240 });

    // A pointer that moves on after the release moves nothing.
    fireEvent.pointerMove(separator, { clientX: 700, pointerId: 7 });
    expect(separator).toHaveAttribute('aria-valuenow', '240');
  });

  it('follows the pointer the other way in right-to-left', () => {
    document.documentElement.setAttribute('dir', 'rtl');
    try {
      const onColumnLayoutChange = vi.fn();
      renderGrid({ onColumnLayoutChange });
      const separator = separatorOf('SKU');
      drag(separator, 500, [440]);
      expect(separator).toHaveAttribute('aria-valuenow', '240');
      fireEvent.pointerUp(separator, { clientX: 440, pointerId: 7 });
      expect(lastReportedLayout(onColumnLayoutChange).widths).toEqual({ sku: 240 });
    } finally {
      document.documentElement.removeAttribute('dir');
    }
  });

  it('holds the width to the bounds while the pointer goes past them', () => {
    renderGrid();
    const separator = separatorOf('SKU');
    drag(separator, 500, [5000]);
    expect(separator).toHaveAttribute('aria-valuenow', '960');
    fireEvent.pointerMove(separator, { clientX: -5000, pointerId: 7 });
    expect(separator).toHaveAttribute('aria-valuenow', '60');
    fireEvent.pointerUp(separator, { clientX: -5000, pointerId: 7 });
  });

  it("freezes a flexible column's rendered width when the pointer first moves it", () => {
    const onColumnLayoutChange = vi.fn();
    renderGrid({ onColumnLayoutChange });
    stubRenderedWidth(headerOf('Name'), 143.6);
    const separator = separatorOf('Name');

    // A press that never moves leaves the column as it was.
    fireEvent.pointerDown(separator, { clientX: 300, pointerId: 7, button: 0 });
    expect(headerOf('Name').style.inlineSize).toBe('');
    fireEvent.pointerMove(separator, { clientX: 320, pointerId: 7 });
    expect(headerOf('Name').style.inlineSize).toBe('164px');
    fireEvent.pointerUp(separator, { clientX: 320, pointerId: 7 });
    expect(lastReportedLayout(onColumnLayoutChange).widths).toEqual({ name: 164 });
  });

  it('Escape during a drag restores the starting width', () => {
    const onColumnLayoutChange = vi.fn();
    renderGrid({ onColumnLayoutChange });
    const separator = separatorOf('SKU');
    drag(separator, 500, [560]);
    expect(separator).toHaveAttribute('aria-valuenow', '240');

    fireEvent.keyDown(separator, { key: 'Escape' });
    expect(separator).toHaveAttribute('aria-valuenow', '180');
    // The drag is over: the handle keeps focus (Escape did not leave the cell), the rest of the
    // pointer's moves and its release change and report nothing.
    expect(document.activeElement).toBe(separator);
    fireEvent.pointerMove(separator, { clientX: 700, pointerId: 7 });
    fireEvent.pointerUp(separator, { clientX: 700, pointerId: 7 });
    expect(separator).toHaveAttribute('aria-valuenow', '180');
    expect(onColumnLayoutChange).not.toHaveBeenCalled();

    // A second Escape, with no drag, leaves the cell as it does in any control.
    fireEvent.keyDown(separator, { key: 'Escape' });
    expect(document.activeElement).toBe(headerOf('SKU'));
  });

  it('Escape during a drag puts back the width the user had set', () => {
    const onColumnLayoutChange = vi.fn();
    renderGrid({ onColumnLayoutChange, initialColumnLayout: { widths: { sku: 220 } } });
    const separator = separatorOf('SKU');
    drag(separator, 500, [560]);
    expect(separator).toHaveAttribute('aria-valuenow', '280');
    fireEvent.keyDown(separator, { key: 'Escape' });
    expect(separator).toHaveAttribute('aria-valuenow', '220');
    expect(onColumnLayoutChange).not.toHaveBeenCalled();
  });

  it('Escape during a drag leaves no width behind that the user did not set', async () => {
    const user = userEvent.setup();
    const onColumnLayoutChange = vi.fn();
    renderGrid({ onColumnLayoutChange });
    stubRenderedWidth(headerOf('Name'), 143.6);
    stubRenderedWidth(headerOf('Category'), 100);

    // SKU has a size of its own, which is not a width the user set.
    drag(separatorOf('SKU'), 500, [560]);
    fireEvent.keyDown(separatorOf('SKU'), { key: 'Escape' });
    expect(headerOf('SKU').style.inlineSize).toBe('180px');
    // Name sizes to its content: it goes back to doing so, not to the width it was frozen at.
    drag(separatorOf('Name'), 300, [350]);
    expect(headerOf('Name').style.inlineSize).toBe('194px');
    fireEvent.keyDown(separatorOf('Name'), { key: 'Escape' });
    expect(headerOf('Name').style.inlineSize).toBe('');

    // The next change reports the layout, which holds only what it set.
    await enterHeader(user, 'Category');
    await user.keyboard('{ArrowRight}');
    expect(lastReportedLayout(onColumnLayoutChange).widths).toEqual({ category: 110 });
  });

  it('a pointer that is cancelled restores the starting width', () => {
    const onColumnLayoutChange = vi.fn();
    renderGrid({ onColumnLayoutChange });
    const separator = separatorOf('SKU');
    drag(separator, 500, [560]);
    fireEvent.pointerCancel(separator, { pointerId: 7 });
    expect(separator).toHaveAttribute('aria-valuenow', '180');
    expect(onColumnLayoutChange).not.toHaveBeenCalled();
  });

  it('Escape during a drag that started on a flexible column gives its rendered width again', () => {
    stubHeaderWidths({ Name: 143.6 });
    renderGrid();
    const separator = separatorOf('Name');
    expect(separator).toHaveAttribute('aria-valuenow', '144');

    drag(separator, 300, [350]);
    expect(separator).toHaveAttribute('aria-valuenow', '194');
    fireEvent.keyDown(separator, { key: 'Escape' });
    // The drag was the column's first width; cancelling it gives the column back to its content.
    expect(headerOf('Name').style.inlineSize).toBe('');
    expect(separator).toHaveAttribute('aria-valuenow', '144');
    expect(separator).toHaveAttribute('aria-valuetext', '144 pixels');
  });

  it('a drag whose release never arrives ends when the pointer capture is lost', () => {
    const onColumnLayoutChange = vi.fn();
    renderGrid({ onColumnLayoutChange });
    const separator = separatorOf('SKU');

    drag(separator, 500, [560]);
    fireEvent.lostPointerCapture(separator, { pointerId: 7 });
    // What the pointer made stays, reported as a release reports it.
    expect(separator).toHaveAttribute('aria-valuenow', '240');
    expect(onColumnLayoutChange).toHaveBeenCalledTimes(1);
    expect(lastReportedLayout(onColumnLayoutChange).widths).toEqual({ sku: 240 });

    // The pointer moving about with no button down changes nothing...
    fireEvent.pointerMove(separator, { clientX: 700, pointerId: 7 });
    expect(separator).toHaveAttribute('aria-valuenow', '240');
    // ...and the next press is a drag of its own.
    drag(separator, 500, [510]);
    expect(separator).toHaveAttribute('aria-valuenow', '250');
    fireEvent.pointerUp(separator, { clientX: 510, pointerId: 7 });
    expect(onColumnLayoutChange).toHaveBeenCalledTimes(2);
    expect(lastReportedLayout(onColumnLayoutChange).widths).toEqual({ sku: 250 });
  });

  it('the capture a release loses afterwards reports nothing more', () => {
    const onColumnLayoutChange = vi.fn();
    renderGrid({ onColumnLayoutChange });
    const separator = separatorOf('SKU');
    drag(separator, 500, [560]);
    fireEvent.pointerUp(separator, { clientX: 560, pointerId: 7 });
    fireEvent.lostPointerCapture(separator, { pointerId: 7 });
    expect(onColumnLayoutChange).toHaveBeenCalledTimes(1);
  });

  it('only swallows the click a release brings: a click that never comes leaves the sort alone', async () => {
    const onColumnLayoutChange = vi.fn();
    renderGrid({ onColumnLayoutChange });
    const header = headerOf('SKU');
    const separator = separatorOf('SKU');

    // A release after a real drag with no click following it, as when it is let go off the grid.
    drag(separator, 500, [560]);
    fireEvent.pointerUp(separator, { clientX: 560, pointerId: 7 });
    await act(() => new Promise((resolve) => setTimeout(resolve, 20)));

    // The next click, whenever it comes, is the user's and sorts.
    fireEvent.click(header);
    expect(header).toHaveAttribute('aria-sort', 'ascending');
  });

  it('a resize never sorts', async () => {
    const user = userEvent.setup();
    renderGrid();
    const header = headerOf('SKU');
    const separator = separatorOf('SKU');

    drag(separator, 500, [560]);
    fireEvent.pointerUp(separator, { clientX: 560, pointerId: 7 });
    // The click that follows a release over the header is the end of the resize, not a sort.
    fireEvent.click(header);
    expect(header).not.toHaveAttribute('aria-sort');

    // A press on the handle that moves nothing is no sort either.
    fireEvent.pointerDown(separator, { clientX: 500, pointerId: 7, button: 0 });
    fireEvent.pointerUp(separator, { clientX: 500, pointerId: 7 });
    fireEvent.click(separator);
    expect(header).not.toHaveAttribute('aria-sort');

    // Only the next click is let through: the header sorts again.
    await user.click(header);
    expect(header).toHaveAttribute('aria-sort', 'ascending');
  });

  it('a drag that is called off swallows the click that comes with it, as a release does', async () => {
    const user = userEvent.setup();
    renderGrid();
    const header = headerOf('SKU');
    const separator = separatorOf('SKU');

    drag(separator, 500, [560]);
    fireEvent.pointerCancel(separator, { pointerId: 7 });
    fireEvent.click(header);
    expect(header).not.toHaveAttribute('aria-sort');

    drag(separator, 500, [560]);
    fireEvent.keyDown(separator, { key: 'Escape' });
    fireEvent.click(header);
    expect(header).not.toHaveAttribute('aria-sort');

    // A drag that never moved is not called off as a resize: the click after it is the user's.
    fireEvent.pointerDown(separator, { clientX: 500, pointerId: 7, button: 0 });
    fireEvent.pointerCancel(separator, { pointerId: 7 });
    await user.click(header);
    expect(header).toHaveAttribute('aria-sort', 'ascending');
  });

  it('a press does not throw where there is no pointer capture, as in jsdom', () => {
    delete (HTMLElement.prototype as Partial<HTMLElement>).setPointerCapture;
    const onColumnLayoutChange = vi.fn();
    renderGrid({ onColumnLayoutChange });
    const separator = separatorOf('SKU');
    expect(() =>
      fireEvent.pointerDown(separator, { clientX: 500, pointerId: 7, button: 0 }),
    ).not.toThrow();
    // The drag goes on without it.
    fireEvent.pointerMove(separator, { clientX: 540, pointerId: 7 });
    fireEvent.pointerUp(separator, { clientX: 540, pointerId: 7 });
    expect(lastReportedLayout(onColumnLayoutChange).widths).toEqual({ sku: 220 });
  });

  it('a click on the header beside the handle still sorts', async () => {
    const user = userEvent.setup();
    renderGrid();
    await user.click(headerOf('Name'));
    expect(headerOf('Name')).toHaveAttribute('aria-sort', 'ascending');
  });

  it('has no axe violations', async () => {
    const { container } = renderGrid();
    expect(await axe(container)).toHaveNoViolations();
  });
});

describe('the resizable columns story', () => {
  it('gives every column a handle, and Name its width', () => {
    render(<ResizableColumns />);
    expect(screen.getAllByRole('separator')).toHaveLength(
      screen.getAllByRole('columnheader').length,
    );
    expect(separatorOf('Name')).toHaveAttribute('aria-valuenow', '240');
  });
});
