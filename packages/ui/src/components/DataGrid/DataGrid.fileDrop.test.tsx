import { fireEvent, render, screen, within } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createPortal } from 'react-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { installElementSize } from '../../../test/elementSize';
import { Upload } from '../Upload/Upload';
import { DataGrid } from './DataGrid';
import { inventoryColumns, makeInventoryRows, type InventoryRow } from './fixtures';

let restoreElementSize: () => void;

beforeEach(() => {
  restoreElementSize = installElementSize({ viewportHeight: 400, rowHeight: 40 });
});

afterEach(() => {
  restoreElementSize();
});

function FileDropGrid(props: Partial<React.ComponentProps<typeof DataGrid<InventoryRow>>>) {
  return (
    <DataGrid<InventoryRow>
      gridId="file-drop-grid"
      heading="Inventory"
      rows={makeInventoryRows(10)}
      columns={inventoryColumns}
      getRowId={(row) => row.id}
      {...props}
    />
  );
}

/** What jsdom has of a drag's data: the types the drag carries and the files in it. */
interface FakeDataTransfer {
  types: string[];
  files: File[];
  dropEffect: string;
}

function fileDrag(files: File[]): FakeDataTransfer {
  return { types: ['Files'], files, dropEffect: 'none' };
}

function textDrag(): FakeDataTransfer {
  return { types: ['text/plain'], files: [], dropEffect: 'none' };
}

function card(): HTMLElement {
  return screen.getByRole('region', { name: 'Inventory' });
}

function overlay(): HTMLElement | null {
  return screen.queryByText('Drop files');
}

/** A leave toward `relatedTarget`; jsdom has no DragEvent, so a MouseEvent carries it. */
function leaveToward(element: Element, relatedTarget: Element) {
  const leave = new MouseEvent('dragleave', { bubbles: true, cancelable: true, relatedTarget });
  Object.defineProperty(leave, 'dataTransfer', { value: fileDrag([receipt]) });
  fireEvent(element, leave);
}

const receipt = new File(['receipt'], 'receipt.pdf', { type: 'application/pdf' });

