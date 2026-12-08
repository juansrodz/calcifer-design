import { composeStories } from '@storybook/react';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { axe } from '../../../test/axe';
import { installElementSize } from '../../../test/elementSize';
import { installHeaderRects } from '../../../test/headerRects';
import { demoTheme } from '../ThemeScope/fixtures';
import { ThemeScope } from '../ThemeScope/ThemeScope';
import { createDataGridColumnHelper } from './columns';
import { DataGrid } from './DataGrid';
import * as stories from './DataGrid.stories';
import { lockToHorizontalAxis, subtractContainingBlockOffset } from './GridColumnReorder';
import {
  inventoryColumns,
  makeInventoryRows,
  pinnedInventoryColumns,
  type InventoryRow,
} from './fixtures';
import { columnIdOf } from './query';

const { ReorderableColumns, Basic } = composeStories(stories);

const instructions =
  'To move a column, press Space to pick it up, use the arrow keys to move it, then press Space to drop it or Escape to cancel.';

/** The header cell named after its column: the grip's own name stays out of the header's. */
function headerCell(columnName: string): HTMLElement {
  return screen.getByRole('columnheader', { name: columnName });
}

/** A reorderable grid of the inventory rows, typed for the columns a test gives it. */
function ReorderableGrid(props: Partial<React.ComponentProps<typeof DataGrid<InventoryRow>>>) {
  return (
    <DataGrid<InventoryRow>
      gridId="reorder-grid"
      heading="Inventory"
      rows={makeInventoryRows(10)}
      columns={inventoryColumns}
      getRowId={(row) => row.id}
      enableColumnReordering
      {...props}
    />
  );
}

const columnHelper = createDataGridColumnHelper<InventoryRow>();

/** The inventory columns with a button in Name's header, after its label. */
const columnsWithHeaderButton = columnHelper.columns(
  inventoryColumns.map((column) =>
    columnIdOf(column) === 'name'
      ? columnHelper.accessor('name', {
          header: () => (
            <>
              Name{' '}
              <button type="button" aria-label="About Name">
                ?
              </button>
            </>
          ),
        })
      : column,
  ),
);

function headerNames(): (string | null)[] {
  return screen.getAllByRole('columnheader').map((header) => header.textContent);
}

function firstRowTexts(): (string | null)[] {
  const firstRow = screen.getAllByRole('row')[1];
  if (!firstRow) throw new Error('no body row is rendered');
  return within(firstRow)
    .getAllByRole('gridcell')
    .map((cell) => cell.textContent);
}

/** dnd-kit's live region, which it renders once its context has mounted. */
async function findDragLiveRegion(): Promise<HTMLElement> {
  return waitFor(() => {
    const region = document.querySelector<HTMLElement>('[id^="DndLiveRegion"]');
    if (region === null) throw new Error('no dnd-kit live region yet');
    return region;
  });
}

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

const observers: MutationObserver[] = [];

/** Focuses a header cell and enters it with F2, which lands on its first control, the grip. */
async function enterHeader(user: ReturnType<typeof userEvent.setup>, columnName: string) {
  act(() => headerCell(columnName).focus());
  await user.keyboard('{F2}');
}

let restoreElementSize: () => void;
let restoreHeaderRects: () => void;

beforeEach(() => {
  restoreElementSize = installElementSize({ viewportHeight: 400, rowHeight: 40 });
  restoreHeaderRects = installHeaderRects();
});

afterEach(() => {
  for (const observer of observers.splice(0)) observer.disconnect();
  restoreHeaderRects();
  restoreElementSize();
});

