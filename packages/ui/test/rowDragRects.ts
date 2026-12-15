import { act, screen, waitFor } from '@testing-library/react';
import type userEvent from '@testing-library/user-event';
import { expect } from 'vitest';

// Shared by the tests that drive a DataGrid row drag in jsdom, which lays out nothing.

/**
 * jsdom lays out no rows, so dnd-kit would find every row at the same place: a body row with a
 * `data-index` sits that many 40px rows below a 40px header. Returns a function that puts it back.
 */
export function installRowRects(): () => void {
  const rowPrototype = HTMLTableRowElement.prototype;
  const ownMeasure = Object.getOwnPropertyDescriptor(rowPrototype, 'getBoundingClientRect');
  const measureOther = rowPrototype.getBoundingClientRect;
  rowPrototype.getBoundingClientRect = function getBoundingClientRect(this: HTMLTableRowElement) {
    const entryIndex = this.getAttribute('data-index');
    if (entryIndex === null) return measureOther.call(this);
    const top = 40 + Number(entryIndex) * 40;
    return {
      top,
      left: 0,
      width: 800,
      height: 40,
      right: 800,
      bottom: top + 40,
      // eslint-disable-next-line id-length -- DOMRect names its coordinates "x" and "y"
      x: 0,
      // eslint-disable-next-line id-length -- DOMRect names its coordinates "x" and "y"
      y: top,
      toJSON: () => ({}),
    } as DOMRect;
  };
  return () => {
    if (ownMeasure) Object.defineProperty(rowPrototype, 'getBoundingClientRect', ownMeasure);
    else delete (rowPrototype as Partial<HTMLTableRowElement>).getBoundingClientRect;
  };
}

/** dnd-kit's live region, which it renders once its context has mounted. */
export async function findDragLiveRegion(): Promise<HTMLElement> {
  return waitFor(() => {
    const region = document.querySelector<HTMLElement>('[id^="DndLiveRegion"]');
    if (region === null) throw new Error('no dnd-kit live region yet');
    return region;
  });
}

/** Focuses a row's grip cell and enters it with Enter, which lands on the grip. */
export async function enterGrip(
  user: ReturnType<typeof userEvent.setup>,
  rowName: string,
): Promise<void> {
  const gripButton = screen.getByRole('button', { name: `Move ${rowName}` });
  const gripCell = gripButton.closest('td');
  if (gripCell === null) throw new Error(`${rowName} has no grip cell`);
  act(() => gripCell.focus());
  await user.keyboard('{Enter}');
  expect(gripButton).toHaveFocus();
}

/** The fixed wrapper dnd-kit sizes to the grabbed row; the floating label is its only child. */
export function dragOverlay(): HTMLElement | undefined {
  return [...document.querySelectorAll<HTMLElement>('div')].find(
    (element) =>
      element.style.position === 'fixed' &&
      element.firstElementChild?.getAttribute('aria-hidden') === 'true',
  );
}

/**
 * Measures the floating label, which dnd-kit takes as the drag's rect, 24px tall at the grabbed
 * row's top, so a drag not centred on a row shows. Returns a function that puts it back.
 */
export function installDragLabelRects(): () => void {
  const elementPrototype = HTMLElement.prototype;
  const measureOther = elementPrototype.getBoundingClientRect;
  elementPrototype.getBoundingClientRect = function getBoundingClientRect(this: HTMLElement) {
    const overlay = this.parentElement;
    if (overlay === null || overlay !== dragOverlay()) return measureOther.call(this);
    const top = parseFloat(overlay.style.top);
    const left = parseFloat(overlay.style.left);
    return {
      top,
      left,
      width: 200,
      height: 24,
      right: left + 200,
      bottom: top + 24,
      // eslint-disable-next-line id-length -- DOMRect names its coordinates "x" and "y"
      x: left,
      // eslint-disable-next-line id-length -- DOMRect names its coordinates "x" and "y"
      y: top,
      toJSON: () => ({}),
    } as DOMRect;
  };
  return () => {
    elementPrototype.getBoundingClientRect = measureOther;
  };
}