describe('DataGrid dropping files', () => {
  it('shows nothing while files are dragged over a grid without onFilesDrop', () => {
    render(<FileDropGrid />);
    const dataTransfer = fileDrag([receipt]);
    fireEvent.dragEnter(card(), { dataTransfer });
    expect(overlay()).not.toBeInTheDocument();
    // Not prevented: the browser keeps whatever it does with a file dropped here.
    expect(fireEvent.dragOver(card(), { dataTransfer })).toBe(true);
    expect(fireEvent.drop(card(), { dataTransfer })).toBe(true);
  });

  it('shows the overlay while files are over the card and hands the files over on the drop', () => {
    const onFilesDrop = vi.fn();
    render(<FileDropGrid onFilesDrop={onFilesDrop} />);
    expect(overlay()).not.toBeInTheDocument();
    const dataTransfer = fileDrag([receipt]);
    fireEvent.dragEnter(card(), { dataTransfer });
    expect(overlay()).toBeInTheDocument();
    // Prevented, or the browser would not take the drop, and marked as a copy.
    expect(fireEvent.dragOver(card(), { dataTransfer })).toBe(false);
    expect(dataTransfer.dropEffect).toBe('copy');
    expect(onFilesDrop).not.toHaveBeenCalled();
    expect(fireEvent.drop(card(), { dataTransfer })).toBe(false);
    expect(onFilesDrop).toHaveBeenCalledTimes(1);
    expect(onFilesDrop).toHaveBeenCalledWith([receipt]);
    expect(overlay()).not.toBeInTheDocument();
  });

  it('hands over an array of files, in the order dropped', () => {
    const onFilesDrop = vi.fn();
    const photo = new File(['photo'], 'photo.png', { type: 'image/png' });
    render(<FileDropGrid onFilesDrop={onFilesDrop} />);
    const dataTransfer = fileDrag([receipt, photo]);
    fireEvent.dragEnter(card(), { dataTransfer });
    fireEvent.drop(card(), { dataTransfer });
    const [files] = onFilesDrop.mock.calls[0] as [File[]];
    expect(Array.isArray(files)).toBe(true);
    expect(files).toEqual([receipt, photo]);
  });

  it('ignores a drag that carries no files', () => {
    const onFilesDrop = vi.fn();
    render(<FileDropGrid onFilesDrop={onFilesDrop} />);
    const dataTransfer = textDrag();
    fireEvent.dragEnter(card(), { dataTransfer });
    expect(overlay()).not.toBeInTheDocument();
    expect(fireEvent.dragOver(card(), { dataTransfer })).toBe(true);
    expect(dataTransfer.dropEffect).toBe('none');
    expect(fireEvent.drop(card(), { dataTransfer })).toBe(true);
    expect(onFilesDrop).not.toHaveBeenCalled();
  });

  describe('a drag that began in this page', () => {
    let image: HTMLImageElement;

    beforeEach(() => {
      image = document.createElement('img');
      document.body.append(image);
    });

    afterEach(() => {
      image.remove();
    });

    // A browser may list Files for an image dragged from the page, so the types alone say desktop.
    it('is ignored over the card, though it lists Files', () => {
      const onFilesDrop = vi.fn();
      render(<FileDropGrid onFilesDrop={onFilesDrop} />);
      fireEvent.dragStart(image);
      const dataTransfer = fileDrag([receipt]);
      fireEvent.dragEnter(card(), { dataTransfer });
      expect(overlay()).not.toBeInTheDocument();
      expect(fireEvent.dragOver(card(), { dataTransfer })).toBe(true);
      expect(dataTransfer.dropEffect).toBe('none');
      expect(fireEvent.drop(card(), { dataTransfer })).toBe(true);
      expect(onFilesDrop).not.toHaveBeenCalled();
    });

    it('lets a desktop file drag work again once it ends', () => {
      const onFilesDrop = vi.fn();
      render(<FileDropGrid onFilesDrop={onFilesDrop} />);
      fireEvent.dragStart(image);
      const dataTransfer = fileDrag([receipt]);
      fireEvent.dragEnter(card(), { dataTransfer });
      expect(overlay()).not.toBeInTheDocument();
      fireEvent.dragEnd(image);
      fireEvent.dragEnter(card(), { dataTransfer });
      expect(overlay()).toBeInTheDocument();
      fireEvent.drop(card(), { dataTransfer });
      expect(onFilesDrop).toHaveBeenCalledWith([receipt]);
    });

    it('lets a desktop file drag work again once it is dropped', () => {
      const onFilesDrop = vi.fn();
      render(<FileDropGrid onFilesDrop={onFilesDrop} />);
      fireEvent.dragStart(image);
      const dataTransfer = fileDrag([receipt]);
      // The drop ends it with no dragend heard, as when the dragged element is gone.
      fireEvent.drop(card(), { dataTransfer });
      expect(onFilesDrop).not.toHaveBeenCalled();
      fireEvent.dragEnter(card(), { dataTransfer });
      expect(overlay()).toBeInTheDocument();
      fireEvent.drop(card(), { dataTransfer });
      expect(onFilesDrop).toHaveBeenCalledTimes(1);
    });

    // A cancelled dragstart sends no dragend, as when dnd-kit or the page stops a native drag.
    it.each(['pointermove', 'pointerup', 'pointerdown'])(
      'is forgotten on the %s after a cancelled dragstart',
      (pointerType) => {
        const onFilesDrop = vi.fn();
        render(<FileDropGrid onFilesDrop={onFilesDrop} />);
        image.addEventListener('dragstart', (event) => event.preventDefault(), { once: true });
        fireEvent.dragStart(image);
        fireEvent(image, new Event(pointerType, { bubbles: true }));
        const dataTransfer = fileDrag([receipt]);
        fireEvent.dragEnter(card(), { dataTransfer });
        expect(overlay()).toBeInTheDocument();
        expect(fireEvent.dragOver(card(), { dataTransfer })).toBe(false);
        fireEvent.drop(card(), { dataTransfer });
        expect(onFilesDrop).toHaveBeenCalledWith([receipt]);
      },
    );

    it('is forgotten on a dragend that the page stops from bubbling', () => {
      render(<FileDropGrid onFilesDrop={vi.fn()} />);
      image.addEventListener('dragend', (event) => event.stopPropagation());
      fireEvent.dragStart(image);
      fireEvent.dragEnd(image);
      fireEvent.dragEnter(card(), { dataTransfer: fileDrag([receipt]) });
      expect(overlay()).toBeInTheDocument();
    });

    it('is forgotten on a drop elsewhere that the page stops from bubbling', () => {
      render(<FileDropGrid onFilesDrop={vi.fn()} />);
      image.addEventListener('drop', (event) => event.stopPropagation());
      fireEvent.dragStart(image);
      fireEvent.drop(image, { dataTransfer: fileDrag([receipt]) });
      fireEvent.dragEnter(card(), { dataTransfer: fileDrag([receipt]) });
      expect(overlay()).toBeInTheDocument();
    });

    it('is forgotten when the app takes onFilesDrop away and gives it back', () => {
      const onFilesDrop = vi.fn();
      const { rerender } = render(<FileDropGrid onFilesDrop={onFilesDrop} />);
      fireEvent.dragStart(image);
      rerender(<FileDropGrid />);
      rerender(<FileDropGrid onFilesDrop={onFilesDrop} />);
      fireEvent.dragEnter(card(), { dataTransfer: fileDrag([receipt]) });
      expect(overlay()).toBeInTheDocument();
    });

    it('is not listened for without onFilesDrop, nor after the grid unmounts', () => {
      const added = vi.spyOn(document, 'addEventListener');
      const removed = vi.spyOn(document, 'removeEventListener');
      const listenedTypes = [
        'dragstart',
        'dragend',
        'drop',
        'pointerdown',
        'pointermove',
        'pointerup',
      ];
      const countOf = (spy: typeof added) =>
        spy.mock.calls.filter(([type]) => listenedTypes.includes(type)).length;
      try {
        const { rerender, unmount } = render(<FileDropGrid />);
        expect(countOf(added)).toBe(0);
        rerender(<FileDropGrid onFilesDrop={vi.fn()} />);
        expect(countOf(added)).toBe(6);
        unmount();
        expect(countOf(removed)).toBe(6);
      } finally {
        added.mockRestore();
        removed.mockRestore();
      }
    });
  });

  it('keeps the overlay while the drag moves from the card onto a cell and back', () => {
    render(<FileDropGrid onFilesDrop={vi.fn()} />);
    const dataTransfer = fileDrag([receipt]);
    const cell = within(card()).getAllByRole('gridcell')[0];
    if (!cell) throw new Error('no cell is rendered');
    fireEvent.dragEnter(card(), { dataTransfer });
    fireEvent.dragEnter(cell, { dataTransfer });
    // The browser reports the card's leave after the cell's enter.
    fireEvent.dragLeave(card(), { dataTransfer });
    expect(overlay()).toBeInTheDocument();
    fireEvent.dragLeave(cell, { dataTransfer });
    expect(overlay()).not.toBeInTheDocument();
  });

  it('hides the overlay on a drop with no files and calls nothing', () => {
    const onFilesDrop = vi.fn();
    render(<FileDropGrid onFilesDrop={onFilesDrop} />);
    const dataTransfer = fileDrag([]);
    fireEvent.dragEnter(card(), { dataTransfer });
    expect(overlay()).toBeInTheDocument();
    fireEvent.drop(card(), { dataTransfer });
    expect(overlay()).not.toBeInTheDocument();
    expect(onFilesDrop).not.toHaveBeenCalled();
  });

  it('counts a fresh drag from zero after a drop on a cell', () => {
    render(<FileDropGrid onFilesDrop={vi.fn()} />);
    const dataTransfer = fileDrag([receipt]);
    const cell = within(card()).getAllByRole('gridcell')[0];
    if (!cell) throw new Error('no cell is rendered');
    fireEvent.dragEnter(card(), { dataTransfer });
    fireEvent.dragEnter(cell, { dataTransfer });
    // The drop ends the drag with the browser's leave events never sent.
    fireEvent.drop(cell, { dataTransfer });
    expect(overlay()).not.toBeInTheDocument();
    fireEvent.dragEnter(card(), { dataTransfer });
    expect(overlay()).toBeInTheDocument();
    fireEvent.dragLeave(card(), { dataTransfer });
    expect(overlay()).not.toBeInTheDocument();
  });

  it('hides the overlay when the app takes onFilesDrop away mid-drag', () => {
    const onFilesDrop = vi.fn();
    const { rerender } = render(<FileDropGrid onFilesDrop={onFilesDrop} />);
    const dataTransfer = fileDrag([receipt]);
    fireEvent.dragEnter(card(), { dataTransfer });
    fireEvent.dragEnter(within(card()).getAllByRole('gridcell')[0] as HTMLElement, {
      dataTransfer,
    });
    rerender(<FileDropGrid />);
    expect(overlay()).not.toBeInTheDocument();
    // Given back, the drag it missed does not leave the overlay stuck on.
    rerender(<FileDropGrid onFilesDrop={onFilesDrop} />);
    expect(overlay()).not.toBeInTheDocument();
    fireEvent.dragEnter(card(), { dataTransfer });
    expect(overlay()).toBeInTheDocument();
    fireEvent.dragLeave(card(), { dataTransfer });
    expect(overlay()).not.toBeInTheDocument();
  });

  it('drops the overlay once the drag leaves the card, though an element it entered is gone', () => {
    render(<FileDropGrid onFilesDrop={vi.fn()} />);
    const dataTransfer = fileDrag([receipt]);
    const [firstCell, secondCell] = within(card()).getAllByRole('gridcell');
    if (!firstCell || !secondCell) throw new Error('no cells are rendered');
    fireEvent.dragEnter(card(), { dataTransfer });
    fireEvent.dragEnter(firstCell, { dataTransfer });
    leaveToward(card(), firstCell);
    // The first cell is replaced under the drag, so its leave never comes.
    fireEvent.dragEnter(secondCell, { dataTransfer });
    leaveToward(secondCell, document.body);
    expect(overlay()).not.toBeInTheDocument();
  });

  describe('a drop zone of its own inside the card', () => {
    it('takes the files alone, and the grid hands over nothing', () => {
      const onFilesDrop = vi.fn();
      const onFilesChange = vi.fn();
      render(
        <FileDropGrid
          onFilesDrop={onFilesDrop}
          actions={<Upload label="Attach" onFilesChange={onFilesChange} />}
        />,
      );
      const zone = screen.getByLabelText('Attach').parentElement as HTMLElement;
      const dataTransfer = fileDrag([receipt]);
      fireEvent.dragOver(zone, { dataTransfer });
      fireEvent.drop(zone, { dataTransfer });
      expect(onFilesChange).toHaveBeenCalledWith([receipt]);
      expect(onFilesDrop).not.toHaveBeenCalled();
    });

    it('refuses the files while disabled, and the grid does not take them either', () => {
      const onFilesDrop = vi.fn();
      render(
        <FileDropGrid onFilesDrop={onFilesDrop} actions={<Upload label="Attach" disabled />} />,
      );
      const zone = screen.getByLabelText('Attach').parentElement as HTMLElement;
      fireEvent.drop(zone, { dataTransfer: fileDrag([receipt]) });
      expect(onFilesDrop).not.toHaveBeenCalled();
    });

    it('in a portal, as a dialog opened from the grid, keeps the drag to itself', () => {
      const onFilesDrop = vi.fn();
      const portalDrop = vi.fn();
      render(
        <FileDropGrid
          onFilesDrop={onFilesDrop}
          actions={createPortal(
            <div data-testid="portal-zone" onDrop={portalDrop} />,
            document.body,
          )}
        />,
      );
      const zone = screen.getByTestId('portal-zone');
      const dataTransfer = fileDrag([receipt]);
      fireEvent.dragEnter(zone, { dataTransfer });
      expect(overlay()).not.toBeInTheDocument();
      // Not prevented by the grid: the zone, not the grid, says whether it takes the drop.
      expect(fireEvent.dragOver(zone, { dataTransfer })).toBe(true);
      fireEvent.drop(zone, { dataTransfer });
      expect(portalDrop).toHaveBeenCalled();
      expect(onFilesDrop).not.toHaveBeenCalled();
    });
  });

  it('names the overlay with the dropFiles label', () => {
    render(<FileDropGrid onFilesDrop={vi.fn()} labels={{ dropFiles: 'Släpp filer' }} />);
    fireEvent.dragEnter(card(), { dataTransfer: fileDrag([receipt]) });
    expect(screen.getByText('Släpp filer')).toBeInTheDocument();
    expect(overlay()).not.toBeInTheDocument();
  });

  it('hides the overlay from assistive technology and lets the pointer through it', () => {
    render(<FileDropGrid onFilesDrop={vi.fn()} />);
    fireEvent.dragEnter(card(), { dataTransfer: fileDrag([receipt]) });
    const overlayBox = card().querySelector('.fileDrop');
    expect(overlayBox).toHaveAttribute('aria-hidden', 'true');
    expect(overlayBox).toContainElement(overlay());
    expect(screen.queryByRole('status', { name: 'Drop files' })).not.toBeInTheDocument();
    const stylesheet = readFileSync(join(import.meta.dirname, 'DataGrid.module.css'), 'utf8');
    const overlayRule = /^\.fileDrop \{([^}]*)\}/m.exec(stylesheet)?.[1] ?? '';
    expect(overlayRule).toContain('pointer-events: none;');
    expect(overlayRule).toContain('position: absolute;');
    expect(overlayRule).toContain('inset: 0;');
    // The overlay's containing block and stacking context are the card, and only a card that
    // takes files has them.
    expect(card()).toHaveClass('takesFiles');
    const takesFilesRule = /^\.takesFiles \{([^}]*)\}/m.exec(stylesheet)?.[1] ?? '';
    expect(takesFilesRule).toContain('position: relative;');
    expect(takesFilesRule).toContain('isolation: isolate;');
    const cardRule = /^\.card \{([^}]*)\}/m.exec(stylesheet)?.[1] ?? '';
    expect(cardRule).not.toContain('position');
  });

  it.each<[string, Partial<React.ComponentProps<typeof DataGrid<InventoryRow>>>]>([
    ['empty', { rows: [] }],
    ['loading', { rows: [], loading: true }],
    [
      'filtered empty',
      { initialQuery: { search: 'no row has this', filters: {}, matchMode: 'all', sorting: [] } },
    ],
  ])('covers the card in its %s state', (_state, props) => {
    render(<FileDropGrid onFilesDrop={vi.fn()} enableSearch {...props} />);
    fireEvent.dragEnter(card(), { dataTransfer: fileDrag([receipt]) });
    const overlayBox = card().querySelector('.fileDrop');
    expect(overlayBox).toBeInTheDocument();
    // A child of the card itself, not of the table, so no state's rows can leave it uncovered.
    expect(overlayBox?.parentElement).toBe(card());
  });

  it('adds nothing to the card of a grid that does not take files', () => {
    render(<FileDropGrid />);
    expect(card().querySelector('.fileDrop')).not.toBeInTheDocument();
    expect(card()).not.toHaveClass('takesFiles');
  });
});