describe('column reordering', () => {
  it('shows no grip without enableColumnReordering, and none on pinned columns', () => {
    const { unmount } = render(<Basic />);
    expect(screen.queryByRole('button', { name: /^Move / })).not.toBeInTheDocument();
    unmount();

    render(
      <DataGrid<InventoryRow>
        gridId="pinned-reorder-grid"
        heading="Inventory"
        rows={makeInventoryRows(5)}
        columns={pinnedInventoryColumns}
        getRowId={(row) => row.id}
        enableColumnReordering
      />,
    );
    // SKU is pinned to the start and Status to the end; the ten others each have a grip.
    expect(screen.queryByRole('button', { name: 'Move SKU' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Move Status' })).not.toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /^Move / })).toHaveLength(10);
    expect(within(headerCell('Name')).getByRole('button', { name: 'Move Name' })).toBeVisible();
  });

  it('the grip is a named button described by the instructions', async () => {
    const user = userEvent.setup();
    render(<ReorderableColumns />);
    const grip = screen.getByRole('button', { name: 'Move Name' });
    await waitFor(() => expect(grip).toHaveAccessibleDescription(instructions));
    expect(grip.tagName).toBe('BUTTON');
    expect(grip).toHaveAttribute('type', 'button');
    // Out of the tab order until its header is entered: the grid keeps one tab stop.
    expect(grip).toHaveAttribute('tabindex', '-1');

    await enterHeader(user, 'Name');
    expect(grip).toHaveFocus();
    expect(grip).toHaveAttribute('tabindex', '0');
  });

  it('Space, ArrowRight, Space moves the column and reports', async () => {
    const user = userEvent.setup();
    const onColumnLayoutChange = vi.fn();
    render(<ReorderableColumns onColumnLayoutChange={onColumnLayoutChange} />);
    const announcements = recordAnnouncements(await findDragLiveRegion());

    await enterHeader(user, 'Name');
    await user.keyboard(' ');
    await user.keyboard('{ArrowRight}');
    await user.keyboard(' ');

    expect(announcements).toEqual([
      'Picked up Name. Position 2 of 7.',
      'Name moved to position 3 of 7.',
      'Name dropped at position 3 of 7.',
    ]);
    expect(headerNames()).toEqual([
      'SKU',
      'Category',
      'Name',
      'Location',
      'Quantity',
      'Status',
      'Updated',
    ]);
    expect(firstRowTexts()).toEqual([
      'SKU-1000',
      'Fasteners',
      'Hex bolt M6',
      'A-01',
      '5',
      'in stock',
      '2026-10-01',
    ]);
    expect(onColumnLayoutChange).toHaveBeenCalledTimes(1);
    expect(onColumnLayoutChange).toHaveBeenLastCalledWith({
      order: ['sku', 'category', 'name', 'location', 'quantity', 'status', 'updated'],
      widths: {},
      hidden: [],
    });
  });

  it("after the drop, focus is on the moved column's grip and the grid holds its new index", async () => {
    const user = userEvent.setup();
    render(<ReorderableColumns />);
    await findDragLiveRegion();

    await enterHeader(user, 'Name');
    await user.keyboard(' ');
    await user.keyboard('{ArrowRight}');
    await user.keyboard(' ');

    const grip = screen.getByRole('button', { name: 'Move Name' });
    expect(grip).toHaveFocus();
    // The grid holds Name's cell, now the third, entered: its grip is the one tab stop in it.
    expect(headerCell('Name')).toHaveAttribute('data-focused');
    expect(headerCell('Category')).not.toHaveAttribute('data-focused');
    expect(grip).toHaveAttribute('tabindex', '0');
    expect(within(headerCell('Category')).getByRole('button')).toHaveAttribute('tabindex', '-1');
    // dnd-kit's own focus restore, a frame later, leaves it there.
    await act(() => new Promise((resolve) => requestAnimationFrame(resolve)));
    expect(grip).toHaveFocus();

    await user.keyboard('{Escape}');
    expect(headerCell('Name')).toHaveFocus();
    await user.keyboard('{ArrowLeft}');
    expect(headerCell('Category')).toHaveFocus();
  });

  it('Escape cancels the move and keeps focus on the grip', async () => {
    const user = userEvent.setup();
    const onColumnLayoutChange = vi.fn();
    render(<ReorderableColumns onColumnLayoutChange={onColumnLayoutChange} />);
    const region = await findDragLiveRegion();

    await enterHeader(user, 'Name');
    await user.keyboard(' ');
    await user.keyboard('{ArrowRight}');
    await user.keyboard('{Escape}');

    expect(headerNames()).toEqual([
      'SKU',
      'Name',
      'Category',
      'Location',
      'Quantity',
      'Status',
      'Updated',
    ]);
    expect(onColumnLayoutChange).not.toHaveBeenCalled();
    expect(region).toHaveTextContent('Move cancelled. Name is back at position 2 of 7.');
    // The grid did not take the Escape as leaving the cell.
    expect(screen.getByRole('button', { name: 'Move Name' })).toHaveFocus();
    expect(headerCell('Name')).toHaveAttribute('data-focused');
  });

  it('pressing the grip never sorts', async () => {
    const user = userEvent.setup();
    render(<ReorderableColumns />);
    const nameHeader = headerCell('Name');
    expect(nameHeader).not.toHaveAttribute('aria-sort');

    await user.click(screen.getByRole('button', { name: 'Move Name' }));
    expect(nameHeader).not.toHaveAttribute('aria-sort');

    // A click on the header's label still sorts.
    await user.click(within(nameHeader).getByText('Name'));
    expect(nameHeader).toHaveAttribute('aria-sort', 'ascending');
    await user.click(screen.getByRole('button', { name: 'Move Name' }));
    expect(nameHeader).toHaveAttribute('aria-sort', 'ascending');
  });

  it("the overlay and the announcements render in the theme scope's portal container", async () => {
    const user = userEvent.setup();
    render(
      <ThemeScope theme={demoTheme}>
        <ReorderableColumns />
      </ThemeScope>,
    );
    const host = document.querySelector<HTMLElement>('[data-portal-host]');
    if (host === null) throw new Error('no portal host');
    const region = await findDragLiveRegion();
    expect(host).toContainElement(region);

    await enterHeader(user, 'Name');
    await user.keyboard(' ');
    expect(region).toHaveTextContent('Picked up Name. Position 2 of 7.');
    // The copy that follows the keyboard is the header's label, in the scope's host.
    const dragCopy = within(host).getByText('Name');
    expect(dragCopy.closest('table')).toBeNull();
    expect(headerCell('Name')).toHaveAttribute('data-dragging');

    await user.keyboard('{Escape}');
    expect(within(host).queryByText('Name')).not.toBeInTheDocument();
  });

  it('a header keeps its own name with a grip in it', () => {
    const { unmount } = render(<ReorderableColumns />);
    const nameHeader = screen.getByRole('columnheader', { name: 'Name' });
    const grip = within(nameHeader).getByRole('button', { name: 'Move Name' });
    // jsdom's name from content leaves out a descendant's aria-label, which browsers include, so
    // the header is checked for the label it names itself by: its own, without the grip.
    const label = document.getElementById(nameHeader.getAttribute('aria-labelledby') ?? '');
    expect(label).toHaveTextContent(/^Name$/);
    expect(label).not.toContainElement(grip);
    expect(nameHeader).toContainElement(label);
    unmount();

    // Without reordering a header takes its name from its content, as before.
    render(<Basic />);
    expect(screen.getByRole('columnheader', { name: 'Name' })).not.toHaveAttribute(
      'aria-labelledby',
    );
  });

  it('counts only the unpinned columns in the announcements', async () => {
    const user = userEvent.setup();
    const onColumnLayoutChange = vi.fn();
    render(
      <DataGrid<InventoryRow>
        gridId="pinned-reorder-grid"
        heading="Inventory"
        rows={makeInventoryRows(5)}
        columns={pinnedInventoryColumns}
        getRowId={(row) => row.id}
        enableColumnReordering
        onColumnLayoutChange={onColumnLayoutChange}
      />,
    );
    const announcements = recordAnnouncements(await findDragLiveRegion());

    // SKU, pinned to the start, comes first on the band; Name is the first column that moves.
    await enterHeader(user, 'Name');
    await user.keyboard(' ');
    await user.keyboard('{ArrowRight}');
    await user.keyboard(' ');

    expect(announcements).toEqual([
      'Picked up Name. Position 1 of 10.',
      'Name moved to position 2 of 10.',
      'Name dropped at position 2 of 10.',
    ]);
    expect(onColumnLayoutChange).toHaveBeenLastCalledWith(
      expect.objectContaining({
        order: [
          'category',
          'name',
          'location',
          'quantity',
          'updated',
          'supplier',
          'unitCost',
          'reorderLevel',
          'bin',
          'notes',
        ],
      }),
    );
  });

  it("Escape cancels the move from any of the cell's controls", async () => {
    const user = userEvent.setup();
    const onColumnLayoutChange = vi.fn();
    render(
      <ReorderableGrid
        columns={columnsWithHeaderButton}
        onColumnLayoutChange={onColumnLayoutChange}
      />,
    );
    const region = await findDragLiveRegion();
    // Name's header, the second; its label holds a button of its own.
    const nameHeader = screen.getAllByRole('columnheader')[1];
    if (nameHeader === undefined) throw new Error('no second header');

    act(() => nameHeader.focus());
    await user.keyboard('{F2}');
    expect(screen.getByRole('button', { name: 'Move name' })).toHaveFocus();
    await user.keyboard(' ');
    await user.keyboard('{ArrowRight}');
    // dnd-kit takes Tab as a drop, so focus reaches the cell's other control some other way: a
    // screen reader's cursor, say.
    const aboutButton = within(nameHeader).getByRole('button', { name: 'About Name' });
    act(() => aboutButton.focus());
    await user.keyboard('{Escape}');

    expect(onColumnLayoutChange).not.toHaveBeenCalled();
    expect(region).toHaveTextContent('Move cancelled. name is back at position 2 of 7.');
    expect(headerNames()[1]).toBe('Name ?');
    // The grid did not take the Escape as leaving the cell; a frame later dnd-kit gives focus back
    // to the grip the move started from.
    expect(nameHeader).not.toHaveFocus();
    await act(() => new Promise((resolve) => requestAnimationFrame(resolve)));
    expect(screen.getByRole('button', { name: 'Move name' })).toHaveFocus();
    expect(nameHeader).toHaveAttribute('data-focused');
  });

  it('announces a column that leaves mid-drag with its last known name and place', async () => {
    const user = userEvent.setup();
    const { rerender } = render(<ReorderableGrid />);
    const region = await findDragLiveRegion();

    await enterHeader(user, 'Name');
    await user.keyboard(' ');
    expect(region).toHaveTextContent('Picked up Name. Position 2 of 7.');
    rerender(
      <ReorderableGrid
        columns={inventoryColumns.filter((column) => columnIdOf(column) !== 'name')}
      />,
    );
    await user.keyboard('{Escape}');

    expect(region).toHaveTextContent('Move cancelled. Name is back at position 2 of 7.');
  });

  it('has no axe violations', async () => {
    const { container } = render(<ReorderableColumns />);
    await findDragLiveRegion();
    expect(await axe(container)).toHaveNoViolations();
  });
});

/* eslint-disable id-length -- dnd-kit's transform names its coordinates "x" and "y" */
describe('the copy that follows a drag', () => {
  type ModifierArguments = Parameters<typeof lockToHorizontalAxis>[0];
  const argumentsWith = (horizontal: number, vertical: number) =>
    ({ transform: { x: horizontal, y: vertical, scaleX: 1, scaleY: 1 } }) as ModifierArguments;

  it('moves along the header row only', () => {
    expect(lockToHorizontalAxis(argumentsWith(120, -45))).toEqual({
      x: 120,
      y: 0,
      scaleX: 1,
      scaleY: 1,
    });
  });

  it("takes its containing block's offset off its place", () => {
    const modifier = subtractContainingBlockOffset({ left: 64, top: 32 });
    expect(modifier(argumentsWith(120, 0))).toEqual({ x: 56, y: -32, scaleX: 1, scaleY: 1 });
    // In a plain page the block is the viewport, and the copy goes where dnd-kit puts it.
    expect(subtractContainingBlockOffset({ left: 0, top: 0 })(argumentsWith(120, 5))).toEqual({
      x: 120,
      y: 5,
      scaleX: 1,
      scaleY: 1,
    });
  });
  /* eslint-enable id-length */

  /** The translation in a `translate3d(…)` transform, in CSS pixels. */
  function translationOf(element: HTMLElement): number[] {
    const match = /translate3d\(([-\d.]+)px, ([-\d.]+)px/.exec(element.style.transform);
    if (match === null) throw new Error(`no translation in "${element.style.transform}"`);
    return [Number(match[1]), Number(match[2])];
  }

  /** The element dnd-kit positions, the fixed box around the copy. */
  function overlayOf(host: HTMLElement): HTMLElement {
    const copy = within(host).getByText('Name');
    const overlay = copy.parentElement;
    if (overlay === null || overlay.style.position !== 'fixed') throw new Error('no overlay');
    return overlay;
  }

  it('lands under the pointer inside a transformed host', async () => {
    // A fixed element at the viewport's origin lands at (64, 32): the containing block a
    // transformed ancestor makes starts there.
    const elementPrototype = HTMLElement.prototype;
    const measureOther = elementPrototype.getBoundingClientRect;
    elementPrototype.getBoundingClientRect = function getBoundingClientRect(this: HTMLElement) {
      const rect = measureOther.call(this);
      const isProbe =
        this.style.position === 'fixed' && this.style.top === '0px' && this.style.width === '';
      return isProbe ? { ...rect, left: 64, top: 32, right: 64, bottom: 32 } : rect;
    };
    try {
      const user = userEvent.setup();
      render(
        <ThemeScope theme={demoTheme}>
          <ReorderableColumns />
        </ThemeScope>,
      );
      const host = document.querySelector<HTMLElement>('[data-portal-host]');
      if (host === null) throw new Error('no portal host');
      await findDragLiveRegion();

      await enterHeader(user, 'Name');
      await user.keyboard(' ');
      expect(translationOf(overlayOf(host))).toEqual([-64, -32]);
      await user.keyboard('{ArrowRight}');
      // One column along (100px in the header geometry), less the block's offset.
      expect(translationOf(overlayOf(host))).toEqual([36, -32]);
      await user.keyboard('{Escape}');
      // The probe leaves nothing behind.
      expect(host.querySelectorAll('[aria-hidden="true"][style*="fixed"]')).toHaveLength(0);
    } finally {
      elementPrototype.getBoundingClientRect = measureOther;
    }
  });
});

describe('reordering with resizing', () => {
  const originalOrder = ['SKU', 'Name', 'Category', 'Location', 'Quantity', 'Status', 'Updated'];

  /** A grid whose columns both move and resize. */
  function ResizableReorderableGrid(
    props: Partial<React.ComponentProps<typeof DataGrid<InventoryRow>>>,
  ) {
    return <ReorderableGrid gridId="resize-reorder-grid" enableColumnResizing {...props} />;
  }

  function gripOf(columnName: string): HTMLElement {
    return within(headerCell(columnName)).getByRole('button', { name: `Move ${columnName}` });
  }

  function separatorOf(columnName: string): HTMLElement {
    return within(headerCell(columnName)).getByRole('separator', {
      name: `Resize ${columnName}`,
    });
  }

  const setPointerCapture = vi.fn();

  beforeEach(() => {
    // jsdom has no pointer capture; a resize handle holds the pointer in a browser.
    HTMLElement.prototype.setPointerCapture = setPointerCapture;
  });

  afterEach(() => {
    setPointerCapture.mockClear();
    delete (HTMLElement.prototype as Partial<HTMLElement>).setPointerCapture;
  });

  it('puts the grip first, the label next and the handle last, and names the header by its label', async () => {
    const { unmount } = render(<ResizableReorderableGrid />);
    await findDragLiveRegion();
    const nameHeader = headerCell('Name');
    const grip = gripOf('Name');
    const separator = separatorOf('Name');
    // jsdom leaves a descendant's aria-label out of a name from content, so the header is checked
    // for the element it names itself by: the label alone, with neither control in it.
    const label = document.getElementById(nameHeader.getAttribute('aria-labelledby') ?? '');
    expect(label).toHaveTextContent(/^Name$/);
    expect(label).not.toContainElement(grip);
    expect(label).not.toContainElement(separator);
    expect(nameHeader).toContainElement(label);
    if (label === null) throw new Error('no label');
    expect(grip.compareDocumentPosition(label) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(
      label.compareDocumentPosition(separator) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    // The grip sits in the header's row, beside the label and the sort icon.
    expect(grip.parentElement).toBe(label.parentElement);
    unmount();

    // A pinned column cannot move but can still resize: a handle, no grip, and its label's name.
    render(
      <ResizableReorderableGrid rows={makeInventoryRows(5)} columns={pinnedInventoryColumns} />,
    );
    await findDragLiveRegion();
    const skuHeader = headerCell('SKU');
    expect(within(skuHeader).queryByRole('button', { name: 'Move SKU' })).not.toBeInTheDocument();
    expect(separatorOf('SKU')).toBeInTheDocument();
    expect(
      document.getElementById(skuHeader.getAttribute('aria-labelledby') ?? ''),
    ).toHaveTextContent(/^SKU$/);
  });

  it('a click on the grip, the handle or an app control in the header never sorts', async () => {
    const user = userEvent.setup();
    render(<ResizableReorderableGrid columns={columnsWithHeaderButton} />);
    await findDragLiveRegion();
    const nameHeader = screen.getAllByRole('columnheader')[1];
    if (nameHeader === undefined) throw new Error('no second header');

    await user.click(within(nameHeader).getByRole('button', { name: 'Move name' }));
    expect(nameHeader).not.toHaveAttribute('aria-sort');
    await user.click(within(nameHeader).getByRole('separator', { name: 'Resize name' }));
    expect(nameHeader).not.toHaveAttribute('aria-sort');
    await user.click(within(nameHeader).getByRole('button', { name: 'About Name' }));
    expect(nameHeader).not.toHaveAttribute('aria-sort');

    // A plain click on the header still sorts.
    await user.click(nameHeader);
    expect(nameHeader).toHaveAttribute('aria-sort', 'ascending');
  });

  it('with the cell entered, Tab goes from the grip to the handle', async () => {
    const user = userEvent.setup();
    render(<ResizableReorderableGrid />);
    await findDragLiveRegion();

    await enterHeader(user, 'Name');
    expect(gripOf('Name')).toHaveFocus();
    expect(separatorOf('Name')).toHaveAttribute('tabindex', '0');
    await user.tab();
    expect(separatorOf('Name')).toHaveFocus();
    await user.tab({ shift: true });
    expect(gripOf('Name')).toHaveFocus();
  });

  it('a moved column takes its width and its resize handle with it', async () => {
    const user = userEvent.setup();
    const onColumnLayoutChange = vi.fn();
    render(
      <ResizableReorderableGrid
        initialColumnLayout={{ widths: { name: 240 } }}
        onColumnLayoutChange={onColumnLayoutChange}
      />,
    );
    await findDragLiveRegion();
    expect(headerCell('Name').style.inlineSize).toBe('240px');

    await enterHeader(user, 'Name');
    await user.keyboard(' ');
    await user.keyboard('{ArrowRight}');
    await user.keyboard(' ');

    expect(headerNames()).toEqual([
      'SKU',
      'Category',
      'Name',
      'Location',
      'Quantity',
      'Status',
      'Updated',
    ]);
    expect(onColumnLayoutChange).toHaveBeenLastCalledWith({
      order: ['sku', 'category', 'name', 'location', 'quantity', 'status', 'updated'],
      widths: { name: 240 },
      hidden: [],
    });
    // The third header is Name's, with its width and its handle; Category's has neither of them.
    const nameHeader = screen.getAllByRole('columnheader')[2];
    expect(nameHeader).toBe(headerCell('Name'));
    expect(headerCell('Name').style.inlineSize).toBe('240px');
    expect(headerCell('Category').style.inlineSize).toBe('');
    expect(separatorOf('Name')).toHaveAttribute('aria-valuenow', '240');

    // From the grip the drop left focus on, the handle beside it resizes the moved column.
    expect(gripOf('Name')).toHaveFocus();
    await user.tab();
    expect(separatorOf('Name')).toHaveFocus();
    await user.keyboard('{ArrowRight}');
    expect(headerCell('Name').style.inlineSize).toBe('250px');
    expect(separatorOf('Name')).toHaveAttribute('aria-valuenow', '250');
    expect(onColumnLayoutChange).toHaveBeenLastCalledWith({
      order: ['sku', 'category', 'name', 'location', 'quantity', 'status', 'updated'],
      widths: { name: 250 },
      hidden: [],
    });
  });

  it('Escape from the resize handle cancels a move and does not leave the cell', async () => {
    const user = userEvent.setup();
    const onColumnLayoutChange = vi.fn();
    render(<ResizableReorderableGrid onColumnLayoutChange={onColumnLayoutChange} />);
    const region = await findDragLiveRegion();

    await enterHeader(user, 'Name');
    expect(gripOf('Name')).toHaveFocus();
    await user.keyboard(' ');
    await user.keyboard('{ArrowRight}');
    // dnd-kit takes Tab as a drop, so the handle is focused directly, as a screen reader's cursor
    // might.
    const separator = separatorOf('Name');
    act(() => separator.focus());
    await user.keyboard('{Escape}');

    expect(headerNames()).toEqual(originalOrder);
    expect(onColumnLayoutChange).not.toHaveBeenCalled();
    expect(region).toHaveTextContent('Move cancelled. Name is back at position 2 of 7.');
    // The grid did not take the Escape as leaving the cell.
    expect(headerCell('Name')).not.toHaveFocus();
    expect(headerCell('Name')).toHaveAttribute('data-focused');
    expect(headerCell('Name').style.inlineSize).toBe('');
  });

  it("the handle's own Escape still cancels a pointer resize when no column is picked up", async () => {
    const onColumnLayoutChange = vi.fn();
    render(
      <ResizableReorderableGrid
        initialColumnLayout={{ widths: { name: 200 } }}
        onColumnLayoutChange={onColumnLayoutChange}
      />,
    );
    const region = await findDragLiveRegion();
    const separator = separatorOf('Name');

    fireEvent.pointerDown(separator, { clientX: 500, pointerId: 7, button: 0 });
    // The press focuses the handle in a browser; jsdom does not.
    act(() => separator.focus());
    fireEvent.pointerMove(separator, { clientX: 560, pointerId: 7 });
    expect(separator).toHaveAttribute('aria-valuenow', '260');

    fireEvent.keyDown(separator, { key: 'Escape', code: 'Escape' });
    expect(separator).toHaveAttribute('aria-valuenow', '200');
    expect(headerCell('Name').style.inlineSize).toBe('200px');
    // The drag's Escape is its own: focus stays on the handle, and no move was made or cancelled.
    expect(separator).toHaveFocus();
    expect(headerNames()).toEqual(originalOrder);
    expect(region).not.toHaveTextContent(/Move cancelled/);
    fireEvent.pointerUp(separator, { clientX: 560, pointerId: 7 });
    expect(onColumnLayoutChange).not.toHaveBeenCalled();

    // A second Escape, with no drag and no column picked up, leaves the cell as before.
    fireEvent.keyDown(separator, { key: 'Escape', code: 'Escape' });
    expect(headerCell('Name')).toHaveFocus();
  });

  it('has no axe violations', async () => {
    const { container } = render(<ResizableReorderableGrid />);
    await findDragLiveRegion();
    expect(await axe(container)).toHaveNoViolations();
  });
});
