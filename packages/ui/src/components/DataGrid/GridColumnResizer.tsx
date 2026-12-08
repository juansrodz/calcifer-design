import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import styles from './DataGrid.module.css';
import { isRightToLeft } from './direction';
import type { DataGridLabels } from './labels';

/** What an arrow key moves the width by, in CSS pixels, and what it moves with Shift. */
const keyStep = 10;
const shiftKeyStep = 50;

/** A pointer drag in progress. */
interface Drag {
  pointerId: number;
  /** Where the pointer was, and the width the column had, when it pressed. */
  startX: number;
  startWidth: number;
  /** What to set the width back to to cancel: the user's own width, or none. */
  restoreWidth: number | null;
  /** 1, or -1 in right-to-left, where a pointer moving toward the start widens the column. */
  sign: 1 | -1;
  /** The width the pointer has made it; `null` until it first moves. */
  width: number | null;
}

/**
 * The click a pointer's release brings is dispatched on what the pointer is over, and so lands on
 * the header cell, which would sort. A resize swallows the next click, ahead of the grid's own
 * handlers, for as long as the release's own events take.
 */
function swallowNextClick(ownerDocument: Document) {
  const swallow = (event: Event) => event.stopPropagation();
  ownerDocument.addEventListener('click', swallow, { capture: true, once: true });
  setTimeout(() => ownerDocument.removeEventListener('click', swallow, { capture: true }), 0);
}

/**
 * The width an arrow key moves the column by: the outward arrow (Right, or Left in right-to-left)
 * and Up widen, the inward arrow and Down narrow. `undefined` for any other key.
 */
function arrowKeyChangeOf(key: string, step: number, rightToLeft: boolean): number | undefined {
  const outwardKey = rightToLeft ? 'ArrowLeft' : 'ArrowRight';
  const inwardKey = rightToLeft ? 'ArrowRight' : 'ArrowLeft';
  if (key === outwardKey || key === 'ArrowUp') return step;
  if (key === inwardKey || key === 'ArrowDown') return -step;
  return undefined;
}

export interface GridColumnResizerProps {
  columnName: string;
  /**
   * The column's width in CSS pixels, which is the handle's value; `null` for a column that sizes
   * to its content, whose value is the width it is rendered at.
   */
  width: number | null;
  minWidth: number;
  maxWidth: number;
  /**
   * The width a change starts from: the column's own when it has one, else the width it is
   * rendered at, which the change then freezes. Called after every render of a column that sizes
   * to its content, to give the handle its value.
   */
  measure: () => number;
  /**
   * Sets the column's width, which the grid holds within its bounds; `null` gives up the user's
   * width. `report` is false while a pointer is still dragging, and true for the change that ends
   * it and for every key press.
   */
  onResize: (width: number | null, report: boolean) => void;
  /** The width the user has set for the column, if any; cancelling a drag restores it. */
  userWidth: number | null;
  labels: Pick<DataGridLabels, 'resizeColumn' | 'columnWidth'>;
}

/**
 * A column's resize handle, on its header's trailing edge: a separator that holds the column's
 * width as its value. A pointer drags it, and the keys move it when the header's controls are
 * entered: outward arrows (Right, or Left in right-to-left) and Up widen, the others narrow, Shift
 * makes the step 50, and Home gives up the user's width. Escape during a drag restores the width
 * it started with. It sorts nothing: a press on it, and the click that ends a drag, are not the
 * header's.
 */
export function GridColumnResizer({
  columnName,
  width,
  minWidth,
  maxWidth,
  measure,
  onResize,
  userWidth,
  labels,
}: GridColumnResizerProps) {
  const dragRef = useRef<Drag | null>(null);
  // A column that sizes to its content has no width of its own to be the handle's value, so the
  // handle holds the width it is rendered at: read after every render (the layout, the columns
  // beside it or its content may have changed it) and when the handle takes focus (the page may
  // have). Before it is read, 0. An effect, not a layout effect: the header cell's ref, which
  // `measure` reads, is set only after its children's layout effects have run.
  const [renderedWidth, setRenderedWidth] = useState(0);
  const readRenderedWidth = () => {
    if (width === null) setRenderedWidth(measure());
  };
  useEffect(() => {
    // The width the browser laid the column out at is not known to the render: reading it is this
    // effect's whole purpose, and it renders again only when the width is not the one held.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    readRenderedWidth();
  });
  const valueNow = width ?? Math.min(maxWidth, Math.max(minWidth, renderedWidth));

  /** The drag is called off: the width it started with comes back. */
  const cancelDrag = (drag: Drag, ownerDocument: Document) => {
    dragRef.current = null;
    if (drag.width === null) return;
    // Nothing was reported while it moved, so setting it back leaves nothing to report.
    onResize(drag.restoreWidth, false);
    swallowNextClick(ownerDocument);
  };

  /** The pointer is done with the handle: the width it made stays, and is reported. */
  const endDrag = (drag: Drag, ownerDocument: Document) => {
    dragRef.current = null;
    if (drag.width === null) return;
    onResize(drag.width, true);
    swallowNextClick(ownerDocument);
  };

  const handlePointerDown = (event: PointerEvent<HTMLElement>) => {
    if (event.button !== 0 || dragRef.current !== null) return;
    const handle = event.currentTarget;
    // Keeps the pointer's events on the handle wherever it goes. The press itself focuses the
    // handle, as it does any control, so the keys that follow, Escape among them, are its own.
    // Optional: jsdom has none, and a consumer's test that presses the handle must not throw.
    handle.setPointerCapture?.(event.pointerId);
    dragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startWidth: measure(),
      restoreWidth: userWidth,
      sign: isRightToLeft(handle) ? -1 : 1,
      width: null,
    };
  };

  const handlePointerMove = (event: PointerEvent<HTMLElement>) => {
    const drag = dragRef.current;
    if (drag === null || event.pointerId !== drag.pointerId) return;
    // A press that has not moved leaves the column as it is: a flexible one is not frozen yet.
    if (drag.width === null && event.clientX === drag.startX) return;
    drag.width = Math.round(drag.startWidth + (event.clientX - drag.startX) * drag.sign);
    onResize(drag.width, false);
  };

  const handlePointerUp = (event: PointerEvent<HTMLElement>) => {
    const drag = dragRef.current;
    if (drag !== null && event.pointerId === drag.pointerId) {
      endDrag(drag, event.currentTarget.ownerDocument);
    }
  };

  // A release always loses the capture too, after its own event has ended the drag. A capture
  // lost with the drag still on, such as when the handle moves in the page, is the end of it: with
  // no pointer events to follow, the drag would otherwise go on resizing with the button up and
  // refuse the next press.
  const handleLostPointerCapture = (event: PointerEvent<HTMLElement>) => {
    const drag = dragRef.current;
    if (drag !== null && event.pointerId === drag.pointerId) {
      endDrag(drag, event.currentTarget.ownerDocument);
    }
  };

  const handlePointerCancel = (event: PointerEvent<HTMLElement>) => {
    const drag = dragRef.current;
    if (drag !== null && event.pointerId === drag.pointerId) {
      cancelDrag(drag, event.currentTarget.ownerDocument);
    }
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    const drag = dragRef.current;
    if (event.key === 'Escape' && drag !== null) {
      // The drag's own: the grid's Escape, which leaves the cell, must not follow.
      event.preventDefault();
      cancelDrag(drag, event.currentTarget.ownerDocument);
      return;
    }
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.key === 'Home') {
      event.preventDefault();
      onResize(null, true);
      return;
    }
    const change = arrowKeyChangeOf(
      event.key,
      event.shiftKey ? shiftKeyStep : keyStep,
      isRightToLeft(event.currentTarget),
    );
    if (change === undefined) return;
    event.preventDefault();
    const startWidth = measure();
    const nextWidth = Math.min(maxWidth, Math.max(minWidth, startWidth + change));
    // At a bound a key that pushes on gives the column no width of its own.
    if (nextWidth !== startWidth) onResize(nextWidth, true);
  };

  return (
    // A separator that takes focus and holds a value is a widget, the window splitter of the ARIA
    // practices; the rule knows the role as a static one.
    // eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label={labels.resizeColumn(columnName)}
      aria-valuenow={valueNow}
      aria-valuemin={minWidth}
      aria-valuemax={maxWidth}
      aria-valuetext={labels.columnWidth(valueNow)}
      // Out of the tab order until its header's cell is entered; the grid sets this.
      tabIndex={-1}
      className={styles.resizeHandle}
      onFocus={readRenderedWidth}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerCancel}
      onLostPointerCapture={handleLostPointerCapture}
      onKeyDown={handleKeyDown}
    />
  );
}
